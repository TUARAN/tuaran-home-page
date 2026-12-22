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
  const { thread, chips } = shell.chat(views.chat, "输入「看板」「排班」或「我的」", text => {
    if (/issue|议题/i.test(text)) return edit("issue-create");
    if (text.trim() === "排班" || /star/i.test(text)) return edit("repo-star");
    if (text.trim() === "我的") return show("mine");
    show("board");
  });
  for (const [label, action] of [["Star 仓库", () => edit("repo-star")], ["创建 Issue", () => edit("issue-create")], ["查看看板", () => show("board")]]) {
    const chip = node("button", label);
    chip.onclick = action;
    chips.append(chip);
  }
  const account = node("p");
  views.mine.append(account, shell.modelCard("github").element);
  const tasks = [{ id: "repo-star", label: "Star 仓库" }, { id: "issue-create", label: "创建 Issue" }];
  const board = PlatformBoard.create({ metrics: [...tasks.map(t => [t.id, t.label]), ["failed", "未完成"]] });
  const cards = node("div");
  let login, selected;
  const form = node("form");
  form.hidden = true;
  const repo = node("input"), title = node("input"), body = node("textarea");
  for (const [field, hint] of [[repo, "公开仓库 owner/repo"], [title, "Issue 标题"], [body, "问题描述、复现步骤或建议"]]) {
    field.placeholder = hint;
    field.setAttribute("aria-label", hint);
  }
  title.maxLength = 180;
  body.rows = 5;
  const submit = node("button");
  submit.type = "submit";
  const cancel = node("button", "取消");
  cancel.type = "button";
  cancel.onclick = () => { form.hidden = true; };
  const notice = node("p");
  notice.setAttribute("role", "status");
  const jobs = node("div");
  form.append(repo, title, body, node("small", "约一分钟后公开执行，每分钟一项。退出浏览器后队列清空。创建前请核对贡献指南和已有 Issue。"), submit, cancel);
  views.board.append(form, notice, jobs, board.element, cards);
  function edit(task) {
    selected = task;
    show("board");
    form.hidden = false;
    submit.textContent = task === "repo-star" ? "加入 Star 排班" : "加入 Issue 排班";
    repo.value = document.querySelector('meta[name="octolytics-dimension-repository_nwo"]')?.content || "";
    title.hidden = body.hidden = task === "repo-star";
    title.required = body.required = !title.hidden;
    repo.required = true;
    notice.textContent = "";
    views.board.scrollTop = 0;
    repo.focus();
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (!event.isTrusted || !login || submit.disabled) return;
    if (login !== currentLogin()) return refresh();
    const msg = { type: "ghia-add", task: selected, repo: repo.value, title: title.value, body: body.value, login };
    if (!window.confirm("使用 @" + login + " 在 " + msg.repo + " 自动执行 " + (title.hidden ? "Star" : "创建 Issue：" + msg.title) + "？")) return;
    submit.disabled = true;
    try {
      const result = await chrome.runtime.sendMessage(msg);
      if (result.error) { notice.textContent = result.error; return; }
      form.reset();
      form.hidden = true;
      notice.textContent = "已加入排班。执行前可取消。";
      await refresh();
    } finally { submit.disabled = !login; }
  };
  async function refresh() {
    try {
      login = currentLogin();
      const state = await chrome.runtime.sendMessage({ type: "ghia-status", login });
      submit.disabled = !login;
      submit.textContent = login ? "以 @" + login + (selected === "repo-star" ? " 安排 Star" : " 安排创建 Issue") : "请先登录 GitHub";
      jobs.replaceChildren();
      for (const job of state.jobs) {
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
      const pending = state.jobs.filter(job => job.due);
      account.textContent = login ? "当前 GitHub 账号 @" + login : "请先登录 GitHub";
      XrcStatusLight.paintFrame(panel, !login ? "warn" : pending.length ? "running" : "idle", account.textContent);
      shell.liveMessage(thread, account.textContent + "。待执行 " + pending.length + " 项。请在看板指定仓库，核对账号和公开内容。");
      board.update((await chrome.storage.local.get("ghiaHistory")).ghiaHistory?.days || {});
      const enabled = Object.fromEntries(pending.map(job => [job.task, true]));
      PlatformBoard.taskCards(cards, tasks.map(t => ({ ...t, ruleId: "github-tasks" })), enabled, task => {
        const job = pending.find(j => j.task === task.id) || state.jobs.filter(j => j.task === task.id).at(-1);
        return { status: job?.status || (job ? "等待执行" : "待命"), note: job?.repo, runLabel: "添加仓库", onRun: () => edit(task.id), onToggle: checked => checked ? edit(task.id) : jobs.scrollIntoView() };
      });
    } catch { shell.liveMessage(thread, "无法读取任务，请刷新 GitHub 页面。"); }
  }
  panel.append(head, ...Object.values(views), tabs);
  document.body.append(panel);
  shell.bindFrame(panel, "github");
  shell.onReopen(() => { shell.restore(panel); refresh(); return panel; });
  show("chat");
  chrome.storage.onChanged.addListener(changes => { if (changes.ghiaHistory) refresh(); });
  window.addEventListener("focus", refresh);
  document.addEventListener("turbo:load", () => { if (!panel.isConnected) document.body.append(panel); refresh(); });
})();
