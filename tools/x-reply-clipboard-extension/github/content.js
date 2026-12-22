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
  const head = node("header");
  const close = shell.iconButton("", "close", "关闭，点扩展图标重新打开");
  close.onclick = () => shell.dismiss(panel);
  head.append(node("strong", "大互动智能体"), node("small", "v" + chrome.runtime.getManifest().version + " · GitHub"), shell.sizeButton(panel, ""), close);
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
  const tasks = [{ id: "repo-star", label: "Star 仓库" }, { id: "issue-create", label: "创建 Issue" }];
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
  views.mine.append(account, shell.modelCard("github").element);
  const board = PlatformBoard.create({ metrics: [
    ...tasks.map(t => [t.id, t.label]),
    ["star-recommended", "推荐"], ["star-confirmed", "确认"], ["star-skipped", "跳过"],
    ["failed", "未完成"]
  ] });
  const cards = node("div");
  let login, selected = "repo-star", editing, revision = 0;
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
  const notice = node("p");
  const more = node("button", "查看下一个仓库");
  more.type = "button";
  more.hidden = true;
  more.onclick = () => {
    selected = "repo-star";
    discover(selected, { force: true });
  };
  let countdown, blockedRepo;
  notice.setAttribute("role", "status");
  const jobs = node("div");
  jobs.className = "ghia-jobs";
  form.append(link, summary, description, countdownLine, title, body, actions);
  views.board.append(notice, form, more, jobs, board.element, cards);
  function openTask(task) {
    selected = task;
    show("board");
    views.board.scrollTop = 0;
    notice.textContent = "";
    if (login && !busy.has(task)) discover(task);
  }
  async function discover(task, options = {}) {
    if (!login || busy.has(task)) return;
    busy.add(task);
    notice.textContent = "";
    delete notice.dataset.auto;
    refresh();
    try {
      const result = await chrome.runtime.sendMessage({ type: "ghia-discover", login, task, ...options });
      if (result?.error) { delete notice.dataset.auto; notice.textContent = result.error; }
    } catch { notice.textContent = "暂时无法查找，请稍后重试"; }
    finally { busy.delete(task); await refresh(); }
  }
  function stopCountdown() {
    if (countdown?.timer) clearTimeout(countdown.timer);
    countdown = null;
    countdownLine.textContent = "";
  }
  async function skipCandidate() {
    stopCountdown();
    if (login && editing?.repo && selected === "repo-star") {
      try { await chrome.runtime.sendMessage({ type: "ghia-record-metric", login, metric: "star-skipped" }); } catch { /* ignore */ }
    }
    return discover(selected, { force: true });
  }
  function boardVisible() {
    return panel.dataset.view === "board" && panel.dataset.dismissed !== "true" &&
      panel.dataset.iaMinimized !== "true" && !document.hidden;
  }
  async function runStar(confirmed) {
    if (!login || !editing?.repo || editing.login !== login || editing.task !== "repo-star" ||
        selected !== "repo-star" || busy.has("repo-star") || !boardVisible()) return;
    if (login !== currentLogin()) return refresh();
    const repo = editing.repo;
    stopCountdown();
    blockedRepo = repo;
    busy.add("repo-star");
    delete notice.dataset.auto;
    confirm.disabled = pause.disabled = next.disabled = true;
    notice.textContent = "正在核对 " + repo + " 的 Star 状态…";
    try {
      const result = await chrome.runtime.sendMessage({ type: "ghia-star", login, repo, confirmed });
      if (!result?.ok || !result.status) throw new Error(result?.error || "未收到执行结果，请核对仓库");
      notice.textContent = repo + " · " + result.status;
    } catch (error) {
      notice.textContent = "Star 未确认 · " + (error?.message || "请核对仓库");
    } finally {
      busy.delete("repo-star");
      await refresh();
    }
  }
  function startCountdown(item) {
    stopCountdown();
    if (!item?.repo || selected !== "repo-star") return;
    const state = countdown = { repo: item.repo, remaining: 10000, paused: false };
    chrome.runtime.sendMessage({ type: "ghia-record-metric", login, metric: "star-recommended", id: "rec:" + login + ":" + item.repo }).catch(() => {});
    function tick() {
      if (countdown !== state || state.paused) return;
      if (!boardVisible() || busy.has("repo-star")) {
        state.timer = setTimeout(tick, 1000);
        return;
      }
      if (state.remaining <= 0) return runStar(false);
      countdownLine.textContent = Math.ceil(state.remaining / 1000) + " 秒后默认 Star（GitHub CLI）";
      state.remaining -= 1000;
      state.timer = setTimeout(tick, 1000);
    }
    pause.textContent = "暂停";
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
  confirm.onclick = event => { if (event.isTrusted) runStar(true); };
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
    countdownLine.hidden = !star;
    confirm.hidden = pause.hidden = !star;
    submit.hidden = star;
    submit.textContent = issue ? "确认创建 Issue" : "";
    const locked = busy.has(selected) || (star && executing);
    next.disabled = locked || (star && busy.has("repo-star"));
    confirm.disabled = pause.disabled = locked || busy.has("repo-star");
    submit.disabled = locked;
    if (star && (item.manualOnly || blockedRepo === item.repo || executing)) {
      stopCountdown();
      pause.hidden = true;
      countdownLine.textContent = executing ? "正在通过 GitHub 网页执行…" : "自动执行已停止，可手动确认或换一个";
    } else if (star && boardVisible() && !locked) {
      if (countdown?.repo !== item.repo) startCountdown(item);
    } else if (star && countdown?.repo === item.repo) {
      // A background refresh must not discard pause state.
      return;
    } else stopCountdown();
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (!event.isTrusted || !login || submit.disabled || selected !== "issue-create") return;
    if (login !== currentLogin() || editing?.login !== login || editing.task !== selected) return refresh();
    const msg = { type: "ghia-add", task: selected, repo: editing.repo, title: title.value, body: body.value, login };
    if (!window.confirm("以 @" + login + " 在 " + msg.repo + " 公开创建 Issue「" + msg.title + "」？约 1 分钟后执行，可在看板取消。")) return;
    delete notice.dataset.auto;
    submit.disabled = true;
    try {
      const result = await chrome.runtime.sendMessage(msg);
      if (result.error) { notice.textContent = result.error; return; }
      drafts.delete(msg.login + "/" + msg.repo);
      editing = null;
      form.hidden = true;
      notice.textContent = "已加入排班。执行前可取消。";
      await refresh();
    } finally { submit.disabled = !login; }
  };
  async function refresh() {
    try {
      const seq = ++revision;
      const user = currentLogin();
      if (login !== user) { drafts.clear(); blockedRepo = null; editing = null; form.hidden = true; notice.textContent = ""; stopCountdown(); }
      login = user;
      const state = await chrome.runtime.sendMessage({ type: "ghia-status", login });
      if (seq !== revision) return;
      const stored = await chrome.storage.local.get(["ghiaHistory", ...tasks.map(t => key(t.id))]);
      if (seq !== revision || login !== currentLogin()) return;
      const data = task => login && stored[key(task)] || {};
      const entry = data(selected);
      const candidate = entry.enabled === false ? null : entry.candidate;
      const executing = state.jobs.some(j => j.task === "repo-star" && j.repo === candidate?.repo && !j.result);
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
      if (!editing && (!notice.textContent || notice.dataset.auto)) {
        notice.dataset.auto = "1";
        notice.textContent = tasks.find(t => t.id === selected).label + " · " + status(selected);
      } else if (editing && notice.dataset.auto) notice.textContent = "";
      account.textContent = login ? "当前 GitHub 账号 @" + login : "请先登录 GitHub";
      const running = busy.size || pending.length;
      XrcStatusLight.paintFrame(panel, !login || tasks.some(t => data(t.id).error) ? "warn" : running ? "running" : "idle", account.textContent);
      shell.liveMessage(thread, login ? "@" + login + " · 发现 0–100 Star 的公开仓库\n" +
        tasks.map(t => t.label + " · " + status(t.id)).join("\n") + (pending.length ? "\n待执行 " + pending.length + " 项" : "") : account.textContent);
      board.update(stored.ghiaHistory?.days || {});
      PlatformBoard.taskCards(cards, tasks.map(t => ({ ...t, ruleId: "github-tasks" })), enabled, task => {
        const id = task.id, entry = data(id);
        const job = pending.find(j => j.task === id);
        return { status: job ? job.status || "等待执行" : status(id), note: job?.repo || (enabled[id]
          ? (id === "repo-star" ? "每 30 分钟查找 · 10 秒倒计时默认 Star（gh CLI）" : "每 30 分钟查找 · 逐项确认")
          : ""),
          disabled: !login || busy.has(id), running: busy.has(id) || !!job?.status, failed: !!entry.error,
          runLabel: entry.candidate ? "查看候选" : "立即查找",
          onRun: () => { selected = id; views.board.scrollTop = 0; return entry.candidate ? refresh() : discover(id, { force: true }); },
          onToggle: enabled => { selected = id; return discover(id, { enabled }); } };
      });
    } catch { shell.liveMessage(thread, "无法读取任务，请刷新 GitHub 页面。"); }
  }
  panel.append(head, ...Object.values(views), tabs);
  document.body.append(panel);
  shell.bindFrame(panel, "github");
  shell.onReopen(() => { shell.restore(panel); refresh(); return panel; });
  async function scan() {
    await refresh();
    if (login) await Promise.all(tasks.map(t => discover(t.id)));
  }
  show("chat");
  if (login) tasks.forEach(t => discover(t.id));
  setInterval(scan, 30 * 60000);
  chrome.storage.onChanged.addListener(changes => { if (changes.ghiaHistory || changes.ghiaQueueV1 || Object.keys(changes).some(k => k.startsWith("ghiaDiscover:"))) refresh(); });
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  document.addEventListener("turbo:load", () => { if (!panel.isConnected) document.body.append(panel); scan(); });
})();
