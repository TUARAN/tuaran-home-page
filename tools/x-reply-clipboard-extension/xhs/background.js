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

function xhsTaskCore() {
  const core = globalThis.XhsInteractionTasks;
  if (!core) throw new Error("任务清单没有加载");
  return core;
}
function isXhsTaskTab(tab) {
  try {
    const host = new URL(tab?.url || "").hostname;
    return host === "www.xiaohongshu.com" || host === "xiaohongshu.com" || host === "creator.xiaohongshu.com";
  } catch { return false; }
}
// 队列、占用核对、派发与重试由 platformScheduler.js 统一处理，这里只声明小红书的差异。
const xhsScheduler = (globalThis.createPlatformScheduler || require("../platformScheduler.js"))({
  poolPlatform: "xhs", poolCore: xhsTaskCore,
  keys: () => ({ settings: xhsTaskCore().SETTINGS_KEY, state: xhsTaskCore().STATE_KEY, scheduler: xhsTaskCore().SCHEDULER_KEY }),
  normalizeSettings: (raw) => xhsTaskCore().normalizeSettings(raw),
  normalizeState: (raw) => xhsTaskCore().normalizeState(raw),
  tabUrls: ["https://www.xiaohongshu.com/*", "https://xiaohongshu.com/*", "https://creator.xiaohongshu.com/*"],
  isTab: isXhsTaskTab,
  taskIds: () => xhsTaskCore().TASKS.map((item) => item.id),
  taskLabel: (id) => xhsTaskCore().taskById(id)?.label,
  nextDue: (input) => xhsTaskCore().nextDueTask(input),
  pageFor: (id) => xhsTaskCore().taskById(id).page,
  message: (task) => ({ type: "xhsia-run-task", task }),
  probeType: "xhsia-activity-probe",
  text: { unknown: "未知小红书任务", openFirst: "请先打开小红书页面", closed: "未打开小红书页面，打开后自动运行" }
});
function serializeXhsScheduler(work) { return xhsScheduler.serialize(work); }
function readXhsSchedulerStorage() { return xhsScheduler.read(); }
function writeXhsScheduler(patch) { return xhsScheduler.write(patch); }
function openXhsTabs() { return xhsScheduler.openTabs(); }
function kickXhsScheduler(options) { return xhsScheduler.kick(options); }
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
  if (!(await openXhsTabs()).some(tab => tab.id === adoptTabId)) throw new Error("请从小红书页面启动任务");
  const { state, scheduler: stored } = await readXhsSchedulerStorage();
  const scheduler = await xhsScheduler.reconcile(stored);
  const busy = xhsScheduler.busyError(scheduler);
  if (busy) return { ok: false, error: busy };
  if (state[task].needsReview) return { ok: false, error: "请先核对上次发布结果" };
  if (state[task].nextAt > Date.now()) return { ok: false, error: "任务冷却中，请稍后再试" };
  const tab = await xhsScheduler.ensureTab(task, { focus, manual: true, adoptTabId });
  return { ok: true, tabId: tab?.id || null, task };
}
async function updateXhsTaskActivity(message, sender) {
  const task = String(message?.task || "");
  if (!xhsTaskCore().taskById(task)) return;
  const snapshot = await readXhsSchedulerStorage();
  if (message.running) {
    if (globalThis.XrcProfileCoordinator && (!snapshot.scheduler.poolAccount ||
        !globalThis.XrcPoolPlatforms.matches("xhs", snapshot.scheduler.poolAccount, message.account))) {
      throw new Error("请先确认小红书本人账号");
    }
    const poster = snapshot.state.poster;
    if (task === "poster" && poster.needsReview) {
      // 只允许同一笔提交换页后读取结果，不再经过发布按钮。
      if (!message.resume || message.publishId !== poster.reviewId || message.account !== poster.reviewAccount) {
        throw new Error("请先核对上次发布结果");
      }
      snapshot.state.poster = { ...poster, needsReview: false };
    }
    if (!xhsScheduler.canStart(snapshot, message, sender)) throw new Error("任务、账号或排班已变化");
    // 记下执行页签，页面关掉或失联时才能核对并释放。
    const tabId = sender?.tab?.id;
    await writeXhsScheduler({ activeTask: task, running: true, activeAt: Date.now(), ownerDocument: sender?.documentId || "",
      poolAccount: snapshot.scheduler.poolAccount || message.account || "",
      ...(Number.isInteger(tabId) ? { tabId } : {}) });
    return { ok: true, account: snapshot.scheduler.poolAccount || message.account || "" };
  }
  if (!snapshot.scheduler.running || !xhsScheduler.owns(snapshot.scheduler, task, sender)) return;
  await writeXhsScheduler(createPlatformScheduler.IDLE);
  xhsScheduler.kickLater(1500);
}
async function reserveXhsPost(message, sender) {
  const { settings, scheduler, state } = await readXhsSchedulerStorage();
  if (!scheduler.running || !xhsScheduler.owns(scheduler, "poster", sender)
    || !globalThis.XrcPoolPlatforms.matches("xhs", scheduler.poolAccount, message.account)
    || !/^[a-z0-9_-]{8,80}$/i.test(message.publishId || "")
    || (!scheduler.manual && !settings.scheduleEnabled) || state.poster.needsReview || state.poster.nextAt > Date.now()) {
    throw new Error("发布任务或账号已变化");
  }
  await saveXhsTaskState("poster", { needsReview: true, reviewId: message.publishId, reviewAccount: message.account });
}

async function reviewXhsPost(message, sender) {
  const { scheduler, state: { poster } } = await readXhsSchedulerStorage();
  if (!poster.needsReview || poster.reviewId !== message.publishId || !poster.reviewAccount
    || !globalThis.XrcPoolPlatforms.matches("xhs", poster.reviewAccount, message.account)
    || !isXhsTaskTab(sender.tab) || (scheduler.activeTask === "poster" && xhsScheduler.busyError(scheduler))) {
    throw new Error("发布记录或账号已变化，请重新核对");
  }
  await saveXhsTaskState("poster", { needsReview: false, reviewId: "", reviewAccount: "" });
}

async function completeXhsTaskCycle(message, sender) {
  const task = String(message?.task || "");
  if (!xhsTaskCore().taskById(task)) return;
  const { scheduler, state: current } = await readXhsSchedulerStorage();
  if (!scheduler.running || !xhsScheduler.owns(scheduler, task, sender)) throw new Error("执行页已变化");
  const nextAt = Math.max(current[task].nextAt, Number(message?.nextAt) || 0);
  const patch = { nextAt, lastRunAt: Date.now(), lastResult: String(message?.result || "") };
  if (task === "poster" && current.poster.needsReview) {
    if (current.poster.reviewId !== message.publishId || current.poster.reviewAccount !== scheduler.poolAccount) {
      throw new Error("发布记录已变化");
    }
    if (["published", "publish-failed", "no-submit", "submit-busy", "shadow-unavailable"].includes(patch.lastResult)) {
      Object.assign(patch, { needsReview: false, reviewId: "", reviewAccount: "" });
    }
  }
  const state = await saveXhsTaskState(task, patch);
  await writeXhsScheduler(createPlatformScheduler.IDLE);
  xhsScheduler.kickLater(1200);
  return state;
}
async function stopAllXhsPlugin(extraTabId = null) {
  const core = xhsTaskCore();
  const { settings } = await readXhsSchedulerStorage();
  const disabled = core.disableAll(settings);
  const tabs = await xhsScheduler.openTabs().catch(() => []);
  const tabIds = new Set(tabs.map((tab) => tab?.id).filter(Number.isInteger));
  if (Number.isInteger(extraTabId)) tabIds.add(extraTabId);
  await chrome.storage.local.set({ [core.SETTINGS_KEY]: disabled });
  const posterKey = globalThis.XhsInteractionPoster?.POSTER_SESSION_KEY || "xhsiaPosterSession";
  const storedPoster = await chrome.storage.local.get(posterKey);
  const posterSession = storedPoster?.[posterKey];
  if (posterSession && typeof posterSession === "object") {
    await chrome.storage.local.set({ [posterKey]: { ...posterSession, running: false, stopping: true, status: "插件已停止" } });
  }
  await Promise.allSettled([...tabIds].map((tabId) => new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, { type: "xhsia-stop-all" }, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch { resolve(); }
  })));
  await writeXhsScheduler({ ...createPlatformScheduler.IDLE, tabId: null, waiting: "" });
  return { ok: true, settings: disabled };
}

async function clearXhsSiteData(senderTabId = null) {
  await stopAllXhsPlugin(senderTabId);
  const tabs = await xhsScheduler.openTabs().catch(() => []);
  const tabIds = tabs.map((tab) => tab?.id).filter(Number.isInteger);
  if (Number.isInteger(senderTabId)) tabIds.unshift(senderTabId);
  const targetTabId = tabIds[0];
  if (!Number.isInteger(targetTabId)) throw new Error("没有可清理的小红书页面");
  await chrome.debugger.attach({ tabId: targetTabId }, "1.3");
  try {
    const target = { tabId: targetTabId };
    const cookieResult = await chrome.debugger.sendCommand(target, "Storage.getCookies").catch(() => ({ cookies: [] }));
    for (const cookie of cookieResult?.cookies || []) {
      const domain = String(cookie?.domain || "");
      if (!/(^|\.)xiaohongshu\.com$/i.test(domain)) continue;
      const params = { name: cookie.name, domain: cookie.domain, path: cookie.path };
      if (cookie.partitionKey) params.partitionKey = cookie.partitionKey;
      await chrome.debugger.sendCommand(target, "Network.deleteCookies", params).catch(() => {});
    }
    for (const origin of [
      "https://www.xiaohongshu.com",
      "https://xiaohongshu.com",
      "https://creator.xiaohongshu.com",
    ]) {
      await chrome.debugger.sendCommand(target, "Storage.clearDataForOrigin", { origin, storageTypes: "all" }).catch(() => {});
    }
  } finally {
    await chrome.debugger.detach({ tabId: targetTabId }).catch(() => {});
  }
  return { ok: true };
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

xhsScheduler.install("xhsia-schedule");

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
    if (message?.type === "xhsia-stop-all") {
      serializeXhsScheduler(() => stopAllXhsPlugin(sender?.tab?.id))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "停止插件失败" }));
      return true;
    }
    if (message?.type === "xhsia-clear-cache") {
      serializeXhsScheduler(() => clearXhsSiteData(sender?.tab?.id))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "清理缓存失败" }));
      return true;
    }
    if (message?.type === "xhsia-schedule-set") {
      serializeXhsScheduler(async () => {
        const settings = await xhsScheduler.setSchedule(message.enabled);
        if (settings.scheduleEnabled) await kickXhsScheduler({ adoptTabId: sender?.tab?.id });
        return { ok: true, settings };
      }).then(sendResponse).catch((error) => sendResponse({ ok: false, error: error?.message || "任务设置保存失败" }));
      return true;
    }
    if (message?.type === "xhsia-task-run-now") {
      xhsScheduler.manual(() => runXhsTaskNow(String(message.task || ""), { focus: true, adoptTabId: sender?.tab?.id }))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务启动失败" }));
      return true;
    }
    if (message?.type === "xhsia-open-task") {
      xhsScheduler.manual(() => runXhsTaskNow(String(message.task || ""), { focus: true, adoptTabId: sender?.tab?.id }))
        .then(sendResponse)
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务打开失败" }));
      return true;
    }
    if (message?.type === "xhsia-task-activity") {
      serializeXhsScheduler(() => updateXhsTaskActivity(message, sender))
        .then(result => sendResponse(result || { ok: true }))
        .catch((error) => sendResponse({ ok: false, error: error?.message || "任务状态保存失败" }));
      return true;
    }
    if (message?.type === "xhsia-poster-reserve" || message?.type === "xhsia-poster-review") {
      const action = message.type === "xhsia-poster-reserve" ? reserveXhsPost : reviewXhsPost;
      serializeXhsScheduler(() => action(message, sender)).then(() => sendResponse({ ok: true }))
        .catch(error => sendResponse({ ok: false, error: error.message }));
      return true;
    }
    if (message?.type === "xhsia-task-cycle-complete") {
      serializeXhsScheduler(() => completeXhsTaskCycle(message, sender))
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
        ? receipt.heartbeatFromBackground(message.accountHandle, message.profile, message.attention)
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
