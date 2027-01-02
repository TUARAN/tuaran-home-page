"use strict";
/* feedPlatform.js、toutiao/core.js 与 toutiao/receipt.js 由父 service worker importScripts 加载 */

const TOUTIAO_TAB_URLS = [
  "https://www.toutiao.com/*",
  "https://toutiao.com/*"
];

function isToutiaoTab(tab) {
  try {
    const host = new URL(tab?.url || "").hostname;
    return host === "toutiao.com" || host.endsWith(".toutiao.com");
  } catch { return false; }
}

const toutiaoFeed = globalThis.XrcFeedPlatform || require("../feedPlatform.js");
const toutiaoCore = globalThis.ToutiaoInteractionCore || require("./core.js");

const toutiaoBackground = toutiaoFeed.installBackground(toutiaoCore, {
  prefix: "tia",
  tabUrls: TOUTIAO_TAB_URLS,
  isTab: isToutiaoTab,
  receiptGlobal: "ToutiaoCommunityReceipt"
});

if (typeof module === "object" && module.exports) {
  module.exports = toutiaoBackground;
}
