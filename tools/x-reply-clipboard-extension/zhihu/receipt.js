(function (root) {
  "use strict";
  const createReceipt = root.createPlatformReceipt || require("../platformReceipt.js");
  const api = createReceipt("zhihu", "zhia", ["zhihu-like", "zhihu-comment", "zhihu-follow"]);
  root.ZhihuCommunityReceipt = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
