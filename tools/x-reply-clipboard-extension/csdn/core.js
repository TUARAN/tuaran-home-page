(function (root) {
  "use strict";
  const taxonomy = root.InteractionTaxonomy || (typeof require === "function" ? require("../actionTaxonomy.js") : null);

  const PLATFORM = "csdn";
  const SETTINGS_KEY = "csdniaSettings";
  const STATE_KEY = "csdniaState";
  const SCHEDULER_KEY = "csdniaScheduler";
  const API_BASE = "https://msg.csdn.net";
  const TASK_ID = "broadcast";
  const TASK_NAME = "fan-broadcast";
  const ARTICLE_LIKE_TASK = "article-like";
  const ARTICLE_COMMENT_TASK = "article-comment";
  const FOLLOW_TASK = "follow";
  const DEFAULT_CONTENT = `新文两篇，欢迎互三，各位大佬方便的话帮忙投投票
{{文章列表}}

消息是群发的，如有打扰，请各位大佬多见谅。三完之后可以私聊发一个"13" 以免看掉了，这段时间比较忙，之前没回完的后续都会一起回的`;
  const MAX_CONTENT_LENGTH = 300;
  const FEED_URL = "https://blog.csdn.net/";
  const FEED_DAILY_LIMIT = 50;
  const FOLLOW_DAILY_LIMIT = 5;
  const FOLLOW_INTERVAL = 30 * 60 * 1000;
  const RETRY_MS = 15 * 60000;
  const LIMIT_RETRY_MS = 6 * 60 * 60000;
  const PROFILES = {
    slow: [50, 70],
    medium: [25, 35],
    fast: [12, 18],
    turbo: [6, 10]
  };
  const PACE_NAMES = { slow: "慢", medium: "中", fast: "快", turbo: "超快" };

  const TASKS = taxonomy.buildActionTasks("csdn");
  const FEED_TASKS = TASKS.filter((task) => ["like", "comment", "follow"].includes(task.action));
  const FEED_PATHS = {
    [ARTICLE_LIKE_TASK]: FEED_URL,
    [ARTICLE_COMMENT_TASK]: FEED_URL,
    [FOLLOW_TASK]: FEED_URL
  };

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
    const source = String(html || "");
    const links = [];
    const seen = new Set();
    const add = (id) => {
      if (!id) return;
      const url = owner + "/article/details/" + id;
      if (seen.has(url)) return;
      seen.add(url);
      links.push(url);
    };
    const list = source.split(/<div\s+class=["']article-list["'][^>]*>/i)[1]?.split(/<\/main>/i)[0] || "";
    for (const row of list.split(/<div\s+class=["']article-item-box\b/i).slice(1)) {
      const id = row.split(">")[0].match(/\bdata-articleid=["'](\d+)["']/i)?.[1];
      const href = row.match(/<h4\b[^>]*>\s*<a\s+[^>]*?\bhref=["']([^"'?#]+)/i)?.[1];
      const url = owner + "/article/details/" + id;
      if (id && href?.toLowerCase() === url.toLowerCase()) add(id);
    }
    if (links.length) return links;
    // V5 CSDN profile pages render each article as <article class="blog-list-box">.
    const blocks = source.split(/<article\b[^>]*class=["'][^"']*\bblog-list-box\b[^>]*>/i).slice(1);
    for (const block of blocks) {
      const match = block.match(/<a\b[^>]*?\bhref=["'](?:https?:)?\/\/(?:www\.)?blog\.csdn\.net\/([A-Za-z0-9_-]+)\/article\/details\/(\d+)[^"']*["']/i);
      if (match && match[1].toLowerCase() === username.toLowerCase()) add(match[2]);
    }
    if (links.length) return links;
    const linkRe = /<a\b[^>]*?\bhref=["'](?:https?:)?\/\/(?:www\.)?blog\.csdn\.net\/([A-Za-z0-9_-]+)\/article\/details\/(\d+)[^"']*["']/gi;
    for (const match of source.matchAll(linkRe)) {
      if (match[1].toLowerCase() === username.toLowerCase()) add(match[2]);
    }
    return links;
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
      ...taxonomy.scheduleDefaults(TASKS),
      pace: Object.fromEntries(FEED_TASKS.map((task) => [task.id, task.defaultPace || "medium"])),
      audience: "all",
      username: "",
      content: DEFAULT_CONTENT,
      panelCollapsed: false,
      panelExpanded: false
    };
  }

  function normalizePace(value) {
    return PROFILES[value] ? value : "medium";
  }

  function dayKey(now = Date.now()) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  }

  function intervalMs(pace, random = Math.random) {
    const [min, max] = PROFILES[normalizePace(pace)];
    const pick = Math.max(0, Math.min(0.999999, Number(random()) || 0));
    return (min + Math.floor(pick * (max - min + 1))) * 60000;
  }

  function nextFeedAt(settings, task, now = Date.now(), random = Math.random) {
    if (task === FOLLOW_TASK) return now + FOLLOW_INTERVAL;
    return now + intervalMs(normalizeSettings(settings).pace?.[task], random);
  }

  function retryAt(now = Date.now(), code = "") {
    return taxonomy?.retryAt?.(now, code, { retryMs: RETRY_MS, limitRetryMs: LIMIT_RETRY_MS })
      ?? now + (code === "quota" || code === "limited" ? LIMIT_RETRY_MS : RETRY_MS);
  }

  function normalizeSettings(raw, state) {
    const base = defaultSettings();
    const value = raw && typeof raw === "object" ? raw : {};
    const saved = value.content === undefined ? base.content : normalizeContent(value.content);
    // Only migrate the unchanged legacy sample. Never activate new copy on an old schedule.
    const legacy = saved !== base.content && saved.replace(/^1\. https:\/\/blog\.csdn\.net\/[\w-]+\/article\/details\/171943252\n2\. https:\/\/blog\.csdn\.net\/[\w-]+\/article\/details\/171943296$/m, ARTICLE_SLOT) === base.content;
    const schedule = taxonomy.scheduleDefaults(TASKS, value);
    // 成功后防重与总排班独立。旧样例和未绑定过群发账号的设置也须人工重新准备。
    const broadcastNeedsPreparation = Boolean(legacy || !normalizeUsername(value.username) || value.broadcastNeedsPreparation
      || (state?.broadcast?.lastResult === "success" && !state.broadcast.preparedAfterSuccess));
    const pace = Object.fromEntries(FEED_TASKS.map((task) => [task.id, normalizePace(value.pace?.[task.id])]));
    return {
      ...value,
      ...schedule,
      scheduleVersion: 2,
      broadcastNeedsPreparation,
      pace,
      audience: audienceById(value.audience).id,
      username: normalizeUsername(value.username),
      content: legacy ? base.content : saved,
      panelCollapsed: Boolean(value.panelCollapsed),
      panelExpanded: Boolean(value.panelExpanded)
    };
  }

  function normalizeFeedState(raw, taskId = "") {
    const task = raw && typeof raw === "object" ? raw : {};
    const target = String(task.pending?.targetId || "");
    const validTarget = taskId === FOLLOW_TASK ? /^[a-z0-9_-]{1,80}$/i.test(target) : /^\d+$/.test(target);
    const pending = task.pending && typeof task.pending === "object" && validTarget
      ? {
          targetId: target,
          account: normalizeUsername(task.pending.account),
          at: Math.max(0, Number(task.pending.at) || 0)
        }
      : null;
    return {
      needsReview: Boolean(task.needsReview),
      reviewAccount: normalizeUsername(task.reviewAccount),
      nextAt: Math.max(0, Number(task.nextAt) || 0),
      lastRunAt: Math.max(0, Number(task.lastRunAt) || 0),
      lastResult: String(task.lastResult || ""),
      lastError: String(task.lastError || ""),
      lastTarget: String(task.lastTarget || ""),
      ...(task.history?.days ? { history: task.history } : {}),
      total: Math.max(0, Number(task.total) || 0),
      daily: {
        day: /^\d{4}-\d{2}-\d{2}$/.test(String(task.daily?.day || "")) ? String(task.daily.day) : "",
        count: Math.max(0, Number(task.daily?.count) || 0)
      },
      ...(pending ? { pending } : {})
    };
  }

  function normalizeState(raw) {
    const value = raw && typeof raw === "object" ? raw : {};
    const task = value.broadcast && typeof value.broadcast === "object" ? value.broadcast : {};
    const state = {
      broadcast: {
        preparedAfterSuccess: task.preparedAfterSuccess === true,
        reviewAccount: normalizeUsername(task.reviewAccount),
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
    for (const feedTask of FEED_TASKS) state[feedTask.id] = normalizeFeedState(value[feedTask.id], feedTask.id);
    if (value.feedSeen && typeof value.feedSeen === "object") state.feedSeen = value.feedSeen;
    return state;
  }

  function feedTask(id) {
    return FEED_TASKS.find((task) => task.id === id) || null;
  }

  function feedUrlFor(task) {
    return FEED_PATHS[task] || "";
  }

  function dailyLimit(task) {
    const policy = taxonomy?.taskPolicy?.("csdn", task);
    if (policy && (Number.isFinite(policy.dailyLimit) || policy.dailyLimit === Infinity)) return policy.dailyLimit;
    if (task === FOLLOW_TASK) return FOLLOW_DAILY_LIMIT;
    return feedTask(task) ? FEED_DAILY_LIMIT : Infinity;
  }

  function validateTarget(task, account, rawTarget) {
    if (taxonomy?.validateActionTarget) return taxonomy.validateActionTarget(PLATFORM, task, account, rawTarget);
    const target = String(rawTarget || "").trim();
    if (task === FOLLOW_TASK) {
      if (!/^[a-z0-9_-]{1,80}$/i.test(target)) return { ok: false, error: "目标博主无效" };
      if (target.toLowerCase() === String(account || "").toLowerCase()) return { ok: false, error: "不能关注自己" };
    } else if (!/^\d+$/.test(target)) return { ok: false, error: "目标文章无效" };
    return { ok: true, target };
  }

  function dailyCount(task, state, now = Date.now()) {
    const daily = state?.[task]?.daily;
    if (!daily || daily.day !== dayKey(now)) return 0;
    return Math.max(0, Number(daily.count) || 0);
  }

  function shouldRun(task, settings, state, now = Date.now()) {
    const definition = taskById(task);
    if (!definition || !settings?.enabled?.[task]) return false;
    const current = normalizeState(state)[task];
    if (task === TASK_ID && (!settings.username || settings.broadcastNeedsPreparation
      || (current.lastResult === "success" && !current.preparedAfterSuccess))) return false;
    if (current.needsReview || now < current.nextAt) return false;
    if (feedTask(task)) return dailyCount(task, state, now) < dailyLimit(task);
    return true;
  }

  function reviewKey(item) {
    return [item.lastRunAt, item.lastResult, item.total, item.pending?.at, item.pending?.targetId,
      item.needsReview, item.preparedAfterSuccess].join("|");
  }

  function taskById(id) {
    return TASKS.find((task) => task.id === id) || null;
  }

  function nextDueTask({ settings, state, now = Date.now(), prefer = "" } = {}) {
    const normalized = normalizeSettings(settings, state);
    const ids = TASKS.map((task) => task.id);
    if (prefer && ids.includes(prefer) && shouldRun(prefer, normalized, state, now)) return prefer;
    return ids.find((id) => shouldRun(id, normalized, state, now)) || "";
  }

  function fanBroadcastPayload(input, articles = []) {
    const settings = normalizeSettings(input);
    const audience = audienceById(settings.audience);
    const username = normalizeUsername(input?.username ?? settings.username);
    const content = settings.content;
    if (!username) throw new Error("请先填写 CSDN 用户名");
    if (!content) throw new Error("群发文案不可用");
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

  function taskName(id) {
    return taskById(id)?.receipt || TASK_NAME;
  }

  const api = {
    PLATFORM,
    SETTINGS_KEY,
    STATE_KEY,
    SCHEDULER_KEY,
    API_BASE,
    TASK_ID,
    TASK_NAME,
    ARTICLE_LIKE_TASK,
    ARTICLE_COMMENT_TASK,
    FOLLOW_TASK,
    DEFAULT_CONTENT,
    ARTICLE_SLOT,
    FEED_URL,
    FEED_DAILY_LIMIT,
    FOLLOW_DAILY_LIMIT,
    FOLLOW_INTERVAL,
    FEED_TASKS,
    FEED_PATHS,
    PROFILES,
    PACE_NAMES,
    RETRY_MS,
    LIMIT_RETRY_MS,
    blogUrl,
    articleList,
    MAX_CONTENT_LENGTH,
    TASKS,
    AUDIENCES,
    normalizePace,
    dayKey,
    intervalMs,
    nextFeedAt,
    retryAt,
    feedTask,
    feedUrlFor,
    dailyLimit,
    validateTarget,
    dailyCount,
    reviewKey,
    shouldRun,
    taskName,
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
