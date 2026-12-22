(function () {
  "use strict";

  function openSection(panel, topic) {
    const anchor = topic === "quality" ? "xhs-private" : "xhs-tasks";
    PlatformBoard.ruleLink(anchor, "小红书").click();
  }

  function mount(panel) {
    if (!panel || panel.querySelector("[data-xhsia-docs-open]")) return;
    const actions = panel.querySelector(".xhsia-actions");
    if (!actions) return;
    const open = document.createElement("button");
    open.type = "button";
    open.className = "xhsia-icon";
    open.setAttribute("aria-label", "查看小红书任务规则");
    open.title = "查看小红书任务规则";
    open.dataset.xhsiaDocsOpen = "";
    open.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2.5h4.5c.8 0 1.3.3 1.5.8.2-.5.7-.8 1.5-.8H14v10.7H9.5c-.8 0-1.3.3-1.5.8-.2-.5-.7-.8-1.5-.8H2zM8 3.3V14"/></svg>';
    actions.insertBefore(open, actions.querySelector("[data-xhsia-settings]"));

    open.addEventListener("click", () => openSection(panel));
  }

  globalThis.XhsInteractionDocs = { mount, openSection };
})();
