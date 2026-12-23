// importScripts 与 X 共用全局作用域，平台内部声明留在函数内。
(function initXhsBackground() {
"use strict";
/* poster.js、receipt.js 与 xrcChatCompletion 由父 service worker importScripts 加载 */

const AI_SETTINGS_KEY = "xhsiaAiSettings";
const DEEPSEEK_MODEL = "deepseek-flash";
const REQUEST_TIMEOUT_MS = 12000;

const COMMENT_SYSTEM_PROMPT = [
  "你是小红书评论助手。",
  "根据笔记标题、正文和已经出现的评论，写一条像真人随手留下的评论。",
  "风格参考 X 上自然的回帖：短小精悍、一针见血，口语、有网感，可以共鸣、玩梗、轻微吐槽或补一个具体观察；针对这篇笔记里的具体内容，不要写成客观摘要、客服回复或小作文。",
  "禁止“不是 A 而是 B”“不是……，是……”这类先否定再转折的假对比句；不要首先其次、总的来说、不得不说、有一说一；不要结尾反问或互动钩子。",
  "要求：12 到 40 个中文字符；不要复述标题；不要和已有评论说同一句话；不要使用引号；最多 1 个表情；不要营销、导流、@别人或话题标签；不要编造自己的经历、数据或身份。",
  "只输出评论正文，不要解释，不要添加“评论：”前缀。"
].join("\n");

const NOTE_SYSTEM_PROMPT = [
  "你在写小红书图文笔记，题材优先用今天的 AI 资讯。",
  "只根据给出的资讯写。资讯里没有的数字、原话、公司和发布时间不要写进去。",
  "标题不超过 20 个字，要有具体信息，不要用引号。",
  "正文 120 到 220 个字，口语短句，分成 3 到 5 句，句与句之间空一行。像随手记下的笔记。",
  "不要首先其次，不要赋能、闭环、综上所述，不要写成“不是 A 而是 B”。",
  "两张配图文字：第一张是 12 到 24 个字的钩子；第二张是 2 到 4 行要点，每行不超过 22 个字。",
  "话题从资讯里取 1 到 2 个，不要带 # 号。",
  "只输出 JSON，不要 Markdown：{\"sourceTitle\":\"\",\"title\":\"\",\"body\":\"\",\"cards\":[\"\",\"\"],\"topics\":[\"AI\"]}"
].join("\n");

const QBITAI_FEED = "https://www.qbitai.com/feed";
const HACKER_NEWS_API = "https://hn.algolia.com/api/v1/search_by_date?tags=story&query=AI&hitsPerPage=20";
const NOTE_TIMEOUT_MS = 20000;
const NEWS_MAX_AGE_MS = 48 * 60 * 60 * 1000;

function cleanComment(value) {
  return String(value || "")
    .replace(/^(?:评论|回复)[：:]\s*/u, "")
    .replace(/[#@][^\s#@]{1,30}/gu, "")
    .replace(/(?:这|那|它)?并?(?:不是|并非)[^，。！？!?；;]{1,24}[，,]?\s*(?:而是|是)\s*/gu, "")
    .replace(/^[，,、；;]\s*/u, "")
    .replace(/[“”"'「」]/gu, "")
    .replace(/\s*\n+\s*/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .slice(0, 60);
}

function loadPoster() {
  if (!globalThis.XhsInteractionPoster) throw new Error("发文模块没有加载");
  return globalThis.XhsInteractionPoster;
}

async function postChat({ system, user, maxTokens, timeoutMs }) {
  const chat = globalThis.xrcChatCompletion;
  if (typeof chat !== "function") throw new Error("模型接口未就绪，请更新大互动扩展");
  const content = String(user || "").trim();
  if (!content) throw new Error("没有读到可用文字");
  const result = await chat({
    messages: [
      { role: "system", content: system },
      { role: "user", content: content.slice(0, 5000) }
    ],
    max_tokens: maxTokens
  }, { timeoutMs, platform: "xhs" });
  return String(result?.content || "");
}

async function callDeepSeek(source) {
  const comment = cleanComment(await postChat({
    system: COMMENT_SYSTEM_PROMPT,
    user: String(source || "").slice(0, 1800),
    maxTokens: 80,
    timeoutMs: REQUEST_TIMEOUT_MS
  }));
  if (!comment) throw new Error("模型没有返回可用评论");
  return comment;
}

async function fetchText(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`资讯请求失败（${response.status}）`);
    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

async function loadAiNews(usedKeys) {
  const poster = loadPoster();
  const [qbitai, hacker] = await Promise.all([
    fetchText(QBITAI_FEED).then((xml) => poster.parseRssItems(xml, "量子位", "qbitai")).catch(() => []),
    fetchText(HACKER_NEWS_API).then((text) => poster.parseHackerNews(JSON.parse(text))).catch(() => [])
  ]);
  if (!qbitai.length && !hacker.length) throw new Error("没有读到 AI 资讯");
  const now = Date.now();
  const recent = [...qbitai, ...hacker].filter((item) => item.time && now - item.time <= NEWS_MAX_AGE_MS);
  const picked = poster.selectNews(recent.length ? recent : [...qbitai, ...hacker], {
    now: new Date(),
    usedKeys: Array.isArray(usedKeys) ? usedKeys : []
  });
  if (!picked.items.length) throw new Error("最近的 AI 资讯都已经发过");
  return picked;
}

async function createNote(usedKeys) {
  const poster = loadPoster();
  const picked = await loadAiNews(usedKeys);
  const raw = await postChat({
    system: NOTE_SYSTEM_PROMPT,
    user: poster.buildNoteSource(picked),
    maxTokens: 900,
    timeoutMs: NOTE_TIMEOUT_MS
  });
  return poster.attachSource(poster.parseNote(raw), picked.items);
}

async function handleMessage(message) {
  if (message?.type === "xhsia-comment") {
    const comment = await callDeepSeek(message.source);
    return { ok: true, comment };
  }
  if (message?.type === "xhsia-note") {
    const note = await createNote(message.usedKeys);
    return { ok: true, note };
  }
  return { ok: false, error: "未知请求" };
}

function permissionClickAllowed(message, sender) {
  if (message?.type !== "xhsia-permission-click" || !Number.isFinite(message.x) || !Number.isFinite(message.y)) return false;
  if (!Number.isInteger(sender?.tab?.id) || sender.id !== chrome.runtime.id) return false;
  try {
    const url = new URL(sender.url || sender.tab.url);
    return url.origin === "https://creator.xiaohongshu.com"
      && /^\/new\/note-manager(?:\/|$)/u.test(url.pathname)
      && message.x >= 0 && message.y >= 0
      && message.x < (sender.tab.width || 10000)
      && message.y < (sender.tab.height || 10000);
  } catch (_) { return false; }
}

async function dispatchPermissionClick(message, sender) {
  if (!permissionClickAllowed(message, sender)) throw new Error("权限点击请求不在笔记管理页或坐标无效");
  const target = { tabId: sender.tab.id };
  await chrome.debugger.attach(target, "1.3");
  try {
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await chrome.debugger.sendCommand(target, "Input.dispatchMouseEvent", {
        type, x: message.x, y: message.y, button: "left", clickCount: type === "mouseMoved" ? 0 : 1
      });
    }
    return { ok: true };
  } finally {
    await chrome.debugger.detach(target);
  }
}

let xhsSchedulerQueue = Promise.resolve();
function serializeXhsScheduler(work) {
  const result = xhsSchedulerQueue.then(work);
  xhsSchedulerQueue = result.catch(() => {});
  return result;
}
function xhsTaskCore() {
  const core = globalThis.XhsInteractionTasks;
  if (!core) throw new Error("任务清单没有加载");
  return core;
}
async function readXhsSchedulerStorage() {
  const core = xhsTaskCore();
  const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY, core.SCHEDULER_KEY]);
  return {
    settings: core.normalizeSettings(stored[core.SETTINGS_KEY]),
    state: core.normalizeState(stored[core.STATE_KEY]),
    scheduler: stored[core.SCHEDULER_KEY] && typeof stored[core.SCHEDULER_KEY] === "object" ? stored[core.SCHEDULER_KEY] : {}
  };
}
async function writeXhsScheduler(patch) {
  const core = xhsTaskCore();
  const stored = await chrome.storage.local.get(core.SCHEDULER_KEY);
  const next = { ...(stored[core.SCHEDULER_KEY] && typeof stored[core.SCHEDULER_KEY] === "object" ? stored[core.SCHEDULER_KEY] : {}), ...patch };
  await chrome.storage.local.set({ [core.SCHEDULER_KEY]: next });
  return next;
}
async function existingXhsSchedulerTab(scheduler) {
  if (!Number.isInteger(scheduler?.tabId)) return null;
  try {
    const tab = await chrome.tabs.get(scheduler.tabId);
    return isXhsTaskTab(tab) ? tab : null;
  } catch { return null; }
}
function isXhsTaskTab(tab) {
  try {
    const host = new URL(tab?.url || "").hostname;
    return host === "www.xiaohongshu.com" || host === "xiaohongshu.com" || host === "creator.xiaohongshu.com";
  } catch { return false; }
}
async function openXhsTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: ["https://www.xiaohongshu.com/*", "https://xiaohongshu.com/*", "https://creator.xiaohongshu.com/*"] });
    return Array.isArray(tabs) ? tabs.filter(isXhsTaskTab) : [];
  } catch { return []; }
}
async function ensureXhsSchedulerTab(task, { focus = false, adoptTabId = null } = {}) {
  const item = xhsTaskCore().taskById(task);
  if (!item) throw new Error("未知小红书任务");
  const { scheduler } = await readXhsSchedulerStorage();
  let tab = await existingXhsSchedulerTab(scheduler);
  if (!tab && Number.isInteger(adoptTabId)) {
    try {
      const candidate = await chrome.tabs.get(adoptTabId);
      if (candidate && isXhsTaskTab(candidate)) tab = candidate;
    } catch { tab = null; }
  }
  if (!tab) {
    const openTabs = await openXhsTabs();
    tab = openTabs.find((entry) => Number.isInteger(entry?.id) && entry.id > 0) || null;
  }
  if (!tab) throw new Error("请先打开小红书页面");
  let same = false;
  try { same = new URL(tab.url || "").href === new URL(item.page).href; } catch { same = false; }
  if (!same) tab = await chrome.tabs.update(tab.id, { url: item.page, active: focus });
  else if (focus) tab = await chrome.tabs.update(tab.id, { active: true });
  await writeXhsScheduler({ tabId: tab.id, activeTask: task, dispatchedAt: Date.now(), waiting: "" });
  return tab;
}
async function kickXhsScheduler({ prefer = "", adoptTabId = null } = {}) {
  const { settings, state, scheduler } = await readXhsSchedulerStorage();
  if (scheduler.running) return { ok: true, skipped: "running" };
  const now = Date.now();
  if (scheduler.activeTask && scheduler.dispatchedAt && now - scheduler.dispatchedAt < 120000) {
    const tab = await existingXhsSchedulerTab(scheduler);
    if (tab) return { ok: true, skipped: "dispatched" };
  }
  const task = xhsTaskCore().nextDueTask({ settings, state, now, prefer });
  if (!task) {
    await writeXhsScheduler({ activeTask: "", dispatchedAt: 0, waiting: "" });
    return { ok: true, task: "" };
  }
  const openTabs = await openXhsTabs();
  if (!openTabs.length) {
    await writeXhsScheduler({ activeTask: "", dispatchedAt: 0, waiting: "未打开小红书页面，打开后自动运行" });
    return { ok: true, task: "", waiting: "site-closed" };
  }
  await ensureXhsSchedulerTab(task, { adoptTabId: adoptTabId || openTabs[0]?.id });
  return { ok: true, task, waiting: "" };
}
async function saveXhsTaskState(task, patch) {
  const core = xhsTaskCore();
  const stored = await chrome.storage.local.get(core.STATE_KEY);
  const state = core.normalizeState(stored[core.STATE_KEY]);
  state[task] = { ...state[task], ...patch };
  await chrome.storage.local.set({ [core.STATE_KEY]: state });
  return state;
}
async function runXhsTaskNow(task, { focus = true, adoptTabId = null } = {}) {
  const core = xhsTaskCore();
  if (!core.taskById(task)) throw new Error("未知小红书任务");
  const openTabs = await openXhsTabs();
  if (!openTabs.length) throw new Error("请先打开小红书页面");
  const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY]);
  const settings = core.normalizeSettings(stored[core.SETTINGS_KEY]);
  settings.enabled[task] = true;
  const state = core.normalizeState(stored[core.STATE_KEY]);
  state[task].nextAt = 0;
  await chrome.storage.local.set({ [core.SETTINGS_KEY]: settings, [core.STATE_KEY]: state });
  const tab = await ensureXhsSchedulerTab(task, { focus, adoptTabId: Number.isInteger(adoptTabId) ? adoptTabId : openTabs[0]?.id });
  return { ok: true, tabId: tab?.id || null, task };
}
async function updateXhsTaskActivity(message) {
  const task = String(message?.task || "");
  if (!xhsTaskCore().taskById(task)) return;
  if (message.running) {
    await writeXhsScheduler({ activeTask: task, running: true, activeAt: Date.now() });
    return;
  }
  await writeXhsScheduler({ running: false, activeTask: "", activeAt: 0 });
  setTimeout(() => {
    serializeXhsScheduler(() => kickXhsScheduler()).catch(() => {});
  }, 1500);
}
async function completeXhsTaskCycle(message) {
  const task = String(message?.task || "");
  if (!xhsTaskCore().taskById(task)) return;
  const nextAt = Math.max(0, Number(message?.nextAt) || 0);
  const state = await saveXhsTaskState(task, { nextAt, lastRunAt: Date.now(), lastResult: String(message?.result || "") });
  await writeXhsScheduler({ running: false, activeTask: "", activeAt: 0 });
  setTimeout(() => {
    serializeXhsScheduler(() => kickXhsScheduler({ prefer: "" })).catch(() => {});
  }, 1200);
  return state;
}
async function runXhsAgentHarness(message) {
  const chat = globalThis.xrcChatCompletion;
  if (typeof chat !== "function") throw new Error("模型接口未就绪，请重载扩展");
  const facts = message?.facts && typeof message.facts === "object" ? message.facts : {};
  const userText = String(message?.text || "").trim().slice(0, 500);
  const system = [
    "你是小红书侧大互动智能体规划器（Harness）。只根据 facts 说明状态，并返回 JSON：",
    '{"say":"给用户的一句话","action":"" | "open_tasks" | "run_comment" | "run_poster" | "run_private" | "open_settings"}',
    "用户要查看任务或排班时用 open_tasks；要评论、发笔记或管理笔记时用对应 run_*；要配密钥时用 open_settings。",
    "不编造数量；没有启用的任务时如实说明。"
  ].join("\n");
  const result = await chat({
    messages: [{ role: "system", content: system }, { role: "user", content: JSON.stringify({ userText, facts }) }],
    max_tokens: 320,
    response_format: { type: "json_object" }
  }, { timeoutMs: 30000, platform: "xhs" });
  const parsed = JSON.parse(String(result.content || "{}").replace(/^```(?:json)?\s*|\s*```$/g, ""));
  return { ok: true, say: String(parsed.say || "").trim() || "已收到。", action: String(parsed.action || "").trim() };
}

if (typeof chrome !== "undefined" && chrome.alarms?.create) {
  chrome.alarms.create("xhsia-schedule", { periodInMinutes: 1 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm?.name === "xhsia-schedule") serializeXhsScheduler(() => kickXhsScheduler()).catch(() => {});
  });
}
if (typeof chrome !== "undefined" && chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    serializeXhsScheduler(async () => {
      const { scheduler } = await readXhsSchedulerStorage();
      if (scheduler.tabId === tabId) await writeXhsScheduler({ tabId: null, activeTask: "", running: false, dispatchedAt: 0 });
    }).catch(() => {});
  });
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status !== "complete") return;
    serializeXhsScheduler(async () => {
      const { scheduler } = await readXhsSchedulerStorage();
      if (scheduler.tabId !== tabId || !scheduler.activeTask || scheduler.running) return;
      try {
        await chrome.tabs.sendMessage(tabId, { type: "xhsia-run-task", task: scheduler.activeTask });
      } catch {
        // 页面脚本尚未就绪时，内容脚本启动后会请求当前任务。
      }
    }).catch(() => {});
  });
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === "xhsia-permission-click") {
      dispatchPermissionClick(message, sender)
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "浏览器点击失败" }));
      return true;
    }
    if (message?.type === "xhsia-model-ready") {
      Promise.resolve(typeof globalThis.xrcModelStatus === "function" ? globalThis.xrcModelStatus("xhs") : { ready: false, reason: "模型接口未就绪" })
        .then((status) => sendResponse({ ...status, ok: status.ready === true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (message?.type === "xhsia-board-record") {
      serializeXhsScheduler(async () => {
        if (!["comment", "post", "visibility", "failed", "limited", "skipped"].includes(message.metric)
          || !message.id || !Number.isFinite(message.at)) return { ok: false };
        const { xhsiaHistory } = await chrome.storage.local.get("xhsiaHistory");
        const history = PlatformBoard.record(xhsiaHistory, message);
        if (history !== xhsiaHistory) await chrome.storage.local.set({ xhsiaHistory: history });
        return { ok: true };
      }).then(sendResponse).catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (message?.type === "xhsia-task-state") {
      readXhsSchedulerStorage()
        .then(({ settings, state, scheduler }) => sendResponse({ ok: true, settings, state, scheduler }))
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务状态读取失败" }));
      return true;
    }
    if (message?.type === "xhsia-task-set") {
      serializeXhsScheduler(async () => {
        const core = xhsTaskCore();
        const task = String(message.task || "");
        if (!core.taskById(task)) throw new Error("未知小红书任务");
        const stored = await chrome.storage.local.get(core.SETTINGS_KEY);
        const settings = core.normalizeSettings(stored[core.SETTINGS_KEY]);
        settings.enabled[task] = Boolean(message.enabled);
        await chrome.storage.local.set({ [core.SETTINGS_KEY]: settings });
        if (message.enabled) await kickXhsScheduler({ prefer: task, adoptTabId: sender?.tab?.id });
        return { ok: true, settings };
      }).then(sendResponse).catch((error) => sendResponse({ ok: false, error: error?.message || "任务设置保存失败" }));
      return true;
    }
    if (message?.type === "xhsia-task-run-now") {
      serializeXhsScheduler(() => runXhsTaskNow(String(message.task || ""), { focus: true, adoptTabId: sender?.tab?.id }))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务启动失败" }));
      return true;
    }
    if (message?.type === "xhsia-open-task") {
      serializeXhsScheduler(() => runXhsTaskNow(String(message.task || ""), { focus: true, adoptTabId: sender?.tab?.id }))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务打开失败" }));
      return true;
    }
    if (message?.type === "xhsia-task-activity") {
      serializeXhsScheduler(() => updateXhsTaskActivity(message))
        .then(() => sendResponse({ ok: true }))
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务状态保存失败" }));
      return true;
    }
    if (message?.type === "xhsia-task-cycle-complete") {
      serializeXhsScheduler(() => completeXhsTaskCycle(message))
        .then(() => sendResponse({ ok: true }))
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务完成状态保存失败" }));
      return true;
    }
    if (message?.type === "xhsia-scheduler-kick") {
      serializeXhsScheduler(() => kickXhsScheduler({ prefer: String(message.prefer || ""), adoptTabId: sender?.tab?.id }))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "排班失败" }));
      return true;
    }
    if (message?.type === "xhsia-agent-harness") {
      runXhsAgentHarness(message).then(sendResponse).catch((error) => sendResponse({ ok: false, error: error?.message || "规划失败" }));
      return true;
    }
    if (message?.type === "xhsia-community-event" || message?.type === "xhsia-community-heartbeat") {
      const receipt = globalThis.XhsCommunityReceipt;
      if (!receipt) {
        sendResponse({ ok: false, error: "回执模块没有加载" });
        return true;
      }
      const pending = message.type === "xhsia-community-heartbeat"
        ? receipt.heartbeatFromBackground(message.accountHandle)
        : receipt.accept(message.event);
      pending
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "回执上传失败" }));
      return true;
    }
    if (message?.type !== "xhsia-comment" && message?.type !== "xhsia-note") return undefined;
    handleMessage(message)
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: error?.message || "内容生成失败" }));
    return true;
  });
  globalThis.XhsCommunityReceipt?.install?.();
}

if (typeof module === "object" && module.exports) {
  module.exports = {
    cleanComment,
    COMMENT_SYSTEM_PROMPT,
    NOTE_SYSTEM_PROMPT,
    DEEPSEEK_MODEL,
    REQUEST_TIMEOUT_MS,
    NOTE_TIMEOUT_MS,
    AI_SETTINGS_KEY,
    loadPoster,
    createNote,
    permissionClickAllowed,
    dispatchPermissionClick
  };
}
})();
