(function (root) {
  "use strict";

  const createReceipt = root.createPlatformReceipt || require("../platformReceipt.js");
  const api = createReceipt("csdn", "csdnia", ["fan-broadcast", "article-like", "article-comment", "follow-blogger"]);
  root.CsdnCommunityReceipt = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
