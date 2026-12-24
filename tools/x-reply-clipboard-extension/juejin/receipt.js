(function (root) {
  "use strict";

  const createReceipt = root.createPlatformReceipt || require("../platformReceipt.js");
  const api = createReceipt("juejin", "jjia", ["daily-checkin", "checkin-makeup", "pin-post", "article-post", "feed-article-like", "feed-article-comment", "feed-pin-like", "feed-pin-comment", "user-follow"]);
  root.JuejinCommunityReceipt = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
