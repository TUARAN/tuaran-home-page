// 多平台面板共用外壳：头部图标、关闭与工具栏重新打开。
// 看板与任务卡由 PlatformBoard 提供。
(function initPanelShell(root) {
  "use strict";

  const REOPEN_TYPE = "xrc-panel-reopen";
  const SVG_ATTRS = 'viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  const ICONS = {
    settings: `<svg ${SVG_ATTRS}><path d="M6.5 1.7h3l.4 1.6c.3.1.7.3 1 .5l1.5-.6 1.5 1.5-.6 1.5c.2.3.4.7.5 1l1.6.4v3l-1.6.4c-.1.3-.3.7-.5 1l.6 1.5-1.5 1.5-1.5-.6c-.3.2-.7.4-1 .5l-.4 1.6h-3l-.4-1.6a4 4 0 0 1-1-.5l-1.5.6-1.5-1.5.6-1.5a4 4 0 0 1-.5-1l-1.6-.4v-3l1.6-.4c.1-.3.3-.7.5-1l-.6-1.5 1.5-1.5 1.5.6c.3-.2.7-.4 1-.5z"/><circle cx="8" cy="8" r="1.7"/></svg>`,
    restore: `<svg ${SVG_ATTRS}><path d="M9.5 2v4.5H14M2 9.5h4.5V14M14 2 9.5 6.5M2 14l4.5-4.5"/></svg>`,
    expand: `<svg ${SVG_ATTRS}><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/></svg>`,
    close: `<svg ${SVG_ATTRS}><path d="m4 4 8 8M12 4l-8 8"/></svg>`
  };

  function iconButton(className, name, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `${className} iaf-icon-button`;
    button.dataset.iafIcon = name;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = ICONS[name] || "";
    return button;
  }

  function paintSize(panel, button, expanded) {
    panel.dataset.collapsed = "false";
    panel.dataset.expanded = String(Boolean(expanded));
    const icon = expanded ? "restore" : "expand";
    if (button.dataset.iafIcon !== icon) {
      button.innerHTML = ICONS[icon];
      button.dataset.iafIcon = icon;
    }
    button.title = expanded ? "恢复面板大小" : "放大面板";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", panel.dataset.expanded);
  }

  function sizeButton(panel, className, save) {
    const button = iconButton(className, "expand", "放大面板");
    paintSize(panel, button, false);
    button.onclick = async () => {
      if (button.disabled) return;
      const expanded = panel.dataset.expanded !== "true";
      button.disabled = true;
      paintSize(panel, button, expanded);
      try { await save?.(expanded); }
      catch {
        paintSize(panel, button, !expanded);
        button.title = "未能保存大小，请刷新页面";
      } finally { button.disabled = false; }
    };
    return button;
  }

  // 状态只占一个气泡，不写入历史对话或模型上下文。
  function liveMessage(thread, text, create) {
    if (!thread || !text) return;
    let row = thread.querySelector("[data-ia-live]");
    const previous = row?.querySelector?.("[data-ia-live-text]") || row;
    if (previous?.textContent === text) return;
    const follow = thread.scrollHeight - thread.clientHeight - thread.scrollTop < 32;
    if (!row) {
      row = create ? create() : document.createElement("div");
      row.setAttribute("data-ia-live", "");
    }
    (row.querySelector?.("[data-ia-live-text]") || row).textContent = text;
    if (thread.lastElementChild !== row) thread.append(row);
    if (follow) thread.scrollTop = thread.scrollHeight;
  }

  function taskSentence(scheduler, labels, enabled, fallback = "") {
    const label = labels[scheduler?.activeTask];
    if (scheduler?.running && label) return `我正在执行「${label}」。`;
    if (enabled && scheduler?.waiting) return `我在等待。 ${scheduler.waiting}`;
    if (enabled && label && scheduler.dispatchedAt) return `我正在打开「${label}」的执行页。`;
    if (fallback) return fallback;
    return enabled ? "我在等下一项排班任务，目前没有任务在执行。" : "我在待命。当前没有开启排班的任务。";
  }

  function isDismissed(panel) {
    return panel?.dataset?.dismissed === "true";
  }

  function dismiss(panel) {
    if (panel) panel.dataset.dismissed = "true";
  }

  function restore(panel) {
    if (!panel) return false;
    const wasHidden = isDismissed(panel);
    delete panel.dataset.dismissed;
    return wasHidden;
  }

  // reopen 返回当前面板元素（可在里面重新创建）；没有面板时视为未就绪。
  function onReopen(reopen) {
    const runtime = root.chrome?.runtime;
    if (!runtime?.onMessage?.addListener) return false;
    runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type !== REOPEN_TYPE) return undefined;
      Promise.resolve()
        .then(() => reopen())
        .then((result) => sendResponse(result && typeof result === "object" && "ok" in result ? result : { ok: Boolean(result), shown: Boolean(result) }))
        .catch((error) => sendResponse({ ok: false, error: String(error?.message || error || "panel-not-ready") }));
      return true;
    });
    return true;
  }

  // 本机配置可独立读取，后台重启时无需等待消息回调。
  function modelCard(platform, options = {}) {
    const access = root.XrcModelAccess;
    const make = (tag, name, text = "") => {
      const node = root.document.createElement(tag);
      node.className = name;
      node.textContent = text;
      return node;
    };
    const card = make("section", "iaf-model-card");
    const label = make("strong", "iaf-model-label", "平台共用 Key");
    const row = make("div", "iaf-model-row");
    const field = make("input", "iaf-model-key");
    field.type = "text";
    field.readOnly = true;
    field.autocomplete = "off";
    field.spellcheck = false;
    field.placeholder = "读取中…";
    field.setAttribute("data-1p-ignore", "true");
    field.setAttribute("data-lpignore", "true");
    const action = make("button", "iaf-model-save", "修改");
    action.type = "button";
    action.disabled = true;
    const message = make("small", "iaf-model-message");
    message.setAttribute("role", "status");
    row.append(field, action);
    card.append(label, row, message);

    let current = null;
    let editing = false;
    let saving = false;
    let revision = 0;
    async function readStatus() {
      const local = await access.status(platform);
      if (local.hasSecret || (platform !== "x" && local.mode === "custom")) return local;
      // 首次安装时唤醒后台加载内置邀请码。界面不等待消息回调，
      // 写入完成后由 storage.onChanged 刷新，避免空回复卡住设置页。
      try {
        root.chrome?.runtime?.sendMessage?.({ type: access.STATUS_MESSAGE, platform })?.catch?.(() => {});
      } catch {}
      return local;
    }
    async function refresh() {
      if (editing || saving) return current;
      const id = ++revision;
      let timer;
      try {
        const state = await Promise.race([
          readStatus(),
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), 3000); })
        ]);
        if (id !== revision) return current;
        current = state;
        const name = platform === "x" ? "邀请码" : state.mode === "custom" ? "自定义模型 Key" : "内置模型 Key";
        label.textContent = name + (state.keyScope === "platform" ? "（本平台）" : "（平台共用）");
        field.setAttribute("aria-label", label.textContent);
        field.value = platform === "x" ? state.maskedSecret : state.maskedKey;
        field.placeholder = state.ready && state.mode === "custom" && platform !== "x" ? "无需 Key" : "未设置";
        message.textContent = platform === "x" || state.ready ? "" : state.reason;
        action.textContent = "修改";
      } catch {
        if (id !== revision) return current;
        current = null;
        field.value = "";
        field.placeholder = "读取失败";
        message.textContent = "请重试，或重新加载扩展后刷新页面。";
        action.textContent = "重试";
      } finally {
        clearTimeout(timer);
        if (id === revision) action.disabled = false;
      }
      options.onStatus?.(current);
      return current;
    }
    function lock() {
      editing = false;
      field.value = "";
      field.readOnly = true;
      field.type = "text";
      action.disabled = true;
      return refresh();
    }
    action.onclick = async () => {
      if (saving) return;
      if (!current) return refresh();
      if (!editing) {
        ++revision;
        editing = true;
        field.value = "";
        field.type = "password";
        field.readOnly = false;
        field.placeholder = "输入新 Key，留空保留原值";
        message.textContent = "";
        action.textContent = "保存";
        field.focus();
        return;
      }
      const value = field.value.trim();
      if (!value) return lock();
      saving = true;
      action.disabled = true;
      field.readOnly = true;
      try {
        await access.saveModelKey(platform, value, current);
      } catch (error) {
        field.readOnly = false;
        action.disabled = false;
        message.textContent = error.message || "保存失败，请重试";
        return;
      } finally {
        saving = false;
      }
      await lock();
    };
    field.onkeydown = (event) => {
      if (!editing || saving || event.isComposing) return;
      if (event.key === "Escape") { event.preventDefault(); void lock(); }
      if (event.key === "Enter") { event.preventDefault(); action.click(); }
    };
    const changes = root.chrome?.storage?.onChanged;
    const update = (patch, area) => {
      if (!card.isConnected) { changes.removeListener?.(update); return; }
      if (area !== "local") return;
      const shared = patch[access.SHARED_KEY];
      if (shared?.oldValue?.secret !== shared?.newValue?.secret || patch[access.AI_SETTINGS_KEY] || patch[access.OVERRIDES_KEY]) void refresh();
    };
    changes?.addListener?.(update);
    void refresh();
    return { element: card, refresh };
  }

  const TABS = [["对话", "chat", "thread"], ["看板", "board", "board"], ["我的", "mine", "persona"]];
  function navigation(prefix, label, onChange) {
    const tabs = document.createElement("nav");
    tabs.className = prefix + "-bottom-nav";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", label + "工作区视图");
    for (const [text, view] of TABS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = prefix + "-view-tab";
      button.textContent = text;
      button.dataset[prefix + "View"] = view;
      button.setAttribute("role", "tab");
      button.onclick = () => onChange(view);
      tabs.append(button);
    }
    return tabs;
  }

  function chat(view, placeholder, onSubmit, hint) {
    view.classList.add("ia-chat");
    const thread = document.createElement("div");
    thread.className = "ia-chat-log";
    thread.setAttribute("role", "log");
    thread.setAttribute("aria-label", "对话记录");
    const chips = document.createElement("div");
    chips.className = "ia-chat-actions";
    const composer = document.createElement("div");
    composer.className = "ia-chat-compose";
    const input = document.createElement("textarea");
    input.rows = 2;
    input.placeholder = placeholder;
    input.setAttribute("aria-label", "输入消息");
    const send = document.createElement("button");
    send.type = "button";
    send.textContent = "发送";
    const submit = () => {
      const value = input.value;
      if (!value.trim()) return;
      input.value = "";
      return onSubmit(value);
    };
    send.onclick = submit;
    input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      submit();
    });
    composer.append(input, send);
    if (hint) view.append(hint);
    view.append(thread, chips, composer);
    return { thread, chips, input, send };
  }

  const api = { TABS, paintSize, sizeButton, liveMessage, taskSentence, chat, navigation, REOPEN_TYPE, ICONS, iconButton, isDismissed, dismiss, restore, onReopen, modelCard };
  root.XrcPanelShell = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
