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
      try { return root.chrome?.runtime?.getManifest?.().version || config.versionFallback || "6.3.0"; } catch { return config.versionFallback || "6.3.0"; }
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
      try { return core.normalizeUsername(config.accountHandle?.() || ""); } catch { return ""; }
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
      } catch { return true; }
    }

    async function loadState() {
      const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY]);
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
      if (!settings.enabled?.[task.id]) return "未加入排班";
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
          runDisabled: Boolean(itemState.needsReview) || atLimit,
          meta: `今日 ${used}/${limit}`,
          note: itemState.lastRunAt
            ? `上次 ${formatTime(itemState.lastRunAt)} · ${itemState.lastResult === "success" ? "成功" : (itemState.lastError || itemState.lastResult || "未完成")}`
            : description,
          runLabel: active ? "执行中…" : task.label,
          async onRun() {
            setStatus(`准备执行：${task.label}`);
            const result = await runtimeMessage({ type: messageType("task-run-now"), task: task.id });
            if (!result?.ok) {
              setStatus(result?.error || "任务启动失败");
              appendMessage("assistant", result?.error || "任务启动失败");
            }
            await refreshPanel();
          },
          async onToggle(enabled) {
            const login = currentAccount();
            const result = await runtimeMessage({ type: messageType("task-set"), task: task.id, enabled, login });
            appendMessage("assistant", result.ok ? `${task.label}${enabled ? "已加入排班" : "已移出排班"}。` : (result.error || "任务设置失败"));
            await refreshPanel();
          }
        };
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
        scheduleEnabled: core.TASKS.some((task) => settings.enabled?.[task.id]) || Boolean(feedRunning),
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
      else if (core.TASKS.some((task) => settings.enabled?.[task.id])) entry = { key: "scheduled", state: "waiting", text: "已排班，等待下次检查" };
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
      ui.stateLabel.textContent = active ? "执行中" : account ? (core.TASKS.some((task) => settings.enabled?.[task.id]) ? "已排班" : "待命") : "请登录";
      panel.dataset.running = active || core.TASKS.some((task) => settings.enabled?.[task.id]) ? "true" : "false";
      const fallback = summaryText();
      root.XrcPanelShell?.liveMessage?.(ui.thread,
        feedRunning ? `我正在执行「${core.taskLabel(feedRunning)}」。` : root.XrcPanelShell?.taskSentence?.(scheduler, labels, core.TASKS.some((task) => settings.enabled?.[task.id]), fallback) || fallback);
      if (ui.boardHint) ui.boardHint.textContent = `看板：排班与数据。当前账号：${account || "未识别"}。`;
      ui.board?.update?.(mergedHistory(), account, "");
      renderTaskCards();
      if (ui.accountHint) ui.accountHint.textContent = account ? `当前登录：${account}${currentDisplayName() ? " · " + currentDisplayName() : ""}` : `请先登录${core.PLATFORM_NAME}。`;
      if (activeView === "mine") ui.profileCard?.refresh?.().catch?.(() => {});
      ui.footerNote.textContent = scheduler?.waiting || (core.TASKS.some((task) => settings.enabled?.[task.id]) ? `排班开启后，只在已打开的${core.PLATFORM_NAME}页面执行。` : `任务规则见《大互动理论》。`);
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
      ui.board = PlatformBoard.create({ metrics });
      ui.taskCards = el("div");
      ui.boardView.append(ui.board.element, ui.boardHint, el("strong", "ia-task-group", "任务与上限"), ui.taskCards);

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
            runtimeMessage({ type: messageType("task-run-now"), task }).then((result) => {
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
        const result = await runtimeMessage({ type: messageType("task-run-now"), task: "like" });
        if (!result?.ok) appendMessage("assistant", result?.error || "任务启动失败");
        return;
      }
      if (/评论/.test(value)) {
        appendMessage("assistant", `准备执行「${labels.comment}」。`);
        const result = await runtimeMessage({ type: messageType("task-run-now"), task: "comment" });
        if (!result?.ok) appendMessage("assistant", result?.error || "任务启动失败");
        return;
      }
      if (/关注/.test(value)) {
        appendMessage("assistant", `准备执行「${labels.follow}」。`);
        const result = await runtimeMessage({ type: messageType("task-run-now"), task: "follow" });
        if (!result?.ok) appendMessage("assistant", result?.error || "任务启动失败");
        return;
      }
      if (/状态|进度|怎么样/.test(value)) {
        appendMessage("assistant", statusSentence());
        return;
      }
      appendMessage("assistant", `可以问「状态」、打开「看板」，或说「点赞」「评论」「关注」。当前平台：${core.PLATFORM_NAME}。`);
    }

    async function finishCycle(details) {
      const saved = await runtimeMessage({
        type: messageType("task-cycle-complete"),
        occurredAt: Date.now(),
        ...details
      });
      receipt?.report?.({
        task: core.taskName(details.task),
        result: details.result,
        targetId: details.targetId || "",
        accountHandle: details.username || "",
        errorCode: details.errorCode || ""
      });
      return saved;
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
            if (!author || author.toLowerCase() === account.toLowerCase()) continue;
            if (config.followState?.(card) !== "not-following") continue;
            if (!config.followButton?.(card)) continue;
          }
          result.push(card);
        } catch { /* skip malformed card */ }
      }
      return shuffle(result);
    }

    async function runTask(task, { manual = false } = {}) {
      const spec = core.feedTask(task);
      if (!spec) return { ok: false, error: "未知任务" };
      if (feedRunning || feedPreparing) return { ok: false, error: "正在执行任务，请稍候" };
      let account = currentAccount();
      if (!account) {
        setStatus(`请先登录${core.PLATFORM_NAME}。`);
        appendMessage("assistant", `请先登录${core.PLATFORM_NAME}。`);
        return { ok: false, error: `请先登录${core.PLATFORM_NAME}` };
      }
      if (!isFeedPage()) {
        location.assign(core.FEED_URL);
        return { ok: true, navigating: true };
      }
      feedPreparing = task;
      let claimed = false;
      let reserved = false;
      let completed = false;
      let targetId = "";
      let targetTitle = "";
      const eventId = root.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
      try {
        await loadState();
        account = currentAccount();
        if (!account) throw Object.assign(new Error(`请先登录${core.PLATFORM_NAME}`), { code: "auth" });
        const claim = await runtimeMessage({ type: messageType("task-activity"), task, running: true });
        if (!claim.ok) throw new Error(claim.error || "无法确认排班状态");
        claimed = true;
        feedRunning = task;
        await refreshPanel();
        setStatus(`正在读取${core.PLATFORM_NAME}内容列表…`);
        const cards = await waitFor(() => {
          const list = config.cards?.() || [];
          return list.length ? list : null;
        }, 8000, 250);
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
        const reservation = await runtimeMessage({ type: messageType("feed-reserve"), task, account, targetId });
        if (!reservation.ok) throw new Error(reservation.error || "未能保存提交状态");
        reserved = true;
        if (task === "follow") {
          setStatus(`正在关注 ${targetId}…`);
          clickNode(config.followButton(card));
          const done = await waitFor(() => config.followState(card) === "following", 5000, 250);
          if (!done) throw Object.assign(new Error("关注未生效，请核对页面"), { code: "unconfirmed", attempted: true });
        } else if (task === "like") {
          setStatus(`正在页面上点赞《${targetTitle.slice(0, 20)}》…`);
          clickNode(config.likeButton(card));
          const done = await waitFor(() => config.likeState(card) === "liked", 5000, 250);
          if (!done) throw Object.assign(new Error("点赞未生效，请核对页面"), { code: "unconfirmed", attempted: true });
        } else if (task === "comment") {
          setStatus(`正在页面上评论《${targetTitle.slice(0, 20)}》…`);
          clickNode(config.commentButton(card));
          const editor = await waitFor(() => config.findEditor?.(card), 6000, 250);
          if (!editor) throw Object.assign(new Error("没有找到评论输入框"), { code: "page-error", rejected: true });
          if (typeof config.fillEditor === "function") config.fillEditor(editor, comment);
          else fillEditable(editor, comment);
          await sleep(200);
          const submit = config.submitEditor?.(editor, card);
          if (!submit) throw Object.assign(new Error("没有找到评论提交按钮"), { code: "page-error", rejected: true });
          clickNode(submit);
          const done = await waitFor(() => config.commentVerified?.(card, comment, editor), 7000, 250);
          if (!done) throw Object.assign(new Error("评论未确认，请先核对页面"), { code: "unconfirmed", attempted: true });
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
        const needsReview = reserved && !error?.rejected && code !== "already";
        const reason = error?.message || "操作失败";
        let saved = { ok: false };
        try {
          saved = await finishCycle({
            task,
            username: account,
            targetId,
            result,
            error: reason,
            errorCode: code,
            needsReview,
            nextAt: needsReview ? 0 : core.retryAt(Date.now(), code === "unconfirmed" ? "network" : code),
            eventId
          });
          completed = Boolean(saved?.ok);
        } catch { /* keep page-local failure when background is unavailable */ }
        const feedback = needsReview
          ? `提交未确认：${reason}。请先核对${core.PLATFORM_NAME}页面，避免重复提交。`
          : result === "skipped" ? `已跳过：${reason}` : `未完成：${reason}`;
        setStatus(feedback);
        appendMessage("assistant", feedback);
        return { ok: false, error: feedback };
      } finally {
        if (claimed && !completed) {
          try { await runtimeMessage({ type: messageType("task-activity"), task, running: false }); } catch { /* background unavailable */ }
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
      runtimeMessage({ type: messageType("scheduler-kick") }).catch(() => {});
      runtimeMessage({ type: messageType("task-resume") }).then((result) => {
        if (!result?.ok || !result.task) return;
        if (core.feedTask(result.task) && !feedRunning) runTask(result.task, { manual: false }).catch(() => {});
      }).catch(() => {});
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
        if (message?.type !== messageType("run-task")) return undefined;
        if (core.feedTask(message.task)) {
          if (!feedRunning) runTask(message.task, { manual: false }).catch(() => {});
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
