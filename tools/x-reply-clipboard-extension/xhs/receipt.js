(function (root) {
  "use strict";

  const createReceipt = root.createPlatformReceipt || require("../platformReceipt.js");
  const receipt = createReceipt("xhs", "xhsia", ["recommend-comment", "note-post"], {
    beforeReport(payload) {
      payload.accountHandle = createReceipt.cleanHandle(root.XhsInteractionNote?.currentUserId(root.document));
      const metric = payload.result === "success"
        ? (payload.task === "note-post" ? "post" : "comment") : payload.result;
      recordLocal(metric, payload.id, payload.occurredAt);
    }
  });

  // Separate local counts from the upload queue, which is cleared after delivery.
  function recordLocal(metric, id = createReceipt.createId(), at = Date.now()) {
    try {
      const account = root.XhsInteractionNote?.currentUserId(root.document) || "";
      root.chrome.runtime.sendMessage({ type: "xhsia-board-record", metric, account, id, at }, () => {
        void root.chrome.runtime.lastError;
      });
    } catch (error) {}
  }

  function startPageHeartbeat() {
    if (startPageHeartbeat.bound) return;
    startPageHeartbeat.bound = true;
    const reportLogin = () => {
      const account = root.XhsInteractionNote?.currentUserId?.(root.document);
      if (account) receipt.heartbeat(account);
      return Boolean(account);
    };
    // 侧栏经常晚于 document_idle 挂载。每次都重新读自己的入口。
    if (!reportLogin()) root.setTimeout(reportLogin, 5000);
    root.setInterval(reportLogin, 120000);
  }

  const api = { ...receipt, recordLocal, startPageHeartbeat };
  root.XhsCommunityReceipt = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
