(function (root) {
  "use strict";

  const PLATFORM = "csdn";
  const SETTINGS_KEY = "csdniaSettings";
  const STATE_KEY = "csdniaState";
  const SCHEDULER_KEY = "csdniaScheduler";
  const API_BASE = "https://msg.csdn.net";
  const TASK_ID = "broadcast";
  const TASK_NAME = "fan-broadcast";
  const DEFAULT_CONTENT = `新文两篇，欢迎互三，各位大佬方便的话帮忙投投票
{{文章列表}}

消息是群发的，如有打扰，请各位大佬多见谅。三完之后可以私聊发一个"13" 以免看掉了，这段时间比较忙，之前没回完的后续都会一起回的`;
  const MAX_CONTENT_LENGTH = 300;

  const TASKS = [
    {
      id: TASK_ID,
      category: "私信",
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

  const ARTICLE_SLOT = "{{文章列表}}";

  function blogUrl(username) {
    if (typeof username !== "string" || !/^[a-z0-9_-]{1,80}$/i.test(username)) throw new Error("无法识别 CSDN 登录用户名");
    return "https://blog.csdn.net/" + username;
  }

  // Only title links in owner list rows. Ignore recommendations, comments and sidebar links.
  function articleList(html, username) {
    const owner = blogUrl(username);
    const list = html.split(/<div\s+class=["']article-list["'][^>]*>/i)[1]?.split(/<\/main>/i)[0] || "";
    const links = new Set();
    for (const row of list.split(/<div\s+class=["']article-item-box\b/i).slice(1)) {
      const id = row.split(">")[0].match(/\bdata-articleid=["'](\d+)["']/i)?.[1];
      const href = row.match(/<h4\b[^>]*>\s*<a\s+[^>]*?\bhref=["']([^"'?#]+)/i)?.[1];
      const url = owner + "/article/details/" + id;
      if (id && href?.toLowerCase() === url.toLowerCase()) links.add(url);
    }
    return [...links];
  }

  function resolveContent(template, articles, username) {
    const prefix = blogUrl(username).toLowerCase() + "/article/details/";
    if (articles.some(url => !url.toLowerCase().startsWith(prefix) || !/^\d+$/.test(url.slice(prefix.length)))) {
      throw new Error("文章作者与绑定账号不一致");
    }
    const direct = template.match(/(?:[\w-]+\.)*blog\.csdn\.net\/[^\s]*?article\/details\/\d+/gi) || [];
    if (direct.some(link => !articles.some(url => url.toLowerCase() === "https://" + link.toLowerCase()))) {
      throw new Error("文案含当前账号列表外的文章，请改用 {{文章列表}}");
    }
    if (!template.includes(ARTICLE_SLOT)) return template;
    if (articles.length < 2) throw new Error("当前账号列表不足两篇可核验文章，未生成群发文案");
    const content = template.replaceAll(ARTICLE_SLOT, articles.slice(0, 2).map((url, i) => (i + 1) + ". " + url).join("\n"));
    if (content.length > MAX_CONTENT_LENGTH) throw new Error("填入文章后超过 300 字，请缩短文案");
    return content;
  }

  function audienceById(id) {
    return AUDIENCES.find((item) => item.id === id) || AUDIENCES[0];
  }

  function defaultSettings() {
    return {
      enabled: { broadcast: true },
      audience: "all",
      username: "",
      content: DEFAULT_CONTENT,
      panelCollapsed: false,
      panelExpanded: false
    };
  }

  function normalizeSettings(raw, state) {
    const base = defaultSettings();
    const value = raw && typeof raw === "object" ? raw : {};
    const saved = value.content === undefined ? base.content : normalizeContent(value.content);
    // Only migrate the unchanged legacy sample. Never activate new copy on an old schedule.
    const legacy = saved !== base.content && saved.replace(/^1\. https:\/\/blog\.csdn\.net\/[\w-]+\/article\/details\/171943252\n2\. https:\/\/blog\.csdn\.net\/[\w-]+\/article\/details\/171943296$/m, ARTICLE_SLOT) === base.content;
    // Earlier builds turned the switch off on every error. Recover only definite pre-submit failures.
    const previous = state?.broadcast;
    const recover = !value.scheduleVersion && value.username && ["failed", "limited"].includes(previous?.lastResult)
      && previous.lastError?.startsWith("未提交：");
    return {
      ...value,
      scheduleVersion: 1,
      enabled: { broadcast: !legacy && (value.enabled?.broadcast !== false || Boolean(recover)) },
      audience: audienceById(value.audience).id,
      username: normalizeUsername(value.username),
      content: legacy ? base.content : saved,
      panelCollapsed: Boolean(value.panelCollapsed),
      panelExpanded: Boolean(value.panelExpanded)
    };
  }

  function normalizeState(raw) {
    const value = raw && typeof raw === "object" ? raw : {};
    const task = value.broadcast && typeof value.broadcast === "object" ? value.broadcast : {};
    return {
      broadcast: {
        needsReview: Boolean(task.needsReview ?? (task.lastResult === "failed" && task.nextAt && !task.lastError?.startsWith("未提交："))),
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
    const normalized = normalizeSettings(settings, state);
    const taskState = normalizeState(state);
    const ids = TASKS.map((task) => task.id);
    const isDue = (id) => normalized.enabled[id] && !taskState[id].needsReview && now >= taskState[id].nextAt;
    if (prefer && ids.includes(prefer) && isDue(prefer)) return prefer;
    return ids.find(isDue) || "";
  }

  function fanBroadcastPayload(input, articles = []) {
    const settings = normalizeSettings(input);
    const audience = audienceById(settings.audience);
    const username = normalizeUsername(input?.username ?? settings.username);
    const content = settings.content;
    if (!username) throw new Error("请先填写 CSDN 用户名");
    if (!content) throw new Error("请先填写群发文案");
    return {
      username,
      taskType: audience.taskType,
      channel: 0,
      content: resolveContent(content, articles, username),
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
    DEFAULT_CONTENT,
    ARTICLE_SLOT,
    blogUrl,
    articleList,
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
