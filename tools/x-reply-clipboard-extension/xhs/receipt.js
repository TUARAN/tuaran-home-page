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

  function countFromText(value) {
    const text = String(value || "").replace(/,/g, "");
    const match = text.match(/^([\d.]+)(万|w)?$/i);
    if (!match) return null;
    const number = Number(match[1]) * (match[2] ? 10000 : 1);
    return Number.isFinite(number) ? Math.floor(number) : null;
  }

  async function readProfile(account) {
    if (!account) return null;
    try {
      const response = await fetch(`https://www.xiaohongshu.com/user/profile/${encodeURIComponent(account)}`, { credentials: "include", cache: "no-store" });
      if (!response.ok) return null;
      const html = await response.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const displayName = (doc.title || "").replace(/\s*-\s*小红书\s*$/, "").trim().slice(0, 60);
      const description = doc.querySelector('meta[name="description"]')?.getAttribute("content") || "";
      const followers = countFromText(description.match(/有([\d.,]+(?:万|w)?)位粉丝/i)?.[1]);
      const following = countFromText(description.match(/已关注([\d.,]+(?:万|w)?)人/i)?.[1]);
      const avatarRaw = html.match(/"avatar":"([^"]+)"/)?.[1] || "";
      const avatarDecoded = avatarRaw.replace(/\\u002F/gi, "/").replace(/\\\//g, "/");
      const avatarUrl = /^https?:\/\//i.test(avatarDecoded) ? avatarDecoded : (doc.querySelector('meta[property="og:image"]')?.getAttribute("content") || "");
      const bio = (doc.querySelector('meta[property="og:description"]')?.getAttribute("content") || "").trim().slice(0, 160);
      if (!displayName && followers === null && following === null) return null;
      return { displayName, profileUrl: `https://www.xiaohongshu.com/user/profile/${account}`, avatarUrl, bio, followers, following };
    } catch { return null; }
  }

  function startPageHeartbeat() {
    if (startPageHeartbeat.bound) return;
    startPageHeartbeat.bound = true;
    const reportLogin = () => {
      const account = root.XhsInteractionNote?.currentUserId?.(root.document);
      if (!account) {
        receipt.heartbeat("", null, "login");
        return false;
      }
      void readProfile(account).then((profile) => { if (profile) receipt.heartbeat(account, profile); });
      receipt.heartbeat(account);
      return true;
    };
    // 侧栏经常晚于 document_idle 挂载。每次都重新读自己的入口。
    if (!reportLogin()) root.setTimeout(reportLogin, 5000);
    root.setInterval(reportLogin, 120000);
  }

  const api = { ...receipt, recordLocal, startPageHeartbeat };
  root.XhsCommunityReceipt = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
