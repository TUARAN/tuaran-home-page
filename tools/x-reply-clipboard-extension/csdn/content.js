(function () {
  "use strict";

  const core = globalThis.CsdnInteractionCore;
  const receipt = globalThis.CsdnCommunityReceipt;
  if (!core) return;

  const PANEL_ID = "csdnia-panel";
  const TASK_ID = core.TASK_ID;
  const VERSION = (() => {
    try { return chrome.runtime?.getManifest?.().version || "5.33.0"; } catch { return "5.33.0"; }
  })();

  let panel;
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
    settings = core.normalizeSettings(stored[core.SETTINGS_KEY]);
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
    const nextAt = Number(taskState.broadcast.nextAt) || 0;
    if (nextAt > Date.now()) return `下次 ${timeLeft(nextAt)}`;
    return "待执行";
  }

  function statusSentence() {
    const last = taskState.broadcast.lastRunAt
      ? `上次 ${formatTime(taskState.broadcast.lastRunAt)}${taskState.broadcast.lastResult === "success" ? "成功" : `：${taskState.broadcast.lastError || taskState.broadcast.lastResult || "未完成"}`}`
      : "还没有群发记录";
    const schedule = settings.enabled.broadcast
      ? (taskState.broadcast.nextAt > Date.now() ? `排班等待 ${timeLeft(taskState.broadcast.nextAt)}` : "排班已开启，打开 CSDN 页面时执行")
      : "排班未开启";
    return `群发对象：${audienceLabel()}；${schedule}；${last}。`;
  }

  function readApiError(payload, response) {
    const status = response?.status || 0;
    const message = String(payload?.msg || `CSDN 接口失败（${status || "网络"}）`);
    const error = new Error(message);
    if (status === 401 || status === 403) error.code = "auth";
    else if (/登录|token|鉴权|未授权/i.test(message)) error.code = "auth";
    else if (/次数|上限|用完|名额|限制/.test(message)) error.code = "quota";
    else error.code = status >= 500 ? "server" : "api-error";
    return error;
  }

  async function csdnApi(path, { method = "GET", body } = {}) {
    const token = readCookie("UserToken");
    const headers = {};
    if (token) headers.Authorization = `token ${token}`;
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(`${core.API_BASE}${path}`, {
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

  async function refreshQuota(force = false) {
    if (!force && Date.now() - quota.at < 60000) return;
    if (quota.loading) return;
    const username = core.normalizeUsername(settings.username || readCookie("UserName"));
    if (!username) {
      quota = { ...quota, at: Date.now(), error: "请先在「我的」填写 CSDN 用户名" };
      return;
    }
    if (!readCookie("UserToken")) {
      quota = { ...quota, at: Date.now(), counts: null, reminds: null, error: "请先登录 CSDN" };
      return;
    }
    quota = { ...quota, loading: true, error: "" };
    try {
      const query = `username=${encodeURIComponent(username)}`;
      const [counts, reminds] = await Promise.all([
        csdnApi(`/mp/notify-business/v1/task/fans/counts?${query}`),
        csdnApi(`/mp/notify-business/v1/task/reminds?${query}`)
      ]);
      quota = { at: Date.now(), loading: false, counts: counts || {}, reminds: reminds || {}, error: "" };
    } catch (error) {
      quota = { ...quota, at: Date.now(), loading: false, error: error?.message || "读取粉丝数据失败" };
    }
  }

  function renderBoardSummary() {
    if (!ui.boardSummary) return;
    const total = taskState.broadcast.total;
    const selectedFans = core.fansForAudience(quota.counts, settings.audience);
    const remaining = core.remainingForAudience(quota.reminds, settings.audience);
    const remainingText = remaining === null ? "—" : String(remaining);
    const fansText = selectedFans === null ? "—" : String(selectedFans);
    ui.boardSummary.replaceChildren(
      ...[
        ["累计群发", String(total)],
        ["剩余次数", quota.loading ? "…" : remainingText],
        [audienceLabel(), fansText],
        ["状态", running ? "执行中" : settings.enabled.broadcast ? "已排班" : "待命"]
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
    ui.taskCards.replaceChildren();
    const task = core.taskById(TASK_ID);
    if (!task) return;
    const card = element("article", "csdnia-task-card");
    card.dataset.taskCard = TASK_ID;
    const head = element("div", "csdnia-task-card-head");
    const title = element("div", "csdnia-task-card-title");
    title.append(element("strong", "", task.label), element("small", "", taskStatus()));
    const toggleLabel = element("label", "csdnia-task-switch");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(settings.enabled.broadcast);
    checkbox.disabled = running;
    checkbox.setAttribute("aria-label", `${task.label}加入排班`);
    checkbox.onchange = async () => {
      checkbox.disabled = true;
      const result = await runtimeMessage({ type: "csdnia-task-set", task: TASK_ID, enabled: checkbox.checked });
      appendAgentMessage("assistant", result.ok ? `${task.label}${checkbox.checked ? "已加入排班" : "已移出排班"}。` : (result.error || "任务设置失败"));
      await refreshPanel();
    };
    toggleLabel.append(checkbox, element("span", "", "排班"));
    head.append(title, toggleLabel);
    card.append(head, element("p", "csdnia-task-desc", task.description));
    const meta = element("p", "csdnia-task-meta", `群发对象：${audienceLabel()} · 文案 ${core.normalizeContent(settings.content).length}/${core.MAX_CONTENT_LENGTH} 字`);
    card.append(meta);
    const controls = element("div", "csdnia-task-card-controls");
    const run = element("button", "csdnia-task-run", running ? "群发中…" : "群发粉丝私信");
    run.type = "button";
    run.dataset.taskRun = TASK_ID;
    run.disabled = running;
    run.onclick = () => runBroadcast({ manual: true });
    controls.append(run);
    card.append(controls);
    const last = taskState.broadcast.lastRunAt
      ? `上次 ${formatTime(taskState.broadcast.lastRunAt)} · ${taskState.broadcast.lastResult === "success" ? "成功" : (taskState.broadcast.lastError || "未完成")}`
      : "还没有群发记录。发送成功后会暂停排班，避免重复推送同一批文章。";
    card.append(element("p", "csdnia-task-note", last));
    ui.taskCards.append(card);
  }

  function renderSettingsFields() {
    if (!ui.usernameInput) return;
    const focused = document.activeElement;
    if (!settingsDirty && focused !== ui.usernameInput) ui.usernameInput.value = settings.username;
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

  async function refreshPanel() {
    if (!panel) return;
    if (document.body && panel.parentNode !== document.body) document.body.append(panel);
    try { await loadState(); } catch { return; }
    const stateLabel = running ? "执行中" : settings.enabled.broadcast ? "已排班" : "待命";
    ui.stateLabel.textContent = stateLabel;
    panel.dataset.running = running || settings.enabled.broadcast ? "true" : "false";
    panel.dataset.collapsed = settings.panelCollapsed ? "true" : "false";
    panel.dataset.expanded = settings.panelExpanded ? "true" : "false";
    ui.collapse.setAttribute("aria-label", settings.panelCollapsed ? "展开面板" : "折叠面板");
    ui.expand.setAttribute("aria-label", settings.panelExpanded ? "恢复面板大小" : "放大面板");
    ui.collapse.title = settings.panelCollapsed ? "展开" : "折叠";
    ui.expand.title = settings.panelExpanded ? "恢复" : "放大";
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
    ui.collapse = headerButton("collapse", "折叠或展开", "−");
    ui.collapse.onclick = async () => {
      const current = (await chrome.storage.local.get(core.SETTINGS_KEY))[core.SETTINGS_KEY];
      const next = core.normalizeSettings(current);
      next.panelCollapsed = !next.panelCollapsed;
      await chrome.storage.local.set({ [core.SETTINGS_KEY]: next });
      await refreshPanel();
    };
    ui.expand = headerButton("expand", "放大或恢复", "⤢");
    ui.expand.onclick = async () => {
      const current = (await chrome.storage.local.get(core.SETTINGS_KEY))[core.SETTINGS_KEY];
      const next = core.normalizeSettings(current);
      next.panelExpanded = !next.panelExpanded;
      await chrome.storage.local.set({ [core.SETTINGS_KEY]: next });
      await refreshPanel();
    };
    const close = headerButton("close", "关闭（点工具栏图标重新打开）", "×");
    close.onclick = () => {
      if (shell) shell.dismiss(panel); else panel.hidden = true;
    };
    actions.append(stateBadge, gear, ui.collapse, ui.expand, close);
    header.append(brand, actions);
    panel.append(header);

    ui.chatView = element("div", "csdnia-view csdnia-chat-view");
    ui.chatView.append(element("p", "csdnia-hint", "CSDN 任务由后台排班，只复用已打开的 CSDN 页面。可以先问状态，或打开看板群发粉丝私信。"));
    ui.thread = element("div", "csdnia-thread");
    ui.thread.append(element("div", "csdnia-msg csdnia-msg-bot", "我是 CSDN 侧大互动智能体。通过 CSDN 官方粉丝群发（私信通道）向粉丝推送新文章；文案和对象可在「我的」修改。"));
    ui.chips = element("div", "csdnia-chips");
    const composer = element("div", "csdnia-composer");
    const input = element("textarea", "csdnia-input");
    input.rows = 2;
    input.placeholder = "例如：现在状态怎么样";
    const send = element("button", "csdnia-send", "发送");
    send.type = "button";
    composer.append(input, send);
    ui.chatView.append(ui.thread, ui.chips, composer);
    const submit = async () => {
      const value = input.value;
      input.value = "";
      await handleSubmit(value);
    };
    send.onclick = submit;
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        submit();
      }
    });

    ui.boardView = element("div", "csdnia-view csdnia-board-view");
    ui.boardHint = element("p", "csdnia-hint", "看板：排班与数据。发送前请确认群发对象与文案。");
    ui.boardSummary = element("div", "csdnia-board-summary");
    ui.quotaNote = element("p", "csdnia-quota-note", "");
    ui.taskCards = element("div", "csdnia-task-cards");
    ui.boardView.append(ui.boardHint, ui.boardSummary, ui.quotaNote, ui.taskCards);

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
    ui.usernameInput.placeholder = "例如：2503_91389547";
    ui.usernameInput.oninput = () => { settingsDirty = true; };
    usernameField.append(ui.usernameInput, element("small", "", "用于查询粉丝数和本周剩余群发次数；默认使用站点 cookie 中的登录账号。"));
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
    contentField.append(contentHead, ui.contentInput, element("small", "", "已预置参考文案和两篇文章链接；修改后点击保存。"));
    const save = element("button", "csdnia-save", "保存设置");
    save.type = "button";
    save.onclick = saveSettingsFromForm;
    const link = element("a", "csdnia-official-link", "打开 CSDN 粉丝服务");
    link.href = "https://mp.csdn.net/mp_others/tools/fanService/fanadd";
    link.target = "_blank";
    link.rel = "noreferrer noopener";
    ui.mineView.append(usernameField, audienceField, contentField, save, link, element("p", "csdnia-mine-note", "发送成功后会自动暂停排班，避免重复推送同一批文章；修改新文案后可重新开启。"));
    // 社区邀请码默认跟随四个平台的统一设置，也可以只给 CSDN 单独设置（panelShell.js）。
    ui.modelCard = globalThis.XrcPanelShell?.modelCard?.("csdn", {
      saveSecret: (value) => globalThis.CsdnCommunityReceipt?.saveSecret(value)
    });
    if (ui.modelCard) ui.mineView.append(ui.modelCard.element);

    ui.footer = element("div", "csdnia-footer");
    ui.statusLine = element("p", "csdnia-status");
    ui.statusLine.hidden = true;
    ui.footerNote = element("small");
    ui.footer.append(ui.statusLine, ui.footerNote);

    ui.tabs = element("nav", "csdnia-bottom-nav");
    ui.tabs.setAttribute("role", "tablist");
    ui.tabs.setAttribute("aria-label", "CSDN 工作区视图");
    for (const [label, view] of [["对话", "chat"], ["看板", "board"], ["我的", "mine"]]) {
      const button = element("button", "csdnia-view-tab", label);
      button.type = "button";
      button.dataset.csdniaView = view;
      button.setAttribute("role", "tab");
      button.onclick = () => showView(view);
      ui.tabs.append(button);
    }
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
    document.body.append(panel);
    showView("chat");
  }

  async function saveSettingsFromForm() {
    const username = core.normalizeUsername(ui.usernameInput.value);
    const content = core.normalizeContent(ui.contentInput.value);
    if (!username) {
      appendAgentMessage("assistant", "请先填写 CSDN 用户名。");
      showView("mine");
      return;
    }
    if (!content) {
      appendAgentMessage("assistant", "群发文案不能为空。");
      showView("mine");
      return;
    }
    const next = core.normalizeSettings({
      ...settings,
      username,
      audience: ui.audienceSelect.value,
      content
    });
    await chrome.storage.local.set({ [core.SETTINGS_KEY]: next });
    settings = next;
    settingsDirty = false;
    quota = { at: 0, loading: false, counts: null, reminds: null, error: "" };
    appendAgentMessage("assistant", "CSDN 群发设置已保存。");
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
      appendAgentMessage("assistant", "已打开「我的」，可以修改 CSDN 用户名、群发对象和群发文案。");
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

  async function notifyActivity(value) {
    try {
      await runtimeMessage({ type: "csdnia-task-activity", task: TASK_ID, running: value });
    } catch {}
  }

  async function runBroadcast({ manual = false } = {}) {
    if (running) return { ok: false, error: "正在执行群发，请稍候" };
    await loadState();
    const username = core.normalizeUsername(settings.username || readCookie("UserName"));
    const content = core.normalizeContent(settings.content);
    if (!username) {
      setStatus("请先在「我的」填写 CSDN 用户名");
      showView("mine");
      return { ok: false, error: "缺少 CSDN 用户名" };
    }
    if (!content) {
      setStatus("请先在「我的」填写群发文案");
      showView("mine");
      return { ok: false, error: "缺少群发文案" };
    }
    if (manual && typeof window.confirm === "function") {
      const ok = window.confirm(`将向 CSDN ${audienceLabel()}发送私信，确认现在群发？`);
      if (!ok) return { ok: false, error: "已取消" };
    }
    running = true;
    await notifyActivity(true);
    setStatus("正在发送 CSDN 粉丝群发…");
    appendAgentMessage("assistant", `开始向${audienceLabel()}发送群发私信…`);
    await refreshPanel();
    let fans = 0;
    let remainAfter = null;
    try {
      const query = `username=${encodeURIComponent(username)}`;
      const reminds = await csdnApi(`/mp/notify-business/v1/task/reminds?${query}`);
      const remain = core.remainingForAudience(reminds, settings.audience);
      if (remain !== null && remain < 1) {
        const error = new Error(`本周「${audienceLabel()}」群发次数已用完`);
        error.code = "quota";
        throw error;
      }
      const counts = quota.counts || await csdnApi(`/mp/notify-business/v1/task/fans/counts?${query}`).catch(() => null);
      if (counts) quota.counts = counts;
      fans = core.fansForAudience(counts, settings.audience) || 0;
      remainAfter = remain === null ? null : Math.max(0, remain - 1);
      const payload = core.fanBroadcastPayload({ ...settings, username, content });
      await csdnApi("/mp/notify-business/v1/task/create", { method: "POST", body: payload });
      receipt?.report?.({ task: core.TASK_NAME, result: "success", targetId: settings.audience, accountHandle: username });
      await runtimeMessage({
        type: "csdnia-task-cycle-complete",
        task: TASK_ID,
        result: "success",
        disable: true,
        nextAt: 0,
        audience: settings.audience,
        fans,
        remain: remainAfter
      });
      quota = { ...quota, at: 0, reminds: { ...(quota.reminds || {}), [core.audienceById(settings.audience).remainKey]: remainAfter } };
      setStatus("CSDN 粉丝群发已提交，请留意私信送达情况");
      appendAgentMessage("assistant", `已向${audienceLabel()}提交群发私信（约 ${fans || "—"} 人）。排班已自动暂停，避免重复推送同一批文章。`);
      return { ok: true };
    } catch (error) {
      const code = error?.code || "api-error";
      const result = code === "quota" ? "limited" : "failed";
      const message = error?.message || "群发失败";
      receipt?.report?.({ task: core.TASK_NAME, result, targetId: settings.audience, accountHandle: username, errorCode: code });
      await runtimeMessage({
        type: "csdnia-task-cycle-complete",
        task: TASK_ID,
        result,
        error: message,
        errorCode: code,
        disable: false,
        nextAt: result === "limited" ? Date.now() + 60 * 60000 : Date.now() + 15 * 60000,
        audience: settings.audience,
        fans,
        remain: remainAfter
      });
      setStatus(`群发失败：${message}`);
      appendAgentMessage("assistant", `群发失败：${message}`);
      if (code === "auth" || /登录/.test(message)) showView("mine");
      return { ok: false, error: message };
    } finally {
      running = false;
      await notifyActivity(false);
      await refreshPanel();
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
      receipt.heartbeat(settings.username || readCookie("UserName") || "");
      setInterval(() => receipt?.heartbeat?.(settings.username || readCookie("UserName") || ""), 120000);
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
      if (message?.type !== "csdnia-run-task" || message.task !== TASK_ID) return undefined;
      if (!running) runBroadcast({ manual: false }).catch(() => {});
      sendResponse?.({ ok: true });
      return undefined;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
