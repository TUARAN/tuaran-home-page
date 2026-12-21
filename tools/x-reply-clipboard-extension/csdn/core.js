(function (root) {
  "use strict";

  const PLATFORM = "csdn";
  const SETTINGS_KEY = "csdniaSettings";
  const STATE_KEY = "csdniaState";
  const SCHEDULER_KEY = "csdniaScheduler";
  const API_BASE = "https://msg.csdn.net";
  const TASK_ID = "broadcast";
  const TASK_NAME = "fan-broadcast";
  const DEFAULT_USERNAME = "2503_91389547";
  const DEFAULT_CONTENT = `新文两篇，欢迎互三，各位大佬方便的话帮忙投投票
1. https://blog.csdn.net/2503_91389547/article/details/171943252
2. https://blog.csdn.net/2503_91389547/article/details/171943296

消息是群发的，如有打扰，请各位大佬多见谅。三完之后可以私聊发一个"13" 以免看掉了，这段时间比较忙，之前没回完的后续都会一起回的`;
  const MAX_CONTENT_LENGTH = 300;

  const TASKS = [
    {
      id: TASK_ID,
      label: "群发粉丝私信",
      description: "通过 CSDN 官方粉丝群发（私信通道）向粉丝推送新文章，每周名额以平台为准。",
      hasPace: false
    }
  ];

  const AUDIENCES = [
    { id: "all", label: "全部粉丝", taskType: 0, countKey: "allFansCount", remainKey: "allFansRemain" },
    { id: "active", label: "活跃粉丝", taskType: 1, countKey: "activeFansCount", remainKey: "activeFansRemain" },
    { id: "paid", label: "已购买专栏粉丝", taskType: 2, countKey: "subscribeColumnFansCount", remainKey: "payFansRemain" }
  ];

  function normalizeUsername(value) {
    return String(value || "").replace(/[\u0000-\u001f]/g, "").trim().replace(/^@+/u, "").slice(0, 80);
  }

  function normalizeContent(value) {
    return String(value ?? "").replace(/\r\n?/g, "\n").trim().slice(0, MAX_CONTENT_LENGTH);
  }

  function audienceById(id) {
    return AUDIENCES.find((item) => item.id === id) || AUDIENCES[0];
  }

  function defaultSettings() {
    return {
      enabled: { broadcast: false },
      audience: "all",
      username: DEFAULT_USERNAME,
      content: DEFAULT_CONTENT,
      panelCollapsed: false,
      panelExpanded: false
    };
  }

  function normalizeSettings(raw) {
    const base = defaultSettings();
    const value = raw && typeof raw === "object" ? raw : {};
    return {
      ...value,
      enabled: { broadcast: Boolean(value.enabled?.broadcast) },
      audience: audienceById(value.audience).id,
      username: normalizeUsername(value.username) || base.username,
      content: value.content === undefined ? base.content : normalizeContent(value.content),
      panelCollapsed: Boolean(value.panelCollapsed),
      panelExpanded: Boolean(value.panelExpanded)
    };
  }

  function normalizeState(raw) {
    const value = raw && typeof raw === "object" ? raw : {};
    const task = value.broadcast && typeof value.broadcast === "object" ? value.broadcast : {};
    return {
      broadcast: {
        nextAt: Math.max(0, Number(task.nextAt) || 0),
        lastRunAt: Math.max(0, Number(task.lastRunAt) || 0),
        lastResult: String(task.lastResult || ""),
        lastError: String(task.lastError || ""),
        lastAudience: audienceById(task.lastAudience).id,
        ...(task.history?.days ? { history: task.history } : {}),
        total: Math.max(0, Number(task.total) || 0),
        lastFans: Math.max(0, Number(task.lastFans) || 0),
        lastRemain: task.lastRemain === null || task.lastRemain === undefined || task.lastRemain === ""
          ? null
          : Math.max(0, Number(task.lastRemain) || 0)
      }
    };
  }

  function taskById(id) {
    return TASKS.find((task) => task.id === id) || null;
  }

  function nextDueTask({ settings, state, now = Date.now(), prefer = "" } = {}) {
    const normalized = normalizeSettings(settings);
    const taskState = normalizeState(state);
    const ids = TASKS.map((task) => task.id);
    const isDue = (id) => normalized.enabled[id] && now >= taskState[id].nextAt;
    if (prefer && ids.includes(prefer) && isDue(prefer)) return prefer;
    return ids.find(isDue) || "";
  }

  function fanBroadcastPayload(input) {
    const settings = normalizeSettings(input);
    const audience = audienceById(settings.audience);
    const username = normalizeUsername(input?.username ?? settings.username);
    const content = normalizeContent(input?.content ?? settings.content);
    if (!username) throw new Error("请先填写 CSDN 用户名");
    if (!content) throw new Error("请先填写群发文案");
    return {
      username,
      taskType: audience.taskType,
      channel: 0,
      content,
      type: 0
    };
  }

  function remainingForAudience(reminds, audience) {
    const item = audienceById(audience);
    const raw = reminds?.[item.remainKey];
    if (raw === null || raw === undefined || raw === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.max(0, value) : null;
  }

  function totalRemaining(reminds) {
    if (!reminds || typeof reminds !== "object") return null;
    const values = AUDIENCES.map((item) => remainingForAudience(reminds, item.id)).filter((value) => value !== null);
    return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
  }

  function fansForAudience(counts, audience) {
    const item = audienceById(audience);
    const raw = counts?.[item.countKey];
    const value = Number(raw);
    return Number.isFinite(value) ? Math.max(0, value) : null;
  }

  function taskLabel(id) {
    return taskById(id)?.label || id;
  }

  const api = {
    PLATFORM,
    SETTINGS_KEY,
    STATE_KEY,
    SCHEDULER_KEY,
    API_BASE,
    TASK_ID,
    TASK_NAME,
    DEFAULT_USERNAME,
    DEFAULT_CONTENT,
    MAX_CONTENT_LENGTH,
    TASKS,
    AUDIENCES,
    normalizeUsername,
    normalizeContent,
    audienceById,
    defaultSettings,
    normalizeSettings,
    normalizeState,
    taskById,
    nextDueTask,
    fanBroadcastPayload,
    remainingForAudience,
    totalRemaining,
    fansForAudience,
    taskLabel
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  root.CsdnInteractionCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
