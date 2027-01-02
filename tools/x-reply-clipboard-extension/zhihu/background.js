"use strict";
/* feedPlatform.js、zhihu/core.js 与 zhihu/receipt.js 由父 service worker importScripts 加载 */

const ZHIHU_TAB_URLS = [
  "https://www.zhihu.com/*",
  "https://zhihu.com/*",
  "https://zhuanlan.zhihu.com/*"
];

function isZhihuTab(tab) {
  try {
    const host = new URL(tab?.url || "").hostname;
    return host === "zhihu.com" || host.endsWith(".zhihu.com");
  } catch { return false; }
}

const zhihuFeed = globalThis.XrcFeedPlatform || require("../feedPlatform.js");
const zhihuCore = globalThis.ZhihuInteractionCore || require("./core.js");

const zhihuBackground = zhihuFeed.installBackground(zhihuCore, {
  prefix: "zhia",
  tabUrls: ZHIHU_TAB_URLS,
  isTab: isZhihuTab,
  receiptGlobal: "ZhihuCommunityReceipt"
});

if (typeof module === "object" && module.exports) {
  module.exports = zhihuBackground;
}
