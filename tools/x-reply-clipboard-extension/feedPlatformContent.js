// 资讯流平台共用的页面面板与任务执行器。平台只提供 DOM 适配与账号识别。
(function (root) {
  "use strict";

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function textOf(node) {
    return String(node?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function isVisible(node) {
    if (!node) return false;
    const view = node.ownerDocument?.defaultView || root;
    const style = view?.getComputedStyle?.(node);
    if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) return false;
    return typeof node.getClientRects === "function" ? node.getClientRects().length > 0 : true;
  }

  function clickNode(node) {
    if (!node) return false;
    try { node.scrollIntoView?.({ block: "center", inline: "center" }); } catch { /* optional */ }
    try { node.focus?.({ preventScroll: true }); } catch { /* optional */ }
    if (typeof node.click === "function") {
      node.click();
      return true;
    }
    const doc = node.ownerDocument;
    const view = doc?.defaultView;
    const EventCtor = view?.MouseEvent || root.MouseEvent;
    if (typeof EventCtor === "function") {
      node.dispatchEvent?.(new EventCtor("click", { bubbles: true, cancelable: true, view }));
      return true;
    }
    return false;
  }

  function findActionButton(container, selectors = [], pattern = null) {
    if (!container) return null;
    for (const selector of selectors) {
      for (const node of container.querySelectorAll(selector)) {
        if (!isVisible(node) || node.disabled) continue;
        if (pattern && !pattern.test(textOf(node))) continue;
        return node;
      }
    }
    if (!pattern) return null;
    for (const node of container.querySelectorAll('button, [role="button"], a')) {
      if (!isVisible(node) || node.disabled) continue;
      if (pattern.test(textOf(node))) return node;
    }
    return null;
  }

  function fillEditable(editor, text) {
    if (!editor) return false;
    const doc = editor.ownerDocument;
    const view = doc?.defaultView;
    const tag = String(editor.tagName || "").toLowerCase();
    if (tag === "textarea" || tag === "input") {
      const proto = tag === "textarea" ? view?.HTMLTextAreaElement?.prototype : view?.HTMLInputElement?.prototype;
      const setter = proto ? Object.getOwnPropertyDescriptor(proto, "value")?.set : null;
      if (setter) setter.call(editor, text);
      else editor.value = text;
      const InputCtor = view?.InputEvent || view?.Event;
      editor.dispatchEvent?.(new Event("input", { bubbles: true }));
      if (InputCtor) editor.dispatchEvent?.(new InputCtor("input", { bubbles: true, inputType: "insertText", data: text }));
      editor.dispatchEvent?.(new Event("change", { bubbles: true }));
      return true;
    }
    editor.focus?.({ preventScroll: true });
    try {
      const selection = view?.getSelection?.();
      if (selection && doc.createRange) {
        const range = doc.createRange();
        range.selectNodeContents(editor);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      if (doc.execCommand?.("insertText", false, text)) return true;
    } catch { /* fallback below */ }
    editor.textContent = text;
    const InputCtor = view?.InputEvent || view?.Event;
    if (InputCtor) editor.dispatchEvent?.(new InputCtor("input", { bubbles: true, inputType: "insertText", data: text }));
    else editor.dispatchEvent?.(new Event("input", { bubbles: true }));
    return true;
  }

  async function waitFor(check, timeout = 6000, interval = 200) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        const value = await check();
        if (value) return value;
      } catch { /* keep polling */ }
      await sleep(interval);
    }
    return null;
  }

  function timeLeft(value) {
    const seconds = Math.max(0, Math.ceil((Number(value) - Date.now()) / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
  }

  function formatTime(value) {
    const time = Number(value) || 0;
    if (!time) return "—";
    try {
      return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(time));
    } catch { return new Date(time).toLocaleString(); }
  }

  function escapeRe(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  const helpers = { sleep, textOf, isVisible, clickNode, findActionButton, fillEditable, waitFor, timeLeft, formatTime };
  root.XrcFeedPlatformContent = { mount, helpers };

  function mount(core, config) {
    if (!core || !config) return;
    const messageType = (name) => `${core.PREFIX}-${name}`;
    const panelId = config.panelId || `${core.PREFIX}-panel`;
    const receipt = root[config.receiptGlobal || core.RECEIPT_GLOBAL] || null;
    const version = (() => {
      try { return root.chrome?.runtime?.getManifest?.().version || config.versionFallback || "6.4.0"; } catch { return config.versionFallback || "6.4.0"; }
    })();
    const labels = Object.fromEntries(core.TASKS.map((task) => [task.id, task.label]));
    const metrics = [["success", "成功"], ["failed", "失败或未确认"], ["limited", "额度受限"], ["skipped", "已跳过"]];

    let panel;
    let activity = null;
    let feedRunning = "";
    let feedPreparing = "";
    let activeView = "chat";
    let settings = core.defaultSettings();
    let taskState = core.normalizeState({});
    let scheduler = {};
    const ui = {};

    function el(tag, className = "", text = "") {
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

    function currentAccount() {
      try {
        const account = config.executionAccount();
        return /^[a-z0-9_.-]{1,80}$/i.test(account) && !/^(?:0+|unknown|default|undefined|null)$/i.test(account) ? account : "";
      } catch { return ""; }
    }

    // 只读取站点的验证控件与系统提示，避免把文章正文或扩展面板的文字当作风控。
    function riskMessage() {
      if (/\/(?:captcha|verify|challenge|account\/unhuman)(?:\/|$)/i.test(location.pathname)) return "请先在平台完成安全验证";
      const controls = document.querySelectorAll('iframe[src*="captcha"], iframe[src*="/verify"], .Captcha, .SignFlow, [class*="captcha-verify"]');
      if ([...controls].some(isVisible)) return "请先在平台登录或完成安全验证";
      const notices = document.querySelectorAll('[role="alert"], [role="dialog"], [class*="Toast"], [class*="toast"], .Modal, .modal');
      for (const notice of notices) {
        if (!isVisible(notice) || panel?.contains(notice)) continue;
        const text = textOf(notice);
        if (/操作过于频繁|操作频繁|请求过于频繁|今日.*已达上限|稍后再试/.test(text)) return "平台提示操作受限，请稍后再试";
        if (/安全验证|请完成验证|滑动验证|异常访问|账号异常|请先登录/.test(text)) return "请先在平台登录或完成安全验证";
      }
      return "";
    }

    function assertReady(account) {
      const risk = riskMessage();
      if (risk) throw Object.assign(new Error(risk), { code: "limited" });
      if (!isFeedPage() || !account || currentAccount() !== account) {
        throw Object.assign(new Error("执行页或登录账号已变化"), { code: "auth" });
      }
    }

    function requestTask(task) {
      return runtimeMessage({ type: messageType("task-run-now"), task, login: currentAccount() });
    }

    function currentDisplayName() {
      try { return String(config.displayName?.() || "").trim().slice(0, 60); } catch { return ""; }
    }

    function currentProfile() {
      try {
        const profile = config.accountProfile?.();
        if (!profile || typeof profile !== "object") return null;
        const handle = currentAccount();
        return handle ? { ...profile, displayName: profile.displayName || currentDisplayName() } : null;
      } catch { return null; }
    }

    function isFeedPage() {
      if (typeof config.isFeedPage === "function") {
        try { return Boolean(config.isFeedPage()); } catch { return false; }
      }
      try {
        const target = new URL(core.FEED_URL);
        const here = new URL(location.href);
        return target.origin === here.origin && here.pathname.replace(/\/$/, "") === target.pathname.replace(/\/$/, "");
      } catch { return false; }
    }

    async function loadState() {
      const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY, core.SCHEDULER_KEY]);
      scheduler = stored[core.SCHEDULER_KEY] || {};
      settings = core.normalizeSettings(stored[core.SETTINGS_KEY], stored[core.STATE_KEY]);
      taskState = core.normalizeState(stored[core.STATE_KEY]);
    }

    function setStatus(message) {
      if (!ui.statusLine) return;
      ui.statusLine.textContent = message || "";
      ui.statusLine.hidden = !message;
    }

    function appendMessage(role, text) {
      if (!ui.thread) return;
      const node = el("div", role === "user" ? "xrc-feed-msg xrc-feed-msg-user" : "xrc-feed-msg xrc-feed-msg-bot", String(text || "").trim());
      ui.thread.append(node);
      ui.thread.scrollTop = ui.thread.scrollHeight;
    }

    function mergedHistory() {
      const days = {};
      for (const task of core.TASKS) {
        const history = taskState[task.id]?.history;
        for (const [date, row] of Object.entries(history?.days || {})) {
          const target = (days[date] ||= { accounts: {} });
          for (const [account, counts] of Object.entries(row.accounts || {})) {
            const dest = (target.accounts[account] ||= {});
            for (const [key] of metrics) dest[key] = (dest[key] || 0) + (Number(counts[key]) || 0);
          }
        }
      }
      return days;
    }

    function taskPhase(task) {
      const item = taskState[task.id] || {};
      const used = core.dailyCount(task.id, taskState);
      const limit = core.dailyLimit(task.id);
      const active = Boolean((feedRunning && feedRunning === task.id) || (scheduler?.running && scheduler?.activeTask === task.id));
      if (active) return "执行中";
      if (!settings.scheduleEnabled) return "排班已暂停";
      if (used >= limit) return `今日已达上限 ${used}/${limit}`;
      if (item.needsReview) return "待核对上次结果";
      if (Number(item.nextAt) > Date.now()) return `下次 ${timeLeft(item.nextAt)}`;
      return "待执行";
    }

    function statusSentence() {
      const account = currentAccount();
      const head = account ? `当前账号 ${account}。` : `请先登录${core.PLATFORM_NAME}。`;
      const tasks = core.TASKS.map((task) => {
        const used = core.dailyCount(task.id, taskState);
        return `${task.label} ${used}/${core.dailyLimit(task.id)} ${taskPhase(task)}`;
      }).join("；");
      const last = core.TASKS.filter((task) => taskState[task.id]?.lastRunAt)
        .map((task) => `${task.label} ${formatTime(taskState[task.id].lastRunAt)} ${taskState[task.id].lastResult === "success" ? "成功" : (taskState[task.id].lastError || taskState[task.id].lastResult || "未完成")}`)
        .join("；");
      return [head, tasks, last].filter(Boolean).join(" ");
    }

    function reviewTask(task) {
      const login = currentAccount();
      const reviewKey = core.reviewKey(taskState[task.id]);
      showView("chat");
      const confirmation = root.XrcPanelShell?.chatConfirm?.(ui.thread, {
        title: "核对上次结果",
        text: `请先在${core.PLATFORM_NAME}核对「${task.label}」上次的提交记录。确认后保留冷却时间和额度，排班开启时可再次执行。`,
        confirmLabel: "已核对结果",
        cancelLabel: "先不",
        onConfirm: async () => {
          if (!login || currentAccount() !== login) return { message: "登录账号已变化，请重新核对。" };
          const result = await runtimeMessage({ type: messageType("review-task"), task: task.id, login, reviewKey });
          await refreshPanel();
          return { message: result.ok ? "已核对上次结果。" : result.error || "核对失败" };
        }
      });
      if (!confirmation) setStatus("当前无法显示确认卡，请刷新页面后再试。");
    }

    function renderTaskCards() {
      if (!ui.taskCards) return;
      PlatformBoard.taskCards(ui.taskCards, core.TASKS, settings.enabled || {}, (task) => {
        const itemState = taskState[task.id] || {};
        const used = core.dailyCount(task.id, taskState);
        const limit = core.dailyLimit(task.id);
        const nextAt = Number(itemState.nextAt) || 0;
        const active = Boolean((feedRunning && feedRunning === task.id) || (scheduler?.running && scheduler?.activeTask === task.id));
        const atLimit = used >= limit;
        const description = task.id === "like"
          ? `从${core.PLATFORM_NAME}信息流选择一条内容点赞；每约 10 分钟一次，每天最多 10 次。`
          : task.id === "comment"
            ? `从${core.PLATFORM_NAME}信息流选择一条内容，结合标题和正文生成一句自然短评；每约 10 分钟一次，每天最多 10 次。`
            : `从${core.PLATFORM_NAME}信息流选择一位未关注作者并关注；约 30 分钟一次，每天最多 5 人。`;
        return {
          status: `${taskPhase(task)} · 今日 ${used}/${limit}`,
          scheduler,
          running: active,
          nextAt,
          review: Boolean(itemState.needsReview),
          failed: itemState.lastResult === "failed",
          completed: atLimit,
          disabled: active,
          runDisabled: Boolean(itemState.needsReview) || atLimit || nextAt > Date.now(),
          meta: `今日 ${used}/${limit}`,
          note: itemState.lastRunAt
            ? `上次 ${formatTime(itemState.lastRunAt)} · ${itemState.lastResult === "success" ? "成功" : (itemState.lastError || itemState.lastResult || "未完成")}`
            : description,
          runLabel: active ? "执行中…" : task.label,
          async onRun() {
            setStatus(`准备执行：${task.label}`);
            const result = await requestTask(task.id);
            if (!result?.ok) {
              setStatus(result?.error || "任务启动失败");
              appendMessage("assistant", result?.error || "任务启动失败");
            }
            await refreshPanel();
          },
          onReview: itemState.needsReview ? () => reviewTask(task) : undefined,
          reviewDisabled: Boolean(scheduler.running)
        };
      }, {
        scheduleEnabled: settings.scheduleEnabled,
        async onSchedule(enabled) {
          const result = await runtimeMessage({ type: messageType("schedule-set"), enabled, login: currentAccount() });
          if (!result.ok) throw new Error(result.error || "排班设置失败");
          setStatus(`${core.PLATFORM_NAME}自动排班已${enabled ? "开启" : "暂停"}`);
          await refreshPanel();
        }
      });
    }

    function showView(view) {
      activeView = view === "board" ? "board" : view === "mine" ? "mine" : "chat";
      if (!panel) return;
      panel.dataset.view = activeView;
      ui.chatView.hidden = activeView !== "chat";
      ui.boardView.hidden = activeView !== "board";
      ui.mineView.hidden = activeView !== "mine";
      ui.tabs.querySelectorAll(`[data-${core.PREFIX}-view]`).forEach((button) => {
        const on = button.getAttribute(`data-${core.PREFIX}-view`) === activeView;
        button.classList.toggle("is-active", on);
        button.setAttribute("aria-selected", String(on));
      });
      if (activeView === "board") renderTaskCards();
      if (activeView === "mine") {
        ui.profileCard?.refresh?.().catch?.(() => {});
        ui.modelCard?.refresh?.().catch?.(() => {});
      }
    }

    function paintFrame() {
      const light = root.XrcStatusLight;
      if (!light || !panel) return;
      const account = currentAccount();
      const snapshot = feedRunning && !scheduler?.running
        ? { ...scheduler, activeTask: feedRunning, running: true, activeAt: Date.now() }
        : scheduler || {};
      const { model, frame } = light.siteFrame(snapshot, {
        scheduleEnabled: settings.scheduleEnabled || Boolean(feedRunning),
        labels
      });
      light.paintFrame(panel, frame, model.reason);
      panel.dataset.account = account;
    }

    function noteActivity() {
      if (!activity?.note) return;
      const account = currentAccount();
      const active = feedRunning || (scheduler?.running && scheduler?.activeTask) || "";
      const review = core.TASKS.find((task) => settings.enabled?.[task.id] && taskState[task.id]?.needsReview);
      let entry;
      if (active) entry = { key: `run:${active}`, state: "running", task: active, text: `正在执行「${core.taskLabel(active)}」` };
      else if (review) entry = { key: `review:${review.id}`, state: "waiting", task: review.id, text: `「${review.label}」上次结果待核对，请先确认` };
      else if (!account) entry = { key: "login", state: "paused", text: `请先登录${core.PLATFORM_NAME}` };
      else if (scheduler?.waiting) entry = { key: `waiting:${scheduler.waiting}`, state: "waiting", text: scheduler.waiting };
      else if (settings.scheduleEnabled) entry = { key: "scheduled", state: "waiting", text: "已排班，等待下次检查" };
      else entry = { key: "idle:off", state: "unknown", text: "没有开启排班的任务" };
      void activity.note(entry);
    }

    function summaryText() {
      const account = currentAccount();
      if (!account) return `请先登录${core.PLATFORM_NAME}。`;
      const enabled = core.TASKS.filter((task) => settings.enabled?.[task.id]);
      if (!enabled.length) return "我在待命，当前没有开启排班的任务。";
      const tasks = enabled.map((task) => `${task.label} ${core.dailyCount(task.id, taskState)}/${core.dailyLimit(task.id)}`).join("、");
      return `已排班：${tasks}。`;
    }

    async function refreshPanel() {
      if (!panel) return;
      if (document.body && panel.parentNode !== document.body) document.body.append(panel);
      try { await loadState(); } catch {
        ui.board?.error("本机记录读取失败，请刷新页面。");
        return;
      }
      const account = currentAccount();
      const active = Boolean(feedRunning || scheduler?.running);
      ui.stateLabel.textContent = active ? "执行中" : account ? (settings.scheduleEnabled ? "已排班" : "待命") : "请登录";
      panel.dataset.running = active || settings.scheduleEnabled ? "true" : "false";
      const fallback = summaryText();
      root.XrcPanelShell?.liveMessage?.(ui.thread,
        feedRunning ? `我正在执行「${core.taskLabel(feedRunning)}」。` : root.XrcPanelShell?.taskSentence?.(scheduler, labels, settings.scheduleEnabled, fallback) || fallback);
      if (ui.boardHint) ui.boardHint.textContent = `看板：排班与数据。当前账号：${account || "未识别"}。`;
      ui.board?.update?.(mergedHistory(), account, "");
      renderTaskCards();
      if (ui.accountHint) ui.accountHint.textContent = account ? `当前登录：${account}${currentDisplayName() ? " · " + currentDisplayName() : ""}` : `请先登录${core.PLATFORM_NAME}。`;
      if (activeView === "mine") ui.profileCard?.refresh?.().catch?.(() => {});
      ui.footerNote.textContent = scheduler?.waiting || (settings.scheduleEnabled ? `排班开启后，只在已打开的${core.PLATFORM_NAME}页面执行。` : `任务规则见《大互动理论》。`);
      paintFrame();
      noteActivity();
    }

    function render() {
      if (panel) return;
      panel = el("section", "xrc-feed-panel");
      panel.id = panelId;
      panel.dataset.collapsed = "false";
      panel.dataset.expanded = "false";
      panel.dataset.view = activeView;
      panel.dataset.platform = core.PLATFORM;
      panel.style.setProperty("--xrc-feed-accent", config.accent || "#1772f6");

      const header = el("div", "xrc-feed-header");
      const brand = el("div", "xrc-feed-brand");
      brand.append(el("div", "xrc-feed-mark", config.brandMark || core.PLATFORM_NAME.slice(0, 1)));
      const identity = el("div", "xrc-feed-identity");
      identity.append(el("strong", "xrc-feed-title", "大互动智能体"), el("small", "xrc-feed-version", `v${version} · ${core.PLATFORM_NAME}`));
      brand.append(identity);
      const actions = el("div", "xrc-feed-header-actions");
      const stateBadge = el("span", "xrc-feed-state");
      ui.stateLabel = el("span", "", "待命");
      stateBadge.append(el("i", "xrc-feed-state-dot"), ui.stateLabel);
      const shell = root.XrcPanelShell;
      activity = shell?.createActivity ? shell.createActivity(panel, core.PLATFORM, { mount: false, buttonClass: "xrc-feed-icon-button" }) : null;
      const headerButton = (name, label, glyph) => {
        if (shell?.iconButton) return shell.iconButton("xrc-feed-icon-button", name, label);
        const button = el("button", "xrc-feed-icon-button", glyph);
        button.type = "button";
        button.title = label;
        button.setAttribute("aria-label", label);
        return button;
      };
      const gear = headerButton("settings", "我的", "⚙");
      gear.onclick = () => showView(activeView === "mine" ? "chat" : "mine");
      ui.expand = shell?.sizeButton?.(panel, "xrc-feed-icon-button") || headerButton("minimize", "缩小面板", "—");
      const close = headerButton("close", "关闭（点工具栏图标重新打开）", "×");
      close.onclick = () => {
        if (shell?.dismiss) shell.dismiss(panel); else panel.hidden = true;
      };
      actions.append(stateBadge);
      if (activity) actions.append(activity.button);
      actions.append(gear, ui.expand, close);
      header.append(brand, actions);
      panel.append(header);

      ui.chatView = el("div", "xrc-feed-view xrc-feed-chat-view");
      const { thread, chips } = shell.chat(ui.chatView, `例如：现在状态怎么样`, handleSubmit);
      ui.thread = thread;
      ui.chips = chips;

      ui.boardView = el("div", "xrc-feed-view xrc-feed-board-view");
      ui.boardHint = el("p", "xrc-feed-hint", "看板：排班与数据。");
      ui.board = PlatformBoard.create({ platform: core.PLATFORM, metrics });
      ui.taskCards = el("div");
      ui.boardView.append(ui.board.element, ui.boardHint, ui.taskCards);

      ui.mineView = el("div", "xrc-feed-view xrc-feed-mine-view");
      const mineTitle = el("div", "xrc-feed-mine-title");
      mineTitle.append(el("small", "", "MINE"), el("strong", "", "我的"));
      ui.accountHint = el("p", "xrc-feed-hint");
      ui.profileCard = shell?.profileCard?.(core.PLATFORM, {
        getAccount: () => currentAccount(),
        getCopyAccount: config.getCopyAccount,
        getDisplayName: () => currentDisplayName(),
        getAccountLabel: () => {
          const account = currentAccount();
          const name = currentDisplayName();
          return account ? (name ? `${name} · ${account}` : account) : "";
        }
      });
      ui.mineView.append(mineTitle, ui.accountHint);
      if (ui.profileCard) ui.mineView.append(ui.profileCard.element);
      ui.modelCard = shell?.modelCard?.(core.PLATFORM);
      if (ui.modelCard) ui.mineView.append(ui.modelCard.element);

      ui.footer = el("div", "xrc-feed-footer");
      ui.statusLine = el("p", "xrc-feed-status");
      ui.statusLine.hidden = true;
      ui.footerNote = el("small");
      ui.footer.append(ui.statusLine, ui.footerNote);

      ui.tabs = shell.navigation(core.PREFIX, core.PLATFORM_NAME + " ", showView);
      for (const [label, action] of [["今日状态", "status"], ["看板", "board"], ...core.TASKS.map((task) => [task.label, "run:" + task.id]), ["我的", "mine"]]) {
        const chip = el("button", "xrc-feed-chip", label);
        chip.type = "button";
        chip.onclick = () => {
          if (action === "status") appendMessage("assistant", statusSentence());
          else if (action === "board") showView("board");
          else if (action === "mine") showView("mine");
          else if (action.startsWith("run:")) {
            const task = action.slice(4);
            appendMessage("assistant", `准备执行「${core.taskLabel(task)}」。`);
            requestTask(task).then((result) => {
              if (!result?.ok) appendMessage("assistant", result?.error || "任务启动失败");
            }).catch(() => {});
          }
        };
        ui.chips.append(chip);
      }

      panel.append(ui.chatView, ui.boardView, ui.mineView, ui.footer, ui.tabs);
      if (activity) panel.append(activity.element);
      document.body.append(panel);
      shell?.bindFrame?.(panel, core.PLATFORM);
      showView("chat");
    }

    async function handleSubmit(text) {
      const value = String(text || "").trim();
      if (!value) return;
      appendMessage("user", value);
      if (/看板|排班|任务/.test(value)) {
        showView("board");
        appendMessage("assistant", statusSentence());
        return;
      }
      if (/我的|设置|人格|模型/.test(value)) {
        showView("mine");
        appendMessage("assistant", "已打开「我的」，可以查看当前账号、角色人格和模型设置。");
        return;
      }
      if (/点赞/.test(value)) {
        appendMessage("assistant", `准备执行「${labels.like}」。`);
        const result = await requestTask("like");
        if (!result?.ok) appendMessage("assistant", result?.error || "任务启动失败");
        return;
      }
      if (/评论/.test(value)) {
        appendMessage("assistant", `准备执行「${labels.comment}」。`);
        const result = await requestTask("comment");
        if (!result?.ok) appendMessage("assistant", result?.error || "任务启动失败");
        return;
      }
      if (/关注/.test(value)) {
        appendMessage("assistant", `准备执行「${labels.follow}」。`);
        const result = await requestTask("follow");
        if (!result?.ok) appendMessage("assistant", result?.error || "任务启动失败");
        return;
      }
      if (/状态|进度|怎么样/.test(value)) {
        appendMessage("assistant", statusSentence());
        return;
      }
      appendMessage("assistant", `可以问「状态」、打开「看板」，或说「点赞」「评论」「关注」。当前平台：${core.PLATFORM_NAME}。`);
    }

    function finishCycle(details) {
      return runtimeMessage({ type: messageType("task-cycle-complete"), ...details });
    }

    function shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    function eligibleCards(task, account, seen) {
      const cards = (() => {
        try { return config.cards?.() || []; } catch { return []; }
      })();
      const result = [];
      for (const card of cards) {
        try {
          if (!card || config.cardAd?.(card)) continue;
          const author = String(config.cardAuthor?.(card) || "").trim();
          if (author && author.toLowerCase() === account.toLowerCase()) continue;
          const targetId = String(config.cardTargetId?.(card) || "").trim();
          if (!targetId || seen.has(targetId.toLowerCase())) continue;
          if (task === "like") {
            if (config.likeState?.(card) !== "unliked") continue;
            if (!config.likeButton?.(card)) continue;
          } else if (task === "comment") {
            if (!config.commentButton?.(card)) continue;
          } else if (task === "follow") {
            if (!author || seen.has(author.toLowerCase()) || author.toLowerCase() === account.toLowerCase()) continue;
            if (config.followState?.(card) !== "not-following") continue;
            if (!config.followButton?.(card)) continue;
          }
          result.push(card);
        } catch { /* skip malformed card */ }
      }
      return shuffle(result);
    }

    async function runTask(task) {
      const spec = core.feedTask(task);
      if (!spec) return { ok: false, error: "未知任务" };
      if (feedRunning || feedPreparing) return { ok: false, error: "正在执行任务，请稍候" };
      const account = currentAccount();
      feedPreparing = task;
      let claimed = false;
      let attempted = false;
      let completed = false;
      let targetId = "";
      let targetTitle = "";
      const eventId = root.crypto?.randomUUID?.() || `evt-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      try {
        await loadState();
        assertReady(account);
        const claim = await runtimeMessage({ type: messageType("task-activity"), task, account, eventId, running: true });
        if (!claim.ok) throw new Error(claim.error || "无法确认排班状态");
        claimed = true;
        feedRunning = task;
        await refreshPanel();
        setStatus(`正在读取${core.PLATFORM_NAME}内容列表…`);
        const cards = await waitFor(() => {
          const list = config.cards?.() || [];
          return list.length ? list : null;
        }, 8000, 250);
        assertReady(account);
        if (!cards?.length) throw new Error("没有读到可互动的内容");
        const seen = new Set((taskState?.feedSeen?.[account]?.[task] || []).map((value) => String(value).toLowerCase()));
        const pool = eligibleCards(task, account, seen);
        if (!pool.length) throw new Error(task === "follow" ? "没有新的作者可关注" : "没有新的内容可互动");
        const card = pool[0];
        targetTitle = String(config.cardTitle?.(card) || "").trim().slice(0, 80);
        const cardTarget = String(config.cardTargetId?.(card) || "").trim();
        targetId = task === "follow" ? String(config.followTargetId?.(card) || config.cardAuthor?.(card) || cardTarget).trim() : cardTarget;
        if (!targetId) throw new Error("无法识别目标内容");
        let comment = "";
        if (task === "comment") {
          setStatus(`正在为《${targetTitle.slice(0, 20)}》生成评论…`);
          const draft = await runtimeMessage({
            type: messageType("generate-comment"),
            title: targetTitle,
            text: String(config.cardText?.(card) || targetTitle).slice(0, 4000),
            account,
            displayName: currentDisplayName()
          });
          if (!draft?.ok) throw Object.assign(new Error(draft?.error || "评论生成失败"), { code: "model" });
          comment = String(draft.comment || "").trim();
          if (!comment) throw new Error("评论生成结果为空");
        }
        function checkTarget() {
          assertReady(account);
          if (!card.isConnected || config.cardTargetId(card) !== cardTarget ||
              (task === "follow" && config.followTargetId(card) !== targetId)) throw new Error("目标内容已变化");
        }
        checkTarget();
        const reservation = await runtimeMessage({ type: messageType("feed-reserve"), task, account, targetId, eventId });
        if (!reservation.ok) throw new Error(reservation.error || "未能保存提交状态");
        checkTarget();
        if (task === "follow" || task === "like") {
          const follow = task === "follow";
          const state = follow ? config.followState : config.likeState;
          const button = follow ? config.followButton(card) : config.likeButton(card);
          if (!button || state(card) !== (follow ? "not-following" : "unliked")) throw new Error("按钮状态已变化");
          setStatus(follow ? `正在关注 ${targetId}…` : `正在页面上点赞《${targetTitle.slice(0, 20)}》…`);
          attempted = clickNode(button);
          if (!attempted) throw new Error("未找到可用的操作按钮");
          const done = await waitFor(() => state(card) === (follow ? "following" : "liked"), 5000, 250);
          checkTarget();
          if (!done) throw Object.assign(new Error("操作未确认，请核对页面"), { code: "unconfirmed" });
        } else if (task === "comment") {
          setStatus(`正在页面上评论《${targetTitle.slice(0, 20)}》…`);
          if (!clickNode(config.commentButton(card))) throw new Error("评论按钮已不可用");
          const editor = await waitFor(() => config.findEditor?.(card), 6000, 250);
          checkTarget();
          if (!editor || textOf(editor) || editor.value) throw new Error("没有找到空白评论输入框");
          if (!config.fillEditor(editor, comment)) throw new Error("评论未能写入");
          await sleep(200);
          checkTarget();
          const submit = config.submitEditor?.(editor, card);
          if (!editor.isConnected || (editor.value || textOf(editor)).trim() !== comment || !submit ||
              config.commentVerified(card, comment, editor)) throw new Error("未找到可确认提交的评论");
          attempted = clickNode(submit);
          if (!attempted) throw new Error("评论提交按钮不可用");
          const done = await waitFor(() => config.commentVerified(card, comment, editor), 7000, 250);
          checkTarget();
          if (!done) throw Object.assign(new Error("评论未确认，请先核对页面"), { code: "unconfirmed" });
        }
        const saved = await finishCycle({ task, username: account, targetId, result: "success", eventId });
        if (!saved.ok) {
          setStatus("已提交，但本机记录保存失败，请先核对页面后再继续。");
          return { ok: true, recorded: false };
        }
        completed = true;
        setStatus(task === "comment" ? `${core.PLATFORM_NAME}评论已提交` : task === "like" ? `${core.PLATFORM_NAME}点赞已提交` : `${core.PLATFORM_NAME}已关注作者`);
        appendMessage("assistant", task === "comment"
          ? `已评论《${targetTitle.slice(0, 30)}》：${comment}`
          : task === "like" ? `已点赞《${targetTitle.slice(0, 30)}》。` : `已关注 ${targetId}。`);
        return { ok: true };
      } catch (error) {
        const code = error?.code || "api-error";
        const result = code === "already" ? "skipped" : (code === "quota" || code === "limited" ? "limited" : "failed");
        const needsReview = attempted;
        const reason = error?.message || "操作失败";
        if (claimed) {
          const saved = await finishCycle({
            task,
            username: account,
            targetId,
            result,
            error: reason,
            errorCode: code,
            needsReview,
            eventId
          });
          completed = Boolean(saved?.ok);
        }
        const feedback = needsReview
          ? `提交未确认：${reason}。请先核对${core.PLATFORM_NAME}页面，避免重复提交。`
          : result === "skipped" ? `已跳过：${reason}` : `未完成：${reason}`;
        setStatus(feedback);
        appendMessage("assistant", feedback);
        return { ok: false, error: feedback };
      } finally {
        if (claimed && !completed) {
          try { await runtimeMessage({ type: messageType("task-activity"), task, eventId, running: false }); } catch { /* background unavailable */ }
        }
        feedPreparing = "";
        feedRunning = "";
        try { await refreshPanel(); } catch { /* page may be navigating */ }
      }
    }

    root.XrcPanelShell?.onReopen?.(async () => {
      if (!panel) render();
      if (!panel) return { ok: false, error: "panel-not-ready" };
      const shown = root.XrcPanelShell.restore(panel);
      panel.hidden = false;
      await refreshPanel();
      return { ok: true, shown };
    });

    async function start() {
      try { render(); } catch { /* page not ready; retry on storage change */ }
      try { await refreshPanel(); } catch { /* ignore initial read */ }
      if (!panel && document.body) {
        try { render(); } catch { /* ignore */ }
      }
      if (receipt?.heartbeat) {
        const reportLogin = () => {
          const account = currentAccount();
          if (account) receipt.heartbeat(account, currentProfile());
          return Boolean(account);
        };
        reportLogin();
        // SPA 头部与登录数据可能比 DOMContentLoaded 晚一点；前几次稍后重试，之后每两分钟续心跳。
        setTimeout(reportLogin, 3000);
        setTimeout(reportLogin, 10000);
        setInterval(reportLogin, 120000);
      }
      setInterval(() => { refreshPanel().catch(() => {}); }, 2000);
      chrome.storage?.onChanged?.addListener((_changes, area) => {
        if (area !== "local") return;
        refreshPanel().catch(() => {});
      });
    }

    if (chrome?.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message?.type === "xrc-pool-probe" && message.platform === core.PLATFORM) {
          sendResponse({ platform: core.PLATFORM, account: currentAccount(), risk: riskMessage() });
          return undefined;
        }
        if (message?.type === messageType("task-probe")) {
          sendResponse({ running: Boolean(feedRunning || feedPreparing), task: feedRunning || feedPreparing });
          return undefined;
        }
        if (message?.type !== messageType("run-task")) return undefined;
        if (core.feedTask(message.task)) {
          if (!feedRunning) runTask(message.task).catch(() => {});
          sendResponse?.({ ok: true });
        }
        return undefined;
      });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }

  return { mount, helpers };
})(typeof globalThis !== "undefined" ? globalThis : this);
