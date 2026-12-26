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

function serializeToutiaoScheduler(work) { return toutiaoBackground.scheduler.serialize(work); }
function readToutiaoSchedulerStorage() { return toutiaoBackground.read(); }
function openToutiaoTabs() { return toutiaoBackground.openTabs(); }
function ensureToutiaoSchedulerTab(task, options) { return toutiaoBackground.ensureTab(task, options); }
function kickToutiaoScheduler(options) { return toutiaoBackground.kick(options); }
function runToutiaoTaskNow(task, options) { return toutiaoBackground.runTaskNow(task, options); }
function updateToutiaoTaskActivity(message, sender) { return toutiaoBackground.updateActivity(message, sender); }
function reserveToutiaoFeed(message) { return toutiaoBackground.reserveFeed(message); }
function completeToutiaoTaskCycle(message) { return toutiaoBackground.completeCycle(message); }
function saveToutiaoTaskSetting(task, enabled, login) { return toutiaoBackground.saveTaskSetting(task, enabled, login); }
function generateToutiaoComment(message) { return toutiaoBackground.generateComment(message); }

if (typeof module === "object" && module.exports) {
  module.exports = {
    TOUTIAO_TAB_URLS,
    isToutiaoTab,
    openToutiaoTabs,
    ensureToutiaoSchedulerTab,
    kickToutiaoScheduler,
    reserveToutiaoFeed,
    generateToutiaoComment,
    runToutiaoTaskNow,
    updateToutiaoTaskActivity,
    completeToutiaoTaskCycle,
    saveToutiaoTaskSetting,
    readToutiaoSchedulerStorage
  };
}
