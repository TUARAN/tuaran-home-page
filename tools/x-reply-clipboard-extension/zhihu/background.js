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

function serializeZhihuScheduler(work) { return zhihuBackground.scheduler.serialize(work); }
function readZhihuSchedulerStorage() { return zhihuBackground.read(); }
function openZhihuTabs() { return zhihuBackground.openTabs(); }
function ensureZhihuSchedulerTab(task, options) { return zhihuBackground.ensureTab(task, options); }
function kickZhihuScheduler(options) { return zhihuBackground.kick(options); }
function runZhihuTaskNow(task, options) { return zhihuBackground.runTaskNow(task, options); }
function updateZhihuTaskActivity(message, sender) { return zhihuBackground.updateActivity(message, sender); }
function reserveZhihuFeed(message) { return zhihuBackground.reserveFeed(message); }
function completeZhihuTaskCycle(message) { return zhihuBackground.completeCycle(message); }
function saveZhihuTaskSetting(task, enabled, login) { return zhihuBackground.saveTaskSetting(task, enabled, login); }
function generateZhihuComment(message) { return zhihuBackground.generateComment(message); }

if (typeof module === "object" && module.exports) {
  module.exports = {
    ZHIHU_TAB_URLS,
    isZhihuTab,
    openZhihuTabs,
    ensureZhihuSchedulerTab,
    kickZhihuScheduler,
    reserveZhihuFeed,
    generateZhihuComment,
    runZhihuTaskNow,
    updateZhihuTaskActivity,
    completeZhihuTaskCycle,
    saveZhihuTaskSetting,
    readZhihuSchedulerStorage
  };
}
