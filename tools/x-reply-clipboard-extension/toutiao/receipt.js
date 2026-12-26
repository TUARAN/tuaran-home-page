(function (root) {
  "use strict";
  const createReceipt = root.createPlatformReceipt || require("../platformReceipt.js");
  const api = createReceipt("toutiao", "tia", ["toutiao-like", "toutiao-comment", "toutiao-follow"]);
  root.ToutiaoCommunityReceipt = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
