"use strict";
/* core.js 与 receipt.js 由父 service worker importScripts 加载 */

let csdnSchedulerQueue = Promise.resolve();

function serializeCsdnScheduler(work) {
  const result = csdnSchedulerQueue.then(work);
  csdnSchedulerQueue = result.catch(() => {});
  return result;
}

function csdnTaskCore() {
  const core = globalThis.CsdnInteractionCore;
  if (!core) throw new Error("CSDN 任务清单没有加载");
  return core;
}

async function readCsdnSchedulerStorage() {
  const core = csdnTaskCore();
  const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY, core.SCHEDULER_KEY]);
  return {
    settings: core.normalizeSettings(stored[core.SETTINGS_KEY], stored[core.STATE_KEY]),
    state: core.normalizeState(stored[core.STATE_KEY]),
    scheduler: stored[core.SCHEDULER_KEY] && typeof stored[core.SCHEDULER_KEY] === "object" ? stored[core.SCHEDULER_KEY] : {}
  };
}

async function writeCsdnScheduler(patch) {
  const core = csdnTaskCore();
  const stored = await chrome.storage.local.get(core.SCHEDULER_KEY);
  const previous = stored[core.SCHEDULER_KEY] && typeof stored[core.SCHEDULER_KEY] === "object" ? stored[core.SCHEDULER_KEY] : {};
  const next = { ...previous, ...patch };
  await chrome.storage.local.set({ [core.SCHEDULER_KEY]: next });
  return next;
}

async function existingCsdnSchedulerTab(scheduler) {
  if (!Number.isInteger(scheduler?.tabId)) return null;
  try {
    const tab = await chrome.tabs.get(scheduler.tabId);
    return isCsdnTab(tab) ? tab : null;
  } catch { return null; }
}

function isCsdnTab(tab) {
  try {
    const host = new URL(tab?.url || "").hostname;
    return host === "blog.csdn.net"
      || host.endsWith(".blog.csdn.net")
      || host === "www.csdn.net"
      || host === "mp.csdn.net"
      || host === "mp-others.csdn.net"
      || host === "msg.csdn.net"
      || host === "i.csdn.net"
      || host === "im.csdn.net";
  } catch { return false; }
}

const CSDN_TAB_URLS = [
  "https://blog.csdn.net/*",
  "https://*.blog.csdn.net/*",
  "https://www.csdn.net/*",
  "https://mp.csdn.net/*",
  "https://mp-others.csdn.net/*",
  "https://msg.csdn.net/*",
  "https://i.csdn.net/*",
  "https://im.csdn.net/*"
];

async function openCsdnTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: CSDN_TAB_URLS });
    return Array.isArray(tabs) ? tabs.filter(isCsdnTab) : [];
  } catch { return []; }
}

async function sendCsdnRunMessage(tabId, task) {
  if (!Number.isInteger(tabId) || !task) return false;
  try {
    await chrome.tabs.sendMessage(tabId, { type: "csdnia-run-task", task });
    return true;
  } catch {
    return false;
  }
}

async function ensureCsdnSchedulerTab(task, { focus = false, adoptTabId = null } = {}) {
  const core = csdnTaskCore();
  if (!core.taskById(task)) throw new Error("未知 CSDN 任务");
  const { scheduler } = await readCsdnSchedulerStorage();
  let tab = await existingCsdnSchedulerTab(scheduler);
  if (!tab && Number.isInteger(adoptTabId)) {
    try {
      const candidate = await chrome.tabs.get(adoptTabId);
      if (candidate && isCsdnTab(candidate)) tab = candidate;
    } catch { tab = null; }
  }
  if (!tab) {
    const openTabs = await openCsdnTabs();
    tab = openTabs.find((entry) => Number.isInteger(entry?.id) && entry.id > 0) || null;
  }
  if (!tab) throw new Error("请先打开 CSDN 页面");
  if (focus) tab = await chrome.tabs.update(tab.id, { active: true });
  await writeCsdnScheduler({ tabId: tab.id, activeTask: task, dispatchedAt: Date.now(), waiting: "" });
  await sendCsdnRunMessage(tab.id, task);
  return tab;
}

async function kickCsdnScheduler({ prefer = "", adoptTabId = null } = {}) {
  const { settings, state, scheduler } = await readCsdnSchedulerStorage();
  if (scheduler.running) {
    if (Date.now() - (scheduler.activeAt || 0) < 10 * 60000) return { ok: true, skipped: "running" };
    // All network steps have bounded timeouts. The durable reservation still blocks an uncertain POST.
    await writeCsdnScheduler({ running: false, activeTask: "", activeAt: 0, dispatchedAt: 0 });
  }
  if (settings.enabled.broadcast && state.broadcast.needsReview) return { ok: true, skipped: "needs-review" };
  if (settings.enabled.broadcast && !settings.username) return { ok: true, skipped: "unbound" };
  const now = Date.now();
  if (scheduler.activeTask && scheduler.dispatchedAt && now - scheduler.dispatchedAt < 120000) {
    const tab = await existingCsdnSchedulerTab(scheduler);
    if (tab) return { ok: true, skipped: "dispatched" };
  }
  const task = csdnTaskCore().nextDueTask({ settings, state, now, prefer });
  if (!task) {
    await writeCsdnScheduler({ activeTask: "", dispatchedAt: 0, waiting: "" });
    return { ok: true, task: "" };
  }
  const openTabs = await openCsdnTabs();
  if (!openTabs.length) {
    await writeCsdnScheduler({ activeTask: "", dispatchedAt: 0, waiting: "未打开 CSDN 页面，打开后自动运行" });
    return { ok: true, task: "", waiting: "site-closed" };
  }
  await ensureCsdnSchedulerTab(task, { adoptTabId: adoptTabId || openTabs[0]?.id });
  return { ok: true, task, waiting: "" };
}

async function runCsdnTaskNow(task, { focus = true, adoptTabId = null } = {}) {
  const core = csdnTaskCore();
  if (!core.taskById(task)) throw new Error("未知 CSDN 任务");
  const openTabs = await openCsdnTabs();
  if (!openTabs.length) throw new Error("请先打开 CSDN 页面");
  const stored = await chrome.storage.local.get(core.STATE_KEY);
  const state = core.normalizeState(stored[core.STATE_KEY]);
  state[task].nextAt = 0;
  await chrome.storage.local.set({ [core.STATE_KEY]: state });
  const tab = await ensureCsdnSchedulerTab(task, { focus, adoptTabId: Number.isInteger(adoptTabId) ? adoptTabId : openTabs[0]?.id });
  return { ok: true, tabId: tab?.id || null, task };
}

async function updateCsdnTaskActivity(message) {
  const task = String(message?.task || "");
  if (!csdnTaskCore().taskById(task)) return;
  if (message.running) {
    const { scheduler } = await readCsdnSchedulerStorage();
    if (scheduler.running) throw new Error("已有页面正在执行群发，请勿重复提交");
    await writeCsdnScheduler({ activeTask: task, running: true, activeAt: Date.now() });
    return;
  }
  await writeCsdnScheduler({ running: false, activeTask: "", activeAt: 0 });
  setTimeout(() => {
    serializeCsdnScheduler(() => kickCsdnScheduler()).catch(() => {});
  }, 1500);
}

// Reserve before POST without changing the user's scheduling preference.
async function reserveCsdnSubmission(message) {
  const core = csdnTaskCore();
  const { settings, state, scheduler } = await readCsdnSchedulerStorage();
  if (!scheduler.running || state.broadcast.needsReview ||
      (!message.manual && (!settings.enabled.broadcast || state.broadcast.nextAt > Date.now())) ||
      (settings.username || (message.manual && message.username)) !== message.username ||
      settings.content !== message.content || settings.audience !== message.audience) {
    throw new Error("排班或群发状态已变化，请先核对");
  }
  state.broadcast.needsReview = true;
  await chrome.storage.local.set({ [core.STATE_KEY]: state });
}

async function completeCsdnTaskCycle(message) {
  const core = csdnTaskCore();
  const task = String(message?.task || core.TASK_ID);
  if (!core.taskById(task)) return;
  const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY]);
  const settings = core.normalizeSettings(stored[core.SETTINGS_KEY], stored[core.STATE_KEY]);
  const state = core.normalizeState(stored[core.STATE_KEY]);
  const result = String(message?.result || "");
  const success = result === "success";
  if (message.eventId && state[task].history?.recent?.includes(message.eventId)) return { ok: true, state };
  if (["success", "failed", "limited"].includes(result)) {
    state[task].history = PlatformBoard.record(state[task].history, {
      metric: result, id: message.eventId, at: message.occurredAt, account: message.username || settings.username
    });
  }
  state[task] = {
    ...state[task],
    needsReview: Boolean(message.needsReview),
    nextAt: Math.max(0, Number(message?.nextAt) || 0),
    lastRunAt: Date.now(),
    lastResult: result,
    lastError: String(message?.error || "").slice(0, 240),
    lastAudience: core.audienceById(message?.audience || settings.audience).id,
    total: state[task].total + (success ? 1 : 0),
    lastFans: Math.max(0, Number(message?.fans) || 0),
    lastRemain: message?.remain === null || message?.remain === undefined || message?.remain === ""
      ? null
      : Math.max(0, Number(message?.remain) || 0)
  };
  if (success) settings.enabled[task] = false;
  await chrome.storage.local.set({ [core.SETTINGS_KEY]: settings, [core.STATE_KEY]: state });
  await writeCsdnScheduler({ running: false, activeTask: "", activeAt: 0 });
  setTimeout(() => {
    serializeCsdnScheduler(() => kickCsdnScheduler()).catch(() => {});
  }, 1200);
  return { ok: true, state, enabled: settings.enabled[task] };
}

async function saveCsdnTaskSetting(task, enabled, login) {
  const core = csdnTaskCore();
  if (!core.taskById(task)) throw new Error("未知 CSDN 任务");
  const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY]);
  const settings = core.normalizeSettings(stored[core.SETTINGS_KEY], stored[core.STATE_KEY]);
  if (enabled) {
    const username = core.normalizeUsername(login);
    if (!username || (settings.username && settings.username.toLowerCase() !== username.toLowerCase())) {
      throw new Error("请在「我的」核对当前登录账号后再排班");
    }
    // Pin the account at enrollment. Never resolve it again against a different session.
    settings.username = username;
  }
  settings.enabled[task] = Boolean(enabled);
  const patch = { [core.SETTINGS_KEY]: settings };
  if (enabled) {
    const state = core.normalizeState(stored[core.STATE_KEY]);
    state[task].nextAt = 0;
    state[task].needsReview = false;
    patch[core.STATE_KEY] = state;
  }
  await chrome.storage.local.set(patch);
  return settings;
}

if (typeof chrome !== "undefined" && chrome.alarms?.create) {
  chrome.alarms.create("csdnia-schedule", { periodInMinutes: 1 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm?.name === "csdnia-schedule") serializeCsdnScheduler(() => kickCsdnScheduler()).catch(() => {});
  });
}
if (typeof chrome !== "undefined" && chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    serializeCsdnScheduler(async () => {
      const { scheduler } = await readCsdnSchedulerStorage();
      if (scheduler.tabId === tabId) await writeCsdnScheduler({ tabId: null, activeTask: "", running: false, dispatchedAt: 0 });
    }).catch(() => {});
  });
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status !== "complete") return;
    serializeCsdnScheduler(async () => {
      const { scheduler } = await readCsdnSchedulerStorage();
      if (scheduler.tabId !== tabId || !scheduler.activeTask || scheduler.running) return;
      await sendCsdnRunMessage(tabId, scheduler.activeTask);
    }).catch(() => {});
  });
}

async function readCsdnArticles(username) {
  const core = csdnTaskCore();
  const home = core.blogUrl(username);
  try {
    const response = await fetch(home, {
      credentials: "include", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12000)
    });
    if (response.ok) {
      const articles = core.articleList(await response.text(), username);
      if (articles.length) return articles;
    }
  } catch { /* A verification page or network error can prevent background reads. */ }

  // Reuse only an already open blog home. Never open a new tab or read another author's feed.
  const tabs = await chrome.tabs.query({ url: "https://blog.csdn.net/*" });
  for (const tab of tabs) {
    if (tab.url?.split(/[?#]/)[0].replace(/\/$/, "").toLowerCase() !== home.toLowerCase()) continue;
    try {
      const page = await chrome.tabs.sendMessage(tab.id, { type: "csdnia-page-articles", username });
      if (page?.articles?.length) return page.articles;
    } catch { /* Tab navigated or was closed. */ }
  }
  throw new Error("请在当前浏览器打开 " + home + " 并确认文章列表可见后重试");
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === "csdnia-articles") {
      readCsdnArticles(message.username)
        .then(articles => sendResponse({ ok: true, articles }))
        .catch(error => sendResponse({ ok: false, error: "文章列表不可用，" + error.message }));
      return true;
    }
    if (message?.type === "csdnia-task-state") {
      readCsdnSchedulerStorage()
        .then(({ settings, state, scheduler }) => sendResponse({ ok: true, settings, state, scheduler }))
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务状态读取失败" }));
      return true;
    }
    if (message?.type === "csdnia-pause-previous") {
      serializeCsdnScheduler(async () => {
        const { settings } = await readCsdnSchedulerStorage();
        if (settings.username && settings.username === message.previous && settings.enabled.broadcast) {
          await saveCsdnTaskSetting("broadcast", false);
        }
        return { ok: true };
      }).then(sendResponse, () => sendResponse({ ok: false }));
      return true;
    }
    if (message?.type === "csdnia-task-set") {
      serializeCsdnScheduler(async () => {
        const task = String(message.task || "");
        const settings = await saveCsdnTaskSetting(task, Boolean(message.enabled), message.login);
        if (message.enabled) await kickCsdnScheduler({ prefer: task, adoptTabId: sender?.tab?.id });
        else {
          const { scheduler } = await readCsdnSchedulerStorage();
          if (scheduler.activeTask === task && !scheduler.running) await writeCsdnScheduler({ activeTask: "", dispatchedAt: 0 });
        }
        return { ok: true, settings };
      }).then(sendResponse).catch((error) => sendResponse({ ok: false, error: error?.message || "任务设置保存失败" }));
      return true;
    }
    if (message?.type === "csdnia-task-run-now") {
      serializeCsdnScheduler(() => runCsdnTaskNow(String(message.task || "broadcast"), { focus: true, adoptTabId: sender?.tab?.id }))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务启动失败" }));
      return true;
    }
    if (message?.type === "csdnia-reserve") {
      serializeCsdnScheduler(() => reserveCsdnSubmission(message))
        .then(() => sendResponse({ ok: true }))
        .catch(error => sendResponse({ ok: false, error: error.message }));
      return true;
    }
    if (message?.type === "csdnia-task-activity") {
      serializeCsdnScheduler(() => updateCsdnTaskActivity(message))
        .then(() => sendResponse({ ok: true }))
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务状态保存失败" }));
      return true;
    }
    if (message?.type === "csdnia-task-cycle-complete") {
      serializeCsdnScheduler(() => completeCsdnTaskCycle(message))
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务完成状态保存失败" }));
      return true;
    }
    if (message?.type === "csdnia-scheduler-kick") {
      serializeCsdnScheduler(() => kickCsdnScheduler({ prefer: String(message.prefer || ""), adoptTabId: sender?.tab?.id }))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "排班失败" }));
      return true;
    }
    if (message?.type === "csdnia-task-resume") {
      (async () => {
        const { scheduler } = await readCsdnSchedulerStorage();
        const tabId = sender?.tab?.id;
        if (Number.isInteger(tabId) && scheduler.tabId === tabId && !scheduler.running && scheduler.activeTask && csdnTaskCore().taskById(scheduler.activeTask)) {
          return { ok: true, task: scheduler.activeTask };
        }
        return { ok: true, task: "" };
      })().then(sendResponse).catch((error) => sendResponse({ ok: false, error: error?.message || "任务恢复失败" }));
      return true;
    }
    if (message?.type === "csdnia-community-event" || message?.type === "csdnia-community-heartbeat") {
      const receipt = globalThis.CsdnCommunityReceipt;
      if (!receipt) {
        sendResponse({ ok: false, error: "回执模块没有加载" });
        return true;
      }
      const pending = message.type === "csdnia-community-heartbeat"
        ? receipt.heartbeatFromBackground(message.accountHandle)
        : receipt.accept(message.event);
      pending
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "回执上传失败" }));
      return true;
    }
    return undefined;
  });
  globalThis.CsdnCommunityReceipt?.install?.();
}

if (typeof module === "object" && module.exports) {
  module.exports = {
    CSDN_TAB_URLS,
    isCsdnTab,
    openCsdnTabs,
    sendCsdnRunMessage,
    ensureCsdnSchedulerTab,
    kickCsdnScheduler,
    runCsdnTaskNow,
    updateCsdnTaskActivity,
    completeCsdnTaskCycle,
    saveCsdnTaskSetting,
    readCsdnSchedulerStorage
  };
}
