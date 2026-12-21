// 多平台面板共用外壳：头部图标、关闭与工具栏重新打开。
// 任务卡和平台专属内容各自实现；这里只放四个平台都要一致的部分。
(function initPanelShell(root) {
  "use strict";

  const REOPEN_TYPE = "xrc-panel-reopen";
  const SVG_ATTRS = 'viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  const ICONS = {
    settings: `<svg ${SVG_ATTRS}><path d="M6.5 1.7h3l.4 1.6c.3.1.7.3 1 .5l1.5-.6 1.5 1.5-.6 1.5c.2.3.4.7.5 1l1.6.4v3l-1.6.4c-.1.3-.3.7-.5 1l.6 1.5-1.5 1.5-1.5-.6c-.3.2-.7.4-1 .5l-.4 1.6h-3l-.4-1.6a4 4 0 0 1-1-.5l-1.5.6-1.5-1.5.6-1.5a4 4 0 0 1-.5-1l-1.6-.4v-3l1.6-.4c.1-.3.3-.7.5-1l-.6-1.5 1.5-1.5 1.5.6c.3-.2.7-.4 1-.5z"/><circle cx="8" cy="8" r="1.7"/></svg>`,
    collapse: `<svg ${SVG_ATTRS}><path d="M3.5 8h9"/></svg>`,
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

  const api = { REOPEN_TYPE, ICONS, iconButton, isDismissed, dismiss, restore, onReopen };
  root.XrcPanelShell = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
