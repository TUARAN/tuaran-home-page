(function () {
  "use strict";
  const shell = XrcPanelShell;
  const node = (tag, text = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const panel = node("section");
  panel.id = "ghia-panel";
  panel.dataset.frame = "idle";
  const activity = shell.createActivity ? shell.createActivity(panel, "github", { mount: false }) : null;
  const head = node("header");
  const close = shell.iconButton("", "close", "关闭，点扩展图标重新打开");
  close.onclick = () => shell.dismiss(panel);
  head.append(node("strong", "大互动智能体"), node("small", "v" + chrome.runtime.getManifest().version + " · GitHub"));
  if (activity) head.append(activity.button);
  head.append(shell.sizeButton(panel, ""), close);
  const views = { chat: node("div"), board: node("div"), mine: node("div") };
  views.board.className = views.mine.className = "ghia-scroll";
  const tabs = shell.navigation("ghia", "GitHub ", show);
  function show(view) {
    panel.dataset.view = view;
    for (const [key, el] of Object.entries(views)) el.hidden = view !== key;
    for (const button of tabs.children) {
      const active = button.dataset.ghiaView === view;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    }
    refresh();
  }
  const currentLogin = () => document.querySelector('meta[name="user-login"]')?.content || "";
  const tasks = [{ id: "repo-star", label: "Star 仓库", ruleId: "github-star" }, { id: "issue-create", label: "创建 Issue", ruleId: "github-issue" }];
  const { thread, chips } = shell.chat(views.chat, "找仓库、查 Issue 或看排班", text => {
    if (/issue|议题/i.test(text)) return openTask("issue-create");
    if (/仓库|star/i.test(text)) return openTask("repo-star");
    show(text.trim() === "我的" ? "mine" : "board");
  });
  for (const [label, action] of [["发现仓库", () => openTask("repo-star")], ["查找问题", () => openTask("issue-create")], ["查看看板", () => show("board")]]) {
    const chip = node("button", label);
    chip.onclick = action;
    chips.append(chip);
  }
  const account = node("p");
  const copy = node("div");
  copy.className = "iaf-account-copy";
  copy.hidden = true;
  views.mine.append(account, copy, shell.modelCard("github").element);
  let noticeText = "", liveText = "";
  function paintLive() {
    shell.liveMessage(thread, noticeText || liveText || account.textContent);
  }
  function setNotice(text) {
    noticeText = String(text || "");
    paintLive();
  }
  const board = PlatformBoard.create({ metrics: [
    ...tasks.map(t => [t.id, t.label]),
    ["star-recommended", "推荐"], ["star-confirmed", "确认"], ["star-skipped", "跳过"],
    ["failed", "未完成"]
  ] });
  const cards = node("div");
  let login, selected = "repo-star", editing, revision = 0;
  let heartbeatLogin = "", lastHeartbeatAt = 0;
  const busy = new Set();
  const drafts = new Map();
  const key = task => "ghiaDiscover:" + login.toLowerCase() + ":" + task;
  const form = node("form");
  form.hidden = true;
  const link = node("a"), summary = node("small"), description = node("p");
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const title = node("input"), body = node("textarea");
  title.setAttribute("aria-label", "Issue 标题");
  body.setAttribute("aria-label", "Issue 正文");
  title.maxLength = 180;
  body.rows = 5;
  const countdownLine = node("small");
  const submit = node("button");
  submit.type = "submit";
  const confirm = node("button", "立即确认");
  confirm.type = "button";
  const pause = node("button", "暂停");
  pause.type = "button";
  const next = node("button", "换一个");
  next.type = "button";
  const actions = node("div");
  actions.append(confirm, pause, next, submit);
  const more = node("button", "查看下一个仓库");
  more.type = "button";
  more.hidden = true;
  more.onclick = () => {
    selected = "repo-star";
    show("chat");
    discover(selected, { force: true });
  };
  let countdown, autoAttemptedRepo;
  const jobs = node("div");
  jobs.className = "ghia-jobs";
  const confirmTitle = node("strong", "需要你确认");
  confirmTitle.className = "ghia-confirm-title";
  form.append(confirmTitle, link, summary, description, countdownLine, title, body, actions);
  thread.append(form);
  views.board.append(board.element, more, jobs, cards);
  function openTask(task) {
    selected = task;
    show("chat");
    views.chat.scrollTop = 0;
    setNotice("");
    if (login && !busy.has(task)) discover(task);
  }
  async function discover(task, options = {}) {
    if (!login || busy.has(task)) return;
    busy.add(task);
    setNotice("");
    refresh();
    try {
      const result = await chrome.runtime.sendMessage({ type: "ghia-discover", login, task, ...options });
      if (result?.error) setNotice(result.error);
    } catch { setNotice("暂时无法查找，请稍后重试"); }
    finally { busy.delete(task); await refresh(); }
  }
  function stopCountdown() {
    if (countdown?.timer) clearTimeout(countdown.timer);
    countdown = null;
    countdownLine.textContent = "";
  }
  async function skipCandidate() {
    stopCountdown();
    autoAttemptedRepo = null;
    if (login && editing?.repo && selected === "repo-star") {
      try { await chrome.runtime.sendMessage({ type: "ghia-record-metric", login, metric: "star-skipped" }); } catch { /* ignore */ }
    }
    return discover(selected, { force: true });
  }
  function confirmVisible() {
    return panel.dataset.view === "chat" && panel.dataset.dismissed !== "true" &&
      panel.dataset.iaMinimized !== "true" && !document.hidden;
  }
  async function runStar(confirmed) {
    if (!login || !editing?.repo || editing.login !== login || editing.task !== "repo-star" ||
        selected !== "repo-star" || busy.has("repo-star") || !confirmVisible()) return;
    if (login !== currentLogin()) return refresh();
    const repo = editing.repo;
    stopCountdown();
    if (confirmed) autoAttemptedRepo = null;
    busy.add("repo-star");
    confirm.disabled = pause.disabled = next.disabled = true;
    setNotice("正在核对 " + repo + " 的 Star 状态…");
    try {
      const result = await chrome.runtime.sendMessage({ type: "ghia-star", login, repo, confirmed });
      if (result?.error) throw new Error(result.error);
      if (!result?.ok) throw new Error("未收到执行结果，请核对仓库");
      if (result.pending) setNotice(repo + " · " + (result.status || "正在通过网页执行"));
      else if (result.status) {
        autoAttemptedRepo = null;
        setNotice(repo + " · " + result.status);
      } else throw new Error("未收到执行结果，请核对仓库");
    } catch (error) {
      autoAttemptedRepo = repo;
      setNotice("Star 未确认 · " + (error?.message || "请核对仓库"));
    } finally {
      busy.delete("repo-star");
      await refresh();
    }
  }
  async function runIssue(confirmed) {
    if (!login || !editing?.repo || editing.login !== login || editing.task !== "issue-create" ||
        selected !== "issue-create" || busy.has("issue-create") || !confirmVisible()) return;
    if (login !== currentLogin()) return refresh();
    const issueTitle = title.value.trim(), issueBody = body.value.trim();
    if (!issueTitle || !issueBody) { setNotice("请填写 Issue 标题和正文"); return; }
    const repo = editing.repo;
    stopCountdown();
    if (confirmed) autoAttemptedRepo = null;
    busy.add("issue-create");
    confirm.disabled = pause.disabled = next.disabled = true;
    setNotice("正在核对 " + repo + " 的 Issue 草稿…");
    try {
      const result = await chrome.runtime.sendMessage({
        type: "ghia-add", task: "issue-create", repo, title: issueTitle, body: issueBody, login, immediate: true
      });
      if (result?.error) throw new Error(result.error);
      autoAttemptedRepo = null;
      drafts.delete(login + "/" + repo);
      editing = null;
      form.hidden = true;
      setNotice(confirmed ? "已加入执行队列，正在打开网页…" : "倒计时结束，正在通过网页创建 Issue…");
    } catch (error) {
      autoAttemptedRepo = repo;
      setNotice("Issue 未创建 · " + (error?.message || "请核对仓库"));
    } finally {
      busy.delete("issue-create");
      await refresh();
    }
  }
  function startCountdown(item) {
    stopCountdown();
    if (!item?.repo) return;
    const task = selected;
    if (task !== "repo-star" && task !== "issue-create") return;
    const state = countdown = { repo: item.repo, task, remaining: 10000, paused: false };
    if (task === "repo-star") {
      chrome.runtime.sendMessage({ type: "ghia-record-metric", login, metric: "star-recommended", id: "rec:" + login + ":" + item.repo }).catch(() => {});
    }
    const runDefault = () => (task === "repo-star" ? runStar(false) : runIssue(false));
    const countdownHint = task === "repo-star"
      ? " 秒后默认点击页面 Star 按钮"
      : " 秒后默认创建 Issue（当前网页登录）";
    function tick() {
      if (countdown !== state || state.paused) return;
      if (!confirmVisible() || busy.has(task)) {
        state.timer = setTimeout(tick, 1000);
        return;
      }
      if (state.remaining <= 0) return runDefault();
      countdownLine.textContent = Math.ceil(state.remaining / 1000) + countdownHint;
      state.remaining -= 1000;
      state.timer = setTimeout(tick, 1000);
    }
    pause.textContent = "暂停";
    pause.hidden = false;
    pause.onclick = event => {
      if (!event.isTrusted || countdown !== state) return;
      state.paused = !state.paused;
      pause.textContent = state.paused ? "继续" : "暂停";
      clearTimeout(state.timer);
      if (state.paused) countdownLine.textContent = "已暂停 · 点「继续」恢复倒计时";
      else tick();
    };
    tick();
  }
  confirm.onclick = event => {
    if (!event.isTrusted) return;
    if (selected === "repo-star") runStar(true);
    else if (selected === "issue-create") runIssue(true);
  };
  next.onclick = event => { if (event.isTrusted) skipCandidate(); };
  function renderCandidate(item, executing) {
    if (editing?.task === "issue-create") drafts.set(editing.login + "/" + editing.repo, { title: title.value, body: body.value });
    form.hidden = !item;
    if (!item) { editing = null; stopCountdown(); return; }
    const issue = selected === "issue-create";
    if (editing?.repo !== item.repo || editing.task !== selected || editing.login !== login) {
      editing = { repo: item.repo, task: selected, login };
      const draft = drafts.get(login + "/" + item.repo) || item;
      title.value = draft.title || "";
      body.value = draft.body || "";
    }
    link.href = "https://github.com/" + item.repo;
    link.textContent = item.repo + " ↗";
    summary.textContent = "★ " + item.stars + " · " + item.language + (issue ? " · 请核对 README 和已有 Issue" : " · 公开仓库");
    description.textContent = item.description;
    title.hidden = body.hidden = !issue;
    title.required = body.required = issue;
    const star = selected === "repo-star";
    const autoConfirm = star || issue;
    countdownLine.hidden = !autoConfirm;
    confirm.hidden = pause.hidden = !autoConfirm;
    confirm.textContent = issue ? "立即创建" : "立即确认";
    submit.hidden = true;
    const locked = busy.has(selected) || executing;
    next.disabled = locked || busy.has(selected);
    confirm.disabled = pause.disabled = locked || busy.has(selected);
    if (executing) {
      stopCountdown();
      pause.hidden = true;
      countdownLine.textContent = "正在通过 GitHub 网页执行…";
    } else if (autoConfirm && confirmVisible() && !locked && autoAttemptedRepo !== item.repo) {
      if (countdown?.repo !== item.repo || countdown?.task !== selected) startCountdown(item);
    } else if (autoAttemptedRepo === item.repo && !locked) {
      stopCountdown();
      pause.hidden = false;
      countdownLine.textContent = issue
        ? "自动未创建，可点「立即创建」或「换一个」"
        : "自动未确认，可点「立即确认」或「换一个」";
    } else if (autoConfirm && countdown?.repo === item.repo && countdown?.task === selected) {
      // A background refresh must not discard pause state.
      return;
    } else stopCountdown();
  }
  form.onsubmit = event => event.preventDefault();
  function noteActivity(state, data, enabled) {
    if (!activity?.note) return;
    const labels = Object.fromEntries(tasks.map(task => [task.id, task.label]));
    const candidates = tasks.map(task => ({ task: task.id, candidate: enabled[task.id] ? data(task.id).candidate : null })).filter(item => item.candidate);
    const active = state.jobs.find(job => !job.result && job.status === "执行中");
    const queued = [...state.jobs].reverse().find(job => job.due || !job.result);
    const finished = [...state.jobs].reverse().find(job => job.result && job.status);
    const failed = tasks.find(task => data(task.id).error);
    let entry;
    if (active) {
      entry = { key: `run:${active.task}:${active.repo}`, state: "running", task: active.task, text: `正在执行「${labels[active.task]}」· ${active.repo}` };
    } else if (queued) {
      entry = { key: `queue:${queued.task}:${queued.repo}`, state: "waiting", task: queued.task, text: `「${labels[queued.task]}」已排班 · ${queued.repo} · ${queued.status || "等待执行"}` };
    } else if (candidates.length) {
      const { task, candidate } = candidates[0];
      entry = task === "repo-star"
        ? { key: `confirm:${task}:${candidate.repo}`, state: "waiting", task, text: `Star 仓库待确认 · ${candidate.repo}（★ ${candidate.stars} · ${candidate.language}）` }
        : { key: `confirm:${task}:${candidate.repo}`, state: "waiting", task, text: `Issue 草稿待确认 · ${candidate.repo} · ${candidate.title}` };
    } else if (finished) {
      const ok = finished.result === "success";
      entry = { key: `result:${finished.id}`, state: ok ? "ok" : "failed", task: finished.task,
        text: `「${labels[finished.task]}」${finished.repo} · ${finished.status || (ok ? "已完成" : "未完成")}` };
    } else if (failed) {
      entry = { key: `error:${failed.id}:${data(failed.id).error}`, state: "failed", task: failed.id, text: `「${labels[failed.id]}」${data(failed.id).error}` };
    } else if (!login) {
      entry = { key: "login", state: "paused", text: "请先登录 GitHub 查看任务" };
    } else {
      const paused = tasks.filter(task => !enabled[task.id]).map(task => task.id);
      entry = paused.length
        ? { key: `paused:${paused.join(",")}`, state: "paused", text: `已暂停：${paused.map(id => labels[id]).join("、")}` }
        : { key: "idle", state: "unknown", text: "等待发现 · Star 仓库 / 创建 Issue" };
    }
    void activity.note(entry);
  }

  async function refresh() {
    try {
      const seq = ++revision;
      const user = currentLogin();
      shell.paintAccountCopy?.(copy, "github", currentLogin);
      if (login !== user) { drafts.clear(); autoAttemptedRepo = null; editing = null; form.hidden = true; setNotice(""); stopCountdown(); }
      login = user;
      reportHeartbeat(login);
      const state = await chrome.runtime.sendMessage({ type: "ghia-status", login });
      if (seq !== revision) return;
      const stored = await chrome.storage.local.get(["ghiaHistory", ...tasks.map(t => key(t.id))]);
      if (seq !== revision || login !== currentLogin()) return;
      const data = task => login && stored[key(task)] || {};
      const entry = data(selected);
      const candidate = entry.enabled === false ? null : entry.candidate;
      const executing = candidate && state.jobs.some(j => j.task === selected && j.repo === candidate.repo && !j.result);
      renderCandidate(candidate, executing);
      more.hidden = !login || selected !== "repo-star" || entry.enabled === false || !!candidate ||
        busy.has(selected) || !entry.pool?.length;
      jobs.replaceChildren();
      for (const job of [...state.jobs].reverse()) {
        const row = node("p", job.repo + " · " + (job.task === "repo-star" ? "Star" : "Issue") + " · " + (job.status || "等待执行"));
        const remove = node("button", job.due ? "取消排班" : "移除记录");
        remove.onclick = async event => {
          if (!event.isTrusted) return;
          await chrome.runtime.sendMessage({ type: "ghia-remove", id: job.id, login });
          refresh();
        };
        if (job.due || job.result) row.append(remove);
        jobs.append(row);
      }
      const pending = state.jobs.filter(job => job.due || !job.result);
      const enabled = Object.fromEntries(tasks.map(t => [t.id, !!login && data(t.id).enabled !== false]));
      const status = task => {
        const entry = data(task);
        if (!login) return "请先登录 GitHub";
        if (busy.has(task)) return "正在查找";
        if (entry.error) return entry.error;
        if (!enabled[task]) return "已暂停";
        if (entry.candidate) return "待确认 · " + entry.candidate.repo;
        return task === "issue-create" ? "暂无可核实的文档问题" : "暂无新候选";
      };
      account.textContent = login ? "当前 GitHub 账号 @" + login : "请先登录 GitHub";
      const running = busy.size || pending.length;
      XrcStatusLight.paintFrame(panel, !login || tasks.some(t => data(t.id).error) ? "warn" : running ? "running" : "idle", account.textContent);
      liveText = login ? "@" + login + " · 发现 0–100 Star 的公开仓库\n" +
        tasks.map(t => t.label + " · " + status(t.id)).join("\n") + (pending.length ? "\n待执行 " + pending.length + " 项" : "") : account.textContent;
      paintLive();
      noteActivity(state, data, enabled);
      board.update(stored.ghiaHistory?.days || {}, login);
      PlatformBoard.taskCards(cards, tasks, enabled, task => {
        const id = task.id, entry = data(id);
        const job = pending.find(j => j.task === id);
        return { status: job ? job.status || "等待执行" : status(id), note: job?.repo || (enabled[id]
          ? (id === "repo-star" ? "每 30 分钟查找 · 10 秒倒计时默认 Star" : "每 30 分钟查找 · 10 秒倒计时默认创建 Issue")
          : ""),
          disabled: !login || busy.has(id), running: busy.has(id) || !!job?.status, failed: !!entry.error,
          runLabel: entry.candidate ? "查看候选" : "立即查找",
          onRun: () => {
            selected = id;
            if (entry.candidate) { show("chat"); views.chat.scrollTop = 0; return refresh(); }
            return openTask(id);
          },
          onToggle: enabled => { selected = id; return discover(id, { enabled }); } };
      });
    } catch { setNotice("无法读取任务，请刷新 GitHub 页面。"); }
  }
  panel.append(head, ...Object.values(views), tabs);
  if (activity) panel.append(activity.element);
  document.body.append(panel);
  shell.bindFrame(panel, "github");
  shell.onReopen(() => { shell.restore(panel); refresh(); return panel; });
  function reportHeartbeat(handle, force = false) {
    const account = String(handle || "");
    if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(account)) return;
    const now = Date.now();
    if (!force && heartbeatLogin === account && now - lastHeartbeatAt < 110000) return;
    heartbeatLogin = account;
    lastHeartbeatAt = now;
    try {
      chrome.runtime.sendMessage({ type: "ghia-heartbeat", login: account }, () => { void chrome.runtime.lastError; });
    } catch { /* background unavailable */ }
  }
  async function scan() {
    await refresh();
    if (login) await Promise.all(tasks.map(t => discover(t.id)));
  }
  show("chat");
  if (login) tasks.forEach(t => discover(t.id));
  setInterval(scan, 30 * 60000);
  setInterval(() => reportHeartbeat(login, true), 120000);
  chrome.storage.onChanged.addListener(changes => { if (changes.ghiaHistory || changes.ghiaQueueV1 || Object.keys(changes).some(k => k.startsWith("ghiaDiscover:"))) refresh(); });
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  document.addEventListener("turbo:load", () => { if (!panel.isConnected) document.body.append(panel); scan(); });
})();
