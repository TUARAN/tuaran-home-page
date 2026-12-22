(function () {
  "use strict";

  const core = globalThis.CsdnInteractionCore;
  const receipt = globalThis.CsdnCommunityReceipt;
  if (!core) return;

  const PANEL_ID = "csdnia-panel";
  const TASK_ID = core.TASK_ID;
  const VERSION = (() => {
    try { return chrome.runtime?.getManifest?.().version || "5.43.0"; } catch { return "5.43.0"; }
  })();

  let panel;
  let activity = null;
  let pendingConfirm = null;
  let confirmRevision = 0;
  let preparing = false;
  let running = false;
  let activeView = "chat";
  let settings = core.defaultSettings();
  let taskState = core.normalizeState({});
  let scheduler = {};
  let settingsDirty = false;
  let quota = { at: 0, loading: false, counts: null, reminds: null, error: "" };
  const ui = {};

  function element(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function runtimeMessage(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => resolve(response || { ok: false }));
      } catch (error) {
        resolve({ ok: false, error: error?.message || "扩展后台不可用" });
      }
    });
  }

  function readCookie(name) {
    const part = String(document.cookie || "").split(/;\s*/u).find((item) => item.startsWith(`${name}=`));
    if (!part) return "";
    const raw = part.slice(name.length + 1);
    try { return decodeURIComponent(raw); } catch { return raw; }
  }

  function loginName() {
    return core.normalizeUsername(readCookie("UserName"));
  }

  function formatTime(value) {
    const time = Number(value) || 0;
    if (!time) return "—";
    try {
      return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(time));
    } catch { return new Date(time).toLocaleString(); }
  }

  function timeLeft(value) {
    const seconds = Math.max(0, Math.ceil((Number(value) - Date.now()) / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
  }

  async function loadState() {
    const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY]);
    settings = core.normalizeSettings(stored[core.SETTINGS_KEY], stored[core.STATE_KEY]);
    taskState = core.normalizeState(stored[core.STATE_KEY]);
  }

  function appendAgentMessage(role, text) {
    if (!ui.thread) return;
    const node = element("div", role === "user" ? "csdnia-msg csdnia-msg-user" : "csdnia-msg csdnia-msg-bot", String(text || "").trim());
    ui.thread.append(node);
    ui.thread.scrollTop = ui.thread.scrollHeight;
  }

  function setStatus(message) {
    if (!ui.statusLine) return;
    ui.statusLine.textContent = message || "";
    ui.statusLine.hidden = !message;
  }

  function audienceLabel() {
    return core.audienceById(settings.audience).label;
  }

  function taskStatus() {
    if (running || scheduler?.activeTask === TASK_ID && scheduler?.running) return "执行中";
    if (!settings.enabled.broadcast) return "未加入排班";
    if (taskState.broadcast.needsReview) return "待核对发送记录，核对后取消再勾选";
    if (!settings.username) return "请先在「我的」保存登录账号";
    const nextAt = Number(taskState.broadcast.nextAt) || 0;
    if (nextAt > Date.now()) return `下次 ${timeLeft(nextAt)}`;
    return "待执行";
  }

  function statusSentence() {
    const last = taskState.broadcast.lastRunAt
      ? `上次 ${formatTime(taskState.broadcast.lastRunAt)}${taskState.broadcast.lastResult === "success" ? "成功" : `：${taskState.broadcast.lastError || taskState.broadcast.lastResult || "未完成"}`}`
      : "还没有群发记录";
    const schedule = taskStatus();
    return `群发对象：${audienceLabel()}；${schedule}；${last}。`;
  }

  function readApiError(payload, response) {
    const status = response?.status || 0;
    const message = String(payload?.msg || payload?.message || `CSDN 接口失败（${status || "网络"}）`);
    const error = new Error(message);
    error.apiCode = payload?.code ?? status;
    if ([401, 403].includes(status) || [401, 403].includes(Number(payload?.code))) error.code = "auth";
    else if (/登录|token|鉴权|未授权/i.test(message)) error.code = "auth";
    else if (/次数|上限|用完|名额|限制/.test(message)) error.code = "quota";
    else error.code = status >= 500 ? "server" : "api-error";
    error.rejected = status === 401 || status === 403 || status === 429 ||
      (status >= 200 && status < 300 && payload?.code != null && ["auth", "quota"].includes(error.code));
    return error;
  }

  async function csdnApi(path, { method = "GET", body } = {}) {
    const token = readCookie("UserToken");
    const headers = {};
    if (token) headers.Authorization = `token ${token}`;
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(`${core.API_BASE}${path}`, {
      signal: AbortSignal.timeout(20000),
      method,
      credentials: "include",
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw readApiError(payload, response);
    if (Number(payload?.code) !== 200) throw readApiError(payload, response);
    return payload.data;
  }

  function checkAccount(username) {
    const account = loginName();
    if (!account) throw Object.assign(new Error("未识别登录账号，请打开 CSDN 粉丝服务确认登录后刷新"), { code: "auth" });
    if (account.toLowerCase() !== username.toLowerCase()) {
      throw Object.assign(new Error(`当前登录账号「${account}」与群发账号「${username}」不一致，请到「我的」核对并保存后再排班`), { code: "account" });
    }
  }

  async function prepareBroadcast(plan) {
    checkAccount(plan.username);
    let articles = [];
    if (plan.content.includes(core.ARTICLE_SLOT) || /blog\.csdn\.net/i.test(plan.content)) {
      const result = await runtimeMessage({ type: "csdnia-articles", username: plan.username });
      checkAccount(plan.username);
      if (!result.ok) throw new Error(result.error || "无法读取当前账号文章列表");
      articles = result.articles;
    }
    return core.fanBroadcastPayload(plan, articles);
  }

  async function readAudience(username) {
    checkAccount(username);
    const query = `username=${encodeURIComponent(username)}`;
    const get = async (path, label) => {
      try {
        return await csdnApi(`${path}?${query}`);
      } catch (error) {
        const hint = error.code === "auth" || !readCookie("UserToken") ? "，请到 CSDN 粉丝服务确认登录和权限" : "";
        throw Object.assign(new Error(`${label}失败${error.apiCode ? "（" + error.apiCode + "）" : ""}：${error.message}${hint}`), { code: error.code });
      }
    };
    const reminds = await get("/mp/notify-business/v1/task/reminds", "读取群发额度");
    const counts = await get("/mp/notify-business/v1/task/fans/counts", "读取粉丝数");
    return { counts, reminds };
  }

  async function refreshQuota(force = false) {
    const login = loginName();
    const username = settings.username || login;
    const key = JSON.stringify([login, username]);
    if (quota.key === key && (quota.loading || (!force && Date.now() - quota.at < 60000))) return;
    const request = { key, loading: true, error: "" };
    quota = request;
    try {
      const data = await readAudience(username);
      if (quota !== request) return;
      quota = { key, ...data, at: Date.now(), loading: false, error: "" };
    } catch (error) {
      if (quota !== request) return;
      quota = { key, at: Date.now(), loading: false, counts: null, reminds: null, error: error.message };
    }
  }

  function boardStatus() {
    if (running) return "执行中";
    if (settings.enabled.broadcast && taskState.broadcast.needsReview) return "待核对";
    if (settings.enabled.broadcast && !settings.username) return "待绑定";
    if (settings.enabled.broadcast) return "已排班";
    return taskState.broadcast.lastError ? "已暂停" : "待命";
  }

  function renderBoardSummary() {
    if (!ui.boardSummary) return;
    const total = taskState.broadcast.total;
    ui.board.update(taskState.broadcast.history?.days || {});
    const selectedFans = core.fansForAudience(quota.counts, settings.audience);
    const remaining = core.remainingForAudience(quota.reminds, settings.audience);
    const remainingText = remaining === null ? "—" : String(remaining);
    const fansText = selectedFans === null ? "—" : String(selectedFans);
    ui.boardSummary.replaceChildren(
      ...[
        ["本机累计群发", String(total)],
        ["剩余次数", quota.loading ? "…" : remainingText],
        [audienceLabel(), fansText],
        ["状态", boardStatus()]
      ].map(([label, value]) => {
        const item = element("div", "csdnia-board-stat");
        item.append(element("small", "", label), element("strong", "", value));
        return item;
      })
    );
    if (ui.quotaNote) {
      if (quota.error) ui.quotaNote.textContent = quota.error;
      else if (quota.counts) {
        const all = core.fansForAudience(quota.counts, "all");
        const active = core.fansForAudience(quota.counts, "active");
        const paid = core.fansForAudience(quota.counts, "paid");
        const totalRemain = core.totalRemaining(quota.reminds);
        ui.quotaNote.textContent = `粉丝：全部 ${all ?? "—"} · 活跃 ${active ?? "—"} · 已购专栏 ${paid ?? "—"}${totalRemain === null ? "" : `；本周剩余 ${totalRemain} 次`}`;
      } else if (quota.loading) ui.quotaNote.textContent = "正在读取粉丝与群发次数…";
      else ui.quotaNote.textContent = "打开看板时会读取粉丝数与本周剩余群发次数。";
    }
  }

  function renderTaskCard() {
    if (!ui.taskCards) return;
    PlatformBoard.taskCards(ui.taskCards, core.TASKS, settings.enabled, task => ({
      status: taskStatus(),
      scheduler,
      running,
      nextAt: taskState.broadcast.nextAt,
      review: taskState.broadcast.needsReview,
      failed: !settings.username || taskState.broadcast.lastResult === "failed",
      disabled: running,
      runDisabled: taskState.broadcast.needsReview,
      meta: `群发对象：${audienceLabel()} · 文案 ${core.normalizeContent(settings.content).length}/${core.MAX_CONTENT_LENGTH} 字`,
      note: running && ui.statusLine?.textContent || (taskState.broadcast.lastRunAt
        ? `上次 ${formatTime(taskState.broadcast.lastRunAt)} · ${taskState.broadcast.lastResult === "success" ? "成功" : (taskState.broadcast.lastError || "未完成")}`
        : "还没有群发记录。发送成功后会暂停排班。"),
      runLabel: running ? "群发中…" : "群发粉丝私信",
      onRun: () => runBroadcast({ manual: true }),
      async onToggle(enabled) {
        const login = loginName();
        if (enabled) {
          try { checkAccount(settings.username || login); }
          catch (error) {
            setStatus(error.message);
            showView("mine");
            return;
          }
        }
        const result = await runtimeMessage({ type: "csdnia-task-set", task: TASK_ID, enabled, login });
        appendAgentMessage("assistant", result.ok ? `${task.label}${enabled ? "已加入排班" : "已移出排班"}。` : (result.error || "任务设置失败"));
        await refreshPanel();
      }
    }));
  }

  function renderSettingsFields() {
    if (!ui.usernameInput) return;
    const focused = document.activeElement;
    const login = loginName();
    if (!settingsDirty && focused !== ui.usernameInput) ui.usernameInput.value = settings.username || login;
    ui.accountHint.textContent = login
      ? `当前登录：${login} · 已保存：${settings.username || "未绑定"}`
      : "未识别登录账号，请先登录 CSDN 并刷新页面。";
    ui.useLogin.hidden = !login || (login === settings.username && login === ui.usernameInput.value);
    ui.useLogin.dataset.login = login;
    ui.useLogin.disabled = running;
    ui.useLogin.textContent = `使用当前登录账号 ${login} 并保存设置`;
    if (!settingsDirty && focused !== ui.audienceSelect) ui.audienceSelect.value = settings.audience;
    if (!settingsDirty && focused !== ui.contentInput) ui.contentInput.value = settings.content;
    if (ui.charCount) ui.charCount.textContent = `${core.normalizeContent(ui.contentInput.value).length}/${core.MAX_CONTENT_LENGTH}`;
  }

  function showView(view) {
    activeView = view === "board" ? "board" : view === "mine" ? "mine" : "chat";
    if (!panel) return;
    panel.dataset.view = activeView;
    ui.chatView.hidden = activeView !== "chat";
    ui.boardView.hidden = activeView !== "board";
    ui.mineView.hidden = activeView !== "mine";
    ui.tabs.querySelectorAll("[data-csdnia-view]").forEach((button) => {
      const on = button.dataset.csdniaView === activeView;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-selected", String(on));
    });
    if (activeView === "board") {
      renderBoardSummary();
      renderTaskCard();
      refreshQuota().then(() => { if (activeView === "board") renderBoardSummary(); }).catch(() => {});
    }
    if (activeView === "mine") {
      settingsDirty = false;
      renderSettingsFields();
      ui.modelCard?.refresh().catch(() => {});
    }
  }

  // 整框状态边：与 X 共用 statusLight.js 的级别与颜色。
  function paintFrame() {
    const light = globalThis.XrcStatusLight;
    if (!light || !panel) return;
    const snapshot = running && !scheduler?.running
      ? { ...scheduler, activeTask: TASK_ID, running: true, activeAt: Date.now() }
      : scheduler || {};
    const { model, frame } = light.siteFrame(snapshot, {
      scheduleEnabled: Boolean(settings.enabled.broadcast) || running,
      labels: { [TASK_ID]: "群发粉丝私信" }
    });
    light.paintFrame(panel, frame, model.reason);
  }

  function noteCsdnActivity() {
    if (!activity?.note) return;
    const pending = taskState.broadcast;
    const active = running || Boolean(scheduler?.running && scheduler?.activeTask === TASK_ID);
    let entry;
    if (pendingConfirm) {
      entry = { key: `confirm:broadcast:${pendingConfirm.revision}`, state: "waiting", task: "broadcast",
        text: `等待你确认手动群发 · @${pendingConfirm.plan.username || "未识别"} 向${audienceLabel()}` };
    } else if (active) {
      entry = { key: "run:broadcast", state: "running", task: "broadcast",
        text: running ? "正在核对账号和额度，处理粉丝群发" : "正在执行「群发粉丝私信」" };
    } else if (pending.needsReview) {
      entry = { key: "review:broadcast", state: "waiting", task: "broadcast", text: "上次群发结果还没确认，请先核对 CSDN 发送记录" };
    } else if (!settings.enabled.broadcast) {
      entry = pending.lastResult === "success"
        ? { key: `done:broadcast:${pending.lastRunAt || ""}`, state: "ok", task: "broadcast", text: "上次粉丝群发已提交，排班已暂停" }
        : { key: "idle:off", state: "unknown", text: "粉丝群发没有开启排班" };
    } else if (!settings.username) {
      entry = { key: "bind", state: "paused", text: "等待绑定 CSDN 账号，请到「我的」核对" };
    } else if (pending.lastError) {
      entry = { key: `error:${pending.lastError}`, state: "failed", task: "broadcast", text: `上次群发没有完成：${pending.lastError}` };
    } else if (scheduler?.waiting) {
      entry = { key: `waiting:${scheduler.waiting}`, state: "waiting", text: scheduler.waiting };
    } else if (pending.nextAt > Date.now()) {
      entry = { key: "scheduled", state: "waiting", text: "粉丝群发已排班，等待下次检查" };
    } else {
      entry = { key: "idle:on", state: "waiting", text: "等待执行粉丝群发" };
    }
    void activity.note(entry);
  }

  async function refreshPanel() {
    if (!panel) return;
    if (document.body && panel.parentNode !== document.body) document.body.append(panel);
    try { await loadState(); } catch {
      XrcPanelShell.liveMessage(ui.thread, "我暂时读不到插件状态，请刷新页面。");
      ui.board?.error("本机日报读取失败，请刷新页面。");
      return;
    }
    const stateLabel = boardStatus();
    ui.stateLabel.textContent = stateLabel;
    const pending = taskState.broadcast;
    const summary = pending.needsReview ? "上次群发结果还没确认，请先核对 CSDN 发送记录。"
      : !settings.enabled.broadcast ? (pending.lastResult === "success" ? "上次粉丝群发已提交，排班已暂停。" : "我在待命，粉丝群发没有开启排班。")
      : !settings.username ? "我在等你绑定 CSDN 账号，请到「我的」核对。"
      : pending.lastError ? `上次群发没有完成。原因是${pending.lastError}`
      : pending.nextAt > Date.now() ? `粉丝群发已排班，我会在 ${formatTime(pending.nextAt)} 再检查。`
      : "我在等待粉丝群发任务执行。";
    XrcPanelShell.liveMessage(ui.thread, running ? "我正在核对账号和额度，处理粉丝群发。" :
      XrcPanelShell.taskSentence(scheduler, { [TASK_ID]: "群发粉丝私信" }, settings.enabled.broadcast, summary));
    noteCsdnActivity();
    panel.dataset.running = running || settings.enabled.broadcast ? "true" : "false";
    if (ui.boardHint) ui.boardHint.textContent = `看板：排班与数据。当前对象：${audienceLabel()}；剩余名额以 CSDN 平台为准。`;
    renderBoardSummary();
    renderTaskCard();
    renderSettingsFields();
    paintFrame();
    const waiting = scheduler?.waiting || "";
    ui.footerNote.textContent = waiting || (settings.enabled.broadcast ? "排班开启后，只在已打开的 CSDN 页面执行。" : "在「我的」修改群发文案与对象；看板可立即群发。");
  }

  function render() {
    if (panel) return;
    panel = element("section");
    panel.id = PANEL_ID;
    panel.dataset.collapsed = "false";
    panel.dataset.expanded = "false";
    panel.dataset.view = activeView;

    const header = element("div", "csdnia-header");
    const brand = element("div", "csdnia-brand");
    brand.append(element("div", "csdnia-mark", "C"));
    const identity = element("div", "csdnia-identity");
    identity.append(element("strong", "csdnia-title", "大互动智能体"), element("small", "csdnia-version", `v${VERSION} · CSDN`));
    brand.append(identity);
    const actions = element("div", "csdnia-header-actions");
    const stateBadge = element("span", "csdnia-state");
    ui.stateLabel = element("span", "", "待命");
    stateBadge.append(element("i", "csdnia-state-dot"), ui.stateLabel);
    const shell = globalThis.XrcPanelShell;
    activity = shell.createActivity ? shell.createActivity(panel, "csdn", { mount: false, buttonClass: "csdnia-icon-button" }) : null;
    const headerButton = (name, label, glyph) => {
      if (shell) return shell.iconButton("csdnia-icon-button", name, label);
      const button = element("button", "csdnia-icon-button", glyph);
      button.type = "button";
      button.title = label;
      button.setAttribute("aria-label", label);
      return button;
    };
    const gear = headerButton("settings", "我的", "⚙");
    gear.onclick = () => showView(activeView === "mine" ? "chat" : "mine");
    ui.expand = shell.sizeButton(panel, "csdnia-icon-button");
    const close = headerButton("close", "关闭（点工具栏图标重新打开）", "×");
    close.onclick = () => {
      if (shell) shell.dismiss(panel); else panel.hidden = true;
    };
    actions.append(stateBadge);
    if (activity) actions.append(activity.button);
    actions.append(gear, ui.expand, close);
    header.append(brand, actions);
    panel.append(header);

    ui.chatView = element("div", "csdnia-view csdnia-chat-view");
    const { thread, chips } = XrcPanelShell.chat(ui.chatView, "例如：现在状态怎么样", handleSubmit);
    ui.thread = thread;
    ui.chips = chips;

    ui.boardView = element("div", "csdnia-view csdnia-board-view");
    ui.boardHint = element("p", "csdnia-hint", "看板：排班与数据。发送前请确认群发对象与文案。");
    ui.board = PlatformBoard.create({ metrics: [["success", "群发提交"], ["failed", "失败或未确认"], ["limited", "额度受限"]] });
    ui.boardSummary = element("div", "csdnia-board-summary");
    ui.quotaNote = element("p", "csdnia-quota-note", "");
    ui.taskCards = element("div");
    ui.boardView.append(ui.board.element, ui.boardHint, element("strong", "ia-task-group", "实时数据 · 本机累计含旧版"), ui.boardSummary, ui.quotaNote, ui.taskCards);

    ui.mineView = element("div", "csdnia-view csdnia-mine-view");
    const mineTitle = element("div", "csdnia-mine-title");
    mineTitle.append(element("small", "", "MINE"), element("strong", "", "我的"));
    ui.mineView.append(mineTitle, element("p", "csdnia-hint", "群发通过 CSDN 官方「粉丝群发」的私信通道发送，每周可用次数由平台决定。文案最多 300 字。"));
    const usernameField = element("label", "csdnia-field");
    usernameField.append(element("strong", "", "CSDN 用户名"));
    ui.usernameInput = element("input");
    ui.usernameInput.type = "text";
    ui.usernameInput.autocomplete = "off";
    ui.usernameInput.spellcheck = false;
    ui.usernameInput.placeholder = "登录 CSDN 后自动识别";
    ui.usernameInput.readOnly = true;
    ui.accountHint = element("small");
    ui.useLogin = element("button", "csdnia-save");
    ui.useLogin.type = "button";
    ui.useLogin.hidden = true;
    ui.useLogin.onclick = useCurrentLogin;
    usernameField.append(ui.usernameInput, ui.accountHint, element("small", "", "账号来自当前登录会话。切换群发账号后需重新排班。"));
    const audienceField = element("label", "csdnia-field");
    audienceField.append(element("strong", "", "群发对象"));
    ui.audienceSelect = document.createElement("select");
    for (const audience of core.AUDIENCES) {
      const option = document.createElement("option");
      option.value = audience.id;
      option.textContent = audience.label;
      ui.audienceSelect.append(option);
    }
    ui.audienceSelect.onchange = () => {
      settingsDirty = true;
      if (ui.contentInput) renderSettingsFields();
      renderBoardSummary();
    };
    audienceField.append(ui.audienceSelect, element("small", "", "官方粉丝群发支持全部粉丝、活跃粉丝和已购买专栏粉丝。"));
    const contentField = element("label", "csdnia-field");
    const contentHead = element("span", "csdnia-field-head");
    contentHead.append(element("strong", "", "群发文案"), ui.charCount = element("small", "csdnia-char-count", `${core.DEFAULT_CONTENT.length}/${core.MAX_CONTENT_LENGTH}`));
    ui.contentInput = document.createElement("textarea");
    ui.contentInput.rows = 8;
    ui.contentInput.maxLength = core.MAX_CONTENT_LENGTH;
    ui.contentInput.spellcheck = false;
    ui.contentInput.oninput = () => {
      settingsDirty = true;
      if (ui.charCount) ui.charCount.textContent = `${core.normalizeContent(ui.contentInput.value).length}/${core.MAX_CONTENT_LENGTH}`;
    };
    contentField.append(contentHead, ui.contentInput, element("small", "", "{{文章列表}} 会在执行时填入绑定账号公开列表的前两篇文章。修改后请保存。"));
    const preview = element("button", "csdnia-save", "读取文章并预览");
    preview.type = "button";
    preview.onclick = async () => {
      preview.disabled = true;
      const username = ui.usernameInput.value;
      try {
        const payload = await prepareBroadcast({ username, content: ui.contentInput.value });
        window.alert("预览 · " + username + "\n\n" + payload.content);
      } catch (error) { setStatus(error.message); }
      finally { preview.disabled = false; }
    };
    const save = element("button", "csdnia-save", "保存设置");
    save.type = "button";
    save.onclick = saveSettingsFromForm;
    const link = element("a", "csdnia-official-link", "打开 CSDN 粉丝服务");
    link.href = "https://mp.csdn.net/mp_others/tools/fanService/fanadd";
    link.target = "_blank";
    link.rel = "noreferrer noopener";
    ui.mineView.append(usernameField, ui.useLogin, audienceField, contentField, preview, save, link, element("p", "csdnia-mine-note", "发送成功后会自动暂停排班，避免重复推送同一批文章；修改新文案后可重新开启。"));
    ui.modelCard = globalThis.XrcPanelShell?.modelCard?.("csdn");
    if (ui.modelCard) ui.mineView.append(ui.modelCard.element);

    ui.footer = element("div", "csdnia-footer");
    ui.statusLine = element("p", "csdnia-status");
    ui.statusLine.hidden = true;
    ui.footerNote = element("small");
    ui.footer.append(ui.statusLine, ui.footerNote);

    ui.tabs = XrcPanelShell.navigation("csdnia", "CSDN ", showView);
    for (const [label, action] of [["今日状态", "status"], ["看板", "board"], ["群发粉丝私信", "run"], ["我的", "mine"]]) {
      const chip = element("button", "csdnia-chip", label);
      chip.type = "button";
      chip.onclick = () => {
        if (action === "status") appendAgentMessage("assistant", statusSentence());
        else if (action === "board") showView("board");
        else if (action === "run") runBroadcast({ manual: true });
        else if (action === "mine") showView("mine");
      };
      ui.chips.append(chip);
    }

    panel.append(ui.chatView, ui.boardView, ui.mineView, ui.footer, ui.tabs);
    if (activity) panel.append(activity.element);
    document.body.append(panel);
    shell.bindFrame(panel, "csdn");
    showView("chat");
  }

  async function useCurrentLogin() {
    const login = loginName();
    if (!login || login !== ui.useLogin.dataset.login) {
      renderSettingsFields();
      setStatus("登录账号已变化，请重新核对。");
      return;
    }
    ui.usernameInput.value = login;
    await saveSettingsFromForm();
  }

  async function saveSettingsFromForm() {
    const username = core.normalizeUsername(ui.usernameInput.value);
    const content = core.normalizeContent(ui.contentInput.value);
    try { checkAccount(username || loginName()); }
    catch (error) {
      setStatus(error.message);
      return;
    }
    if (!username) {
      setStatus("请先登录 CSDN 并绑定当前账号。");
      return;
    }
    if (!content) {
      setStatus("群发文案不能为空。");
      return;
    }
    const changed = Boolean(settings.username) && settings.username.toLowerCase() !== username.toLowerCase();
    const next = core.normalizeSettings({
      ...settings,
      enabled: { broadcast: !changed && settings.enabled.broadcast },
      username,
      audience: ui.audienceSelect.value,
      content
    });
    await chrome.storage.local.set({ [core.SETTINGS_KEY]: next });
    settings = next;
    settingsDirty = false;
    quota = { at: 0, loading: false, counts: null, reminds: null, error: "" };
    const feedback = changed ? `已保存群发账号「${username}」，请核对文案后重新排班。` : "CSDN 群发设置已保存。";
    setStatus(feedback);
    appendAgentMessage("assistant", feedback);
    await refreshPanel();
    if (activeView === "board") refreshQuota(true).then(() => renderBoardSummary()).catch(() => {});
  }

  async function handleSubmit(text) {
    const value = String(text || "").trim();
    if (!value) return;
    appendAgentMessage("user", value);
    if (/看板|排班|任务/.test(value)) {
      showView("board");
      appendAgentMessage("assistant", statusSentence());
      return;
    }
    if (/我的|设置|文案|配置/.test(value)) {
      showView("mine");
      appendAgentMessage("assistant", "已打开「我的」，可以绑定当前登录账号、预览文章和修改群发设置。");
      return;
    }
    if (/群发|私信|推送|发文章|新文章/.test(value)) {
      appendAgentMessage("assistant", `准备向${audienceLabel()}发送私信。`);
      await runBroadcast({ manual: true });
      return;
    }
    if (/状态|进度|怎么样/.test(value)) {
      appendAgentMessage("assistant", statusSentence());
      return;
    }
    appendAgentMessage("assistant", "可以问「状态」、打开「看板」，或直接说「群发粉丝私信」。文案和对象在「我的」修改。");
  }

  async function runBroadcast({ manual = false } = {}) {
    if (running || preparing || pendingConfirm) return { ok: false, error: "正在执行群发，请稍候" };
    preparing = true;
    try {
      await loadState();
      if (taskState.broadcast.needsReview) {
        setStatus("请先核对 CSDN 群发记录，确认后取消再勾选排班。");
        return { ok: false, error: "待核对" };
      }
      if (!manual && (!settings.username || !core.nextDueTask({ settings, state: taskState }))) {
        return { ok: false, error: "未到执行时间或未绑定账号" };
      }
      const username = settings.username || (manual ? loginName() : "");
      const plan = { ...settings, username };
      if (manual) {
        let payload;
        try { payload = await prepareBroadcast(plan); }
        catch (error) {
          setStatus(error.message);
          showView("mine");
          return { ok: false, error: error.message };
        }
        return requestManualConfirm(plan, payload);
      }
      running = true;
      return await executeBroadcast(plan, false);
    } finally {
      preparing = false;
      if (running) {
        running = false;
        await refreshPanel();
      }
    }
  }

  function requestManualConfirm(plan, payload) {
    const revision = ++confirmRevision;
    pendingConfirm = { revision, plan, payload };
    const card = globalThis.XrcPanelShell?.chatConfirm?.(ui.thread, {
      title: "需要你确认",
      text: `将使用 CSDN 账号「${plan.username || "未识别"}」向${audienceLabel()}发送私信，确认现在群发？\n\n${payload.content}`,
      confirmLabel: "确认群发",
      cancelLabel: "先不",
      onConfirm: async () => {
        if (pendingConfirm?.revision !== revision) return { message: "确认请求已失效。" };
        pendingConfirm = null;
        if (running) {
          await refreshPanel();
          return { message: "正在执行群发，请稍候。" };
        }
        running = true;
        try {
          const result = await executeBroadcast(plan, true, payload);
          return { message: result?.ok ? "已提交群发。" : `未提交：${result?.error || "请核对 CSDN 群发记录"}` };
        } finally {
          running = false;
          await refreshPanel();
        }
      },
      onCancel: async () => {
        if (pendingConfirm?.revision === revision) pendingConfirm = null;
        setStatus("已取消群发");
        await refreshPanel();
      }
    });
    if (!card) {
      pendingConfirm = null;
      return { ok: false, error: "当前无法显示确认卡" };
    }
    showView("chat");
    void refreshPanel();
    return { ok: true, pending: true };
  }

  async function executeBroadcast(plan, manual, prepared = null) {
    const { username, content, audience } = plan;
    let payload = prepared;
    if (manual && !payload) {
      try { payload = await prepareBroadcast(plan); }
      catch (error) {
        setStatus(error.message);
        showView("mine");
        return { ok: false, error: error.message };
      }
    }
    const claim = await runtimeMessage({ type: "csdnia-task-activity", task: TASK_ID, running: true });
    if (!claim.ok) {
      setStatus(claim.error || "无法确认排班状态，未提交");
      return claim;
    }
    let fans = 0;
    let remainAfter = null;
    const eventId = globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
    let submitting = false;
    let completed = false;
    try {
      if (!username || !content) throw new Error("请在「我的」补全 CSDN 用户名和群发文案");
      payload ??= await prepareBroadcast(plan);
      setStatus("正在核对 CSDN 账号、群发额度和粉丝数…");
      const { counts, reminds } = await readAudience(username);
      const remain = core.remainingForAudience(reminds, audience);
      if (remain === null) throw new Error("未读到可用群发次数，请在 CSDN 粉丝服务核对");
      if (remain < 1) throw Object.assign(new Error("本周群发次数已用完"), { code: "quota" });
      fans = core.fansForAudience(counts, audience);
      if (!fans) throw new Error(fans === 0 ? "当前对象没有粉丝" : "未读到当前对象的粉丝数");
      await loadState();
      if ((!manual && !settings.enabled.broadcast) || (settings.username || (manual ? loginName() : "")) !== username || settings.content !== content || settings.audience !== audience) {
        throw new Error("排班或群发设置已变更，请重新确认");
      }
      checkAccount(username);
      const reserved = await runtimeMessage({ type: "csdnia-reserve", manual, username, content, audience });
      if (!reserved.ok) throw new Error(reserved.error || "未能保存提交状态");
      checkAccount(username);
      submitting = true;
      await csdnApi("/mp/notify-business/v1/task/create", { method: "POST", body: payload });
      remainAfter = Math.max(0, remain - 1);
      receipt?.report?.({ task: core.TASK_NAME, result: "success", targetId: audience, accountHandle: username });
      const saved = await runtimeMessage({
        type: "csdnia-task-cycle-complete", eventId, username, occurredAt: Date.now(),
        task: TASK_ID,
        result: "success",
        nextAt: 0,
        audience,
        fans,
        remain: remainAfter
      });
      completed = saved.ok;
      if (!completed) {
        setStatus("已提交，排班已暂停。本机记录保存失败，请在 CSDN 核对，勿重复发送。");
        return { ok: true, recorded: false };
      }
      quota = { ...quota, at: 0, reminds: { ...(quota.reminds || {}), [core.audienceById(audience).remainKey]: remainAfter } };
      setStatus("CSDN 粉丝群发已提交，请留意私信送达情况");
      appendAgentMessage("assistant", `已向${audienceLabel()}提交群发私信（约 ${fans || "—"} 人）。排班已自动暂停，避免重复推送同一批文章。`);
      return { ok: true };
    } catch (error) {
      const code = error?.code || "api-error";
      const result = code === "quota" ? "limited" : "failed";
      const reason = error?.message || "请求失败";
      const needsReview = submitting && !error.rejected;
      const retryMinutes = code === "quota" ? 360 : 15;
      const message = needsReview
        ? `提交未确认：${reason}。请先核对 CSDN 群发记录，避免重复发送`
        : `未提交：${reason}`;
      receipt?.report?.({ task: core.TASK_NAME, result, targetId: audience, accountHandle: username, errorCode: code });
      const saved = await runtimeMessage({
        type: "csdnia-task-cycle-complete", eventId, username, occurredAt: Date.now(),
        task: TASK_ID,
        result,
        error: message,
        errorCode: code,
        needsReview,
        nextAt: needsReview ? 0 : Date.now() + retryMinutes * 60000,
        audience,
        fans,
        remain: remainAfter
      });
      completed = saved.ok;
      const retry = !needsReview && saved.enabled ? `，${code === "quota" ? "6 小时" : "15 分钟"}后重试` : "";
      const feedback = completed ? message + retry : `${message}。排班状态保存失败，请手动检查`;
      setStatus(feedback);
      appendAgentMessage("assistant", feedback);
      return { ok: false, error: message };
    } finally {
      if (!completed) await runtimeMessage({ type: "csdnia-task-activity", task: TASK_ID, running: false });
      if (activeView === "board") refreshQuota(true).then(() => renderBoardSummary()).catch(() => {});
    }
  }

  globalThis.XrcPanelShell?.onReopen(async () => {
    if (!panel) render();
    if (!panel) return { ok: false, error: "panel-not-ready" };
    const shown = globalThis.XrcPanelShell.restore(panel);
    panel.hidden = false;
    await refreshPanel();
    return { ok: true, shown };
  });

  async function start() {
    try { render(); } catch { /* 页面尚未就绪时由下一次刷新重试 */ }
    try { await loadState(); } catch {}
    try { await refreshPanel(); } catch {}
    if (!panel && document.body) {
      try { render(); } catch {}
    }
    runtimeMessage({ type: "csdnia-scheduler-kick" }).catch(() => {});
    runtimeMessage({ type: "csdnia-task-resume" }).then((result) => {
      if (result?.ok && result.task === TASK_ID && !running) runBroadcast({ manual: false }).catch(() => {});
    }).catch(() => {});
    if (receipt?.heartbeat) {
      const reportLogin = () => {
        if (loginName()) receipt.heartbeat(loginName());
      };
      reportLogin();
      setInterval(reportLogin, 120000);
    }
    setInterval(() => { refreshPanel().catch(() => {}); }, 2000);
    setInterval(() => {
      if (activeView === "board") refreshQuota().then(() => renderBoardSummary()).catch(() => {});
    }, 30000);
    chrome.storage.onChanged?.addListener((_changes, area) => {
      if (area !== "local") return;
      refreshPanel().catch(() => {});
    });
  }

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "csdnia-page-articles") {
        const username = loginName();
        const matches = username && username.toLowerCase() === message.username.toLowerCase()
          && (location.origin + location.pathname.replace(/\/$/, "")).toLowerCase() === core.blogUrl(username).toLowerCase();
        const list = matches && document.querySelector(".article-list");
        sendResponse({ articles: list ? core.articleList(list.outerHTML, username) : [] });
        return undefined;
      }
      if (message?.type !== "csdnia-run-task" || message.task !== TASK_ID) return undefined;
      if (!running) runBroadcast({ manual: false }).catch(() => {});
      sendResponse?.({ ok: true });
      return undefined;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
