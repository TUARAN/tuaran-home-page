(function (root) {
  "use strict";

  const PLATFORM = "x";
  const STORAGE_KEY = "xrcCommunityReport";
  const DAILY_KEY = "xrcDailyReports";
  const COMMENT_DAILY_CAP_KEY = "xrcCommentDailyCap";
  const COMMENT_DAILY_CAP_MIN = 900;
  const COMMENT_DAILY_CAP_MAX = 1100;
  const POST_DAILY_CAP_KEY = "xrcPostDailyCap";
  const POST_DAILY_CAP_MIN = 20;
  const POST_DAILY_CAP_MAX = 30;
  const COMMUNITY_DAILY_CAP_KEY = "xrcCommunityDailyCap";
  const COMMUNITY_DAILY_CAP_MIN = 10;
  const COMMUNITY_DAILY_CAP_MAX = 20;
  const DAILY_SCHEDULE_KEY = "xrcDailyUploadSchedule";
  const LIMIT_KEY = "xrcLimitObservations";
  const HYPOTHESIS_KEY = "xrcLimitHypotheses";
  const LIMIT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
  const LIMIT_MAX_EVENTS = 6000;
  const EVENT_MESSAGE = "xrc-community-event";
  const HEARTBEAT_MESSAGE = "xrc-community-heartbeat";
  const ALARM_NAME = "xrc-community-heartbeat";
  const STATS_ALARM_NAME = "xrc-community-stats";
  const DAILY_ALARM_NAME = "xrc-daily-upload";
  // Monitor: runtime + remote commands about once a minute.
  // Stats: queued action events + daily counts about once an hour.
  const HEARTBEAT_MIN_INTERVAL_MS = 55 * 1000;
  const HEARTBEAT_ALARM_MINUTES = 1;
  const STATS_MIN_INTERVAL_MS = 60 * 60 * 1000;
  const STATS_ALARM_MINUTES = 60;
  const REPORT_URL = "https://2aran.com/api/community-actions/report";
  // 执行告警（background.js recordExecutionAlert 写入）随心跳上云；ACK 记每条已上报的次数。
  const ALERTS_KEY = "xrcExecutionAlertsV1";
  const ALERTS_ACK_KEY = "xrcExecutionAlertsAckV1";
  const ALERTS_PER_REPORT = 10;
  const REPORT_BODY_BUDGET = 18000;
  const TASKS = new Set([
    "timeline-reply",
    "notification-reply",
    "kol-reply",
    "mutual-unfollow",
    "mutual-follow-back",
    "mutual-target-follow",
    "post-like",
    "reply-like",
    "tweet-post", "article-draft", "site-forward", "community-share",
    "post-prune", "reply-prune"
  ]);
  const RESULTS = new Set(["success", "failed", "skipped", "limited"]);
  const ID_RE = /^[A-Za-z0-9_-]{8,80}$/;
  let chain = Promise.resolve();
  let commandChain = Promise.resolve();
  let scheduledUpload = null;
  let runtimeProvider = null;
  let commandHandler = null;
  let lastHeartbeatAt = 0;
  let lastHeartbeatHandle = "";
  let lastStatsSyncAt = 0;
  const DAILY_TASKS = Object.freeze({
    "timeline-reply": "timelineComments",
    "notification-reply": "notificationComments",
    "kol-reply": "kolComments",
    "post-like": "likes", "reply-like": "likes",
    "mutual-target-follow": "follows", "mutual-search-follow": "follows", "mutual-unfollow": "unfollows", "mutual-unfollow-non-sc": "unfollows",
    "mutual-follow-back": "followBacks", "tweet-post": "posts",
    "post-prune": "prunes", "reply-prune": "replyPrunes", "article-draft": "articleDrafts",
    "site-forward": "siteForwards",
    "community-share": "communityShares"
  });
  const TASK_MODES = Object.freeze({
    "timeline-reply": "timeline", "notification-reply": "notifications", "kol-reply": "kol",
    "post-like": "likes-posts", "reply-like": "likes-replies",
    "mutual-target-follow": "mutual-targetFollow", "mutual-follow-back": "mutual-followBack", "mutual-search-follow": "mutual-searchFollow",
    "mutual-unfollow": "mutual-unfollow", "mutual-unfollow-non-sc": "mutual-unfollowNonSc", "post-prune": "prune-posts", "reply-prune": "prune-replies",
    "article-draft": "article", "site-forward": "site-forward",
    "community-share": "community-share"
  });

  function shanghaiDate(at = Date.now()) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  }

  function emptyCounts() {
    return {
      comments: 0, timelineComments: 0, notificationComments: 0, kolComments: 0,
      likes: 0, follows: 0, unfollows: 0, followBacks: 0, posts: 0, prunes: 0, replyPrunes: 0, articleDrafts: 0, siteForwards: 0, communityShares: 0
    };
  }

  function rollDailyCap(min, max, random = Math.random) {
    const span = max - min + 1;
    const sample = typeof random === "function" ? Number(random()) : Number(random);
    const unit = Number.isFinite(sample) ? Math.min(Math.max(sample, 0), 0.999999999) : 0;
    return min + Math.floor(unit * span);
  }

  function rollCommentDailyCap(random = Math.random) {
    return rollDailyCap(COMMENT_DAILY_CAP_MIN, COMMENT_DAILY_CAP_MAX, random);
  }

  function rollPostDailyCap(random = Math.random) {
    return rollDailyCap(POST_DAILY_CAP_MIN, POST_DAILY_CAP_MAX, random);
  }

  function rollCommunityDailyCap(random = Math.random) {
    return rollDailyCap(COMMUNITY_DAILY_CAP_MIN, COMMUNITY_DAILY_CAP_MAX, random);
  }

  function nextShanghaiMidnight(now = Date.now()) {
    const tomorrow = shanghaiDate(now + 24 * 60 * 60 * 1000);
    const parsed = Date.parse(`${tomorrow}T00:00:00+08:00`);
    return Number.isFinite(parsed) ? parsed : now + 24 * 60 * 60 * 1000;
  }

  function commentCountFromRow(row) {
    const counts = row?.counts && typeof row.counts === "object" ? row.counts : {};
    const split = Math.max(0, Number(counts.timelineComments) || 0)
      + Math.max(0, Number(counts.notificationComments) || 0)
      + Math.max(0, Number(counts.kolComments) || 0);
    return Math.max(split, Math.max(0, Number(counts.comments) || 0));
  }

  function postCountFromRow(row) {
    const counts = row?.counts && typeof row.counts === "object" ? row.counts : {};
    return Math.max(0, Number(counts.posts) || 0)
      + Math.max(0, Number(counts.articleDrafts) || 0)
      + Math.max(0, Number(counts.siteForwards) || 0);
  }

  function communityCountFromRow(row) {
    const counts = row?.counts && typeof row.counts === "object" ? row.counts : {};
    return Math.max(0, Number(counts.communityShares) || 0);
  }

  async function storedDailyBudgetUnlocked({ storageKey, min, max, countFromRow, accountHandle, now = Date.now(), random = Math.random, readOnly = false }) {
    const handle = cleanHandle(accountHandle).toLowerCase();
    const date = shanghaiDate(now);
    const resumeAt = nextShanghaiMidnight(now);
    if (!handle) return { ok: true, reached: false, uncertain: true, date, handle: "", count: 0, cap: 0, resumeAt };
    const chrome = root.chrome;
    if (!chrome?.storage?.local?.get) {
      return { ok: true, reached: true, uncertain: true, date, handle, count: 0, cap: 0, resumeAt: now + 15 * 60 * 1000 };
    }
    const stored = await chrome.storage.local.get([storageKey, DAILY_KEY]);
    const saved = stored?.[storageKey];
    const accounts = saved?.date === date && saved.accounts && typeof saved.accounts === "object" ? { ...saved.accounts } : {};
    let cap = Number(accounts[handle]);
    let rolled = false;
    if (!Number.isInteger(cap) || cap < min || cap > max) {
      if (readOnly) return { ok: true, uncertain: true, reached: false, date, handle, resumeAt };
      cap = rollDailyCap(min, max, random);
      accounts[handle] = cap;
      rolled = true;
    }
    if (rolled || saved?.date !== date) {
      await chrome.storage.local.set({ [storageKey]: { date, accounts } });
    }
    const rows = Array.isArray(stored?.[DAILY_KEY]) ? stored[DAILY_KEY] : [];
    const count = rows
      .filter((row) => row?.date === date && String(row.accountHandle || "").toLowerCase() === handle)
      .reduce((sum, row) => sum + countFromRow(row), 0);
    return { ok: true, reached: count >= cap, uncertain: false, date, handle, count, cap, resumeAt };
  }

  function commentDailyBudgetUnlocked(accountHandle, now = Date.now(), random = Math.random, { readOnly = false } = {}) {
    return storedDailyBudgetUnlocked({
      storageKey: COMMENT_DAILY_CAP_KEY,
      min: COMMENT_DAILY_CAP_MIN,
      max: COMMENT_DAILY_CAP_MAX,
      countFromRow: commentCountFromRow, readOnly,
      accountHandle,
      now,
      random
    });
  }

  function postDailyBudgetUnlocked(accountHandle, now = Date.now(), random = Math.random, { readOnly = false } = {}) {
    return storedDailyBudgetUnlocked({
      storageKey: POST_DAILY_CAP_KEY,
      min: POST_DAILY_CAP_MIN,
      max: POST_DAILY_CAP_MAX,
      countFromRow: postCountFromRow, readOnly,
      accountHandle,
      now,
      random
    });
  }

  function communityDailyBudgetUnlocked(accountHandle, now = Date.now(), random = Math.random, { readOnly = false } = {}) {
    return storedDailyBudgetUnlocked({
      storageKey: COMMUNITY_DAILY_CAP_KEY,
      min: COMMUNITY_DAILY_CAP_MIN,
      max: COMMUNITY_DAILY_CAP_MAX,
      countFromRow: communityCountFromRow, readOnly,
      accountHandle,
      now,
      random
    });
  }

  function commentDailyBudget(accountHandle, now = Date.now(), random = Math.random, options) {
    return enqueue(() => commentDailyBudgetUnlocked(accountHandle, now, random, options));
  }

  function postDailyBudget(accountHandle, now = Date.now(), random = Math.random, options) {
    return enqueue(() => postDailyBudgetUnlocked(accountHandle, now, random, options));
  }

  function communityDailyBudget(accountHandle, now = Date.now(), random = Math.random, options) {
    return enqueue(() => communityDailyBudgetUnlocked(accountHandle, now, random, options));
  }

  function syncCommentTotal(counts) {
    const timeline = Math.max(0, Number(counts.timelineComments) || 0);
    const notifications = Math.max(0, Number(counts.notificationComments) || 0);
    const kol = Math.max(0, Number(counts.kolComments) || 0);
    counts.timelineComments = timeline;
    counts.notificationComments = notifications;
    counts.kolComments = kol;
    counts.comments = timeline + notifications + kol;
    return counts;
  }

  async function dailyReports() {
    const stored = await root.chrome.storage.local.get(DAILY_KEY);
    return Array.isArray(stored?.[DAILY_KEY]) ? stored[DAILY_KEY] : [];
  }

  // Queue only the changed day; receipt uploads never trigger X actions.
  const pendingDailyWrites = new Set();
  function syncWrittenDailyReport(date, handle) {
    const key = `${date}:${handle}`;
    if (pendingDailyWrites.has(key)) return;
    pendingDailyWrites.add(key);
    enqueue(async () => {
      pendingDailyWrites.delete(key);
      const rows = await dailyReports();
      const row = rows.find((item) => item.date === date && item.accountHandle === handle);
      if (row && (!Number(row.uploadedAt) || Number(row.updatedAt) > Number(row.uploadedAt))) {
        await uploadDailyNow(date, handle);
      }
    }).catch(() => { pendingDailyWrites.delete(key); });
  }

  async function recordDailySuccess(event, accountHandle) {
    const metric = DAILY_TASKS[event.task];
    if (event.result !== "success" || !metric) return;
    const date = shanghaiDate(event.occurredAt);
    const handle = cleanHandle(accountHandle).toLowerCase();
    if (!handle) return;
    const rows = await dailyReports();
    let row = rows.find((item) => item.date === date && item.accountHandle === handle);
    if (!row) {
      row = { date, accountHandle: handle, counts: emptyCounts(), eventIds: [], targetKeys: [], updatedAt: 0, uploadedAt: 0 };
      rows.push(row);
    }
    if (!row.counts || typeof row.counts !== "object") row.counts = emptyCounts();
    row.counts = { ...emptyCounts(), ...row.counts };
    if (row.eventIds.includes(event.id)) return;
    const targetId = String(event.targetId || "").trim();
    if (targetId) {
      const targetKey = `${event.task}:${targetId}`;
      row.targetKeys = Array.isArray(row.targetKeys) ? row.targetKeys : [];
      if (row.targetKeys.includes(targetKey)) return;
      row.targetKeys = [...row.targetKeys, targetKey].slice(-500);
    }
    row.counts[metric] = Math.max(0, Number(row.counts[metric]) || 0) + 1;
    if (row.zeroAction) delete row.zeroAction;
    const taskMode = event.task === "tweet-post" ? ({ premium: "poster-premium", x: "poster-x", en: "poster-en", mutual: "poster-mutual" }[event.postKind] || "poster") : TASK_MODES[event.task];
    if (taskMode) {
      row.taskCounts = row.taskCounts && typeof row.taskCounts === "object" ? row.taskCounts : {};
      row.taskCounts[taskMode] = Math.max(0, Number(row.taskCounts[taskMode]) || 0) + 1;
      const occurredAt = Number(event.occurredAt) || Date.now();
      const floor = Date.now() - 3 * 24 * 60 * 60 * 1000;
      row.confirmedTimesByTask = row.confirmedTimesByTask && typeof row.confirmedTimesByTask === "object" ? row.confirmedTimesByTask : {};
      const existing = Array.isArray(row.confirmedTimesByTask[taskMode]) ? row.confirmedTimesByTask[taskMode] : [];
      row.confirmedTimesByTask[taskMode] = [...existing, occurredAt]
        .map((at) => Number(at))
        .filter((at) => Number.isFinite(at) && at >= floor)
        .sort((a, b) => a - b)
        .slice(-80);
    }
    syncCommentTotal(row.counts);
    row.eventIds = [...row.eventIds, event.id].slice(-300);
    row.updatedAt = Math.max(Date.now(), (Number(row.uploadedAt) || 0) + 1);
    const oldest = shanghaiDate(Date.now() - 365 * 24 * 60 * 60 * 1000);
    await root.chrome.storage.local.set({ [DAILY_KEY]: rows.filter((item) => item.date >= oldest).sort((a, b) => b.date.localeCompare(a.date)) });
    syncWrittenDailyReport(date, handle);
  }

  // A day the schedule actually ran still needs a row when nothing was confirmed.
  // Missing rows show up as 未采集; an all-zero row is a zero-action day.
  async function ensureObservedDailyReport(accountHandle, now = Date.now()) {
    const handle = cleanHandle(accountHandle).toLowerCase();
    const date = shanghaiDate(now);
    if (!handle || !/^\d{4}-\d{2}-\d{2}$/u.test(date)) return { ok: false, created: false };
    const rows = await dailyReports();
    const existing = rows.find((item) => item.date === date && String(item.accountHandle || "").toLowerCase() === handle);
    if (existing) {
      syncWrittenDailyReport(date, handle);
      return { ok: true, created: false, date, accountHandle: handle };
    }
    rows.push({
      date,
      accountHandle: handle,
      counts: emptyCounts(),
      eventIds: [],
      targetKeys: [],
      updatedAt: Date.now(),
      uploadedAt: 0,
      zeroAction: true
    });
    const oldest = shanghaiDate(Date.now() - 365 * 24 * 60 * 60 * 1000);
    await root.chrome.storage.local.set({
      [DAILY_KEY]: rows.filter((item) => item.date >= oldest).sort((a, b) => b.date.localeCompare(a.date))
    });
    syncWrittenDailyReport(date, handle);
    return { ok: true, created: true, date, accountHandle: handle };
  }

  async function limitObservations() {
    const stored = await root.chrome.storage.local.get(LIMIT_KEY);
    return Array.isArray(stored?.[LIMIT_KEY]) ? stored[LIMIT_KEY] : [];
  }

  async function limitHypotheses(accountHandle = "") {
    const stored = await root.chrome.storage.local.get(HYPOTHESIS_KEY);
    const handle = cleanHandle(accountHandle).toLowerCase();
    const rows = Array.isArray(stored?.[HYPOTHESIS_KEY]) ? stored[HYPOTHESIS_KEY] : [];
    return rows.filter((row) => !handle || row.accountHandle === handle);
  }

  async function recordLimitHypothesis(accountHandle) {
    const handle = cleanHandle(accountHandle).toLowerCase();
    if (!handle) return;
    const rows = await limitHypotheses();
    const text = "当前样本不足以证明固定每日上限；外部案例显示更高数量也可能成功。1272 条只是本机观察值，继续记录后再验证。";
    const existing = rows.find((row) => row.accountHandle === handle && row.kind === "reply-dynamic-limit");
    if (existing) { existing.text = text; existing.updatedAt = Date.now(); }
    else rows.push({ accountHandle: handle, kind: "reply-dynamic-limit", text, createdAt: Date.now(), updatedAt: Date.now() });
    await root.chrome.storage.local.set({ [HYPOTHESIS_KEY]: rows.slice(-100) });
  }

  async function mergeAccountData(fromHandle, toHandle) {
    const legacyHandle = (value) => cleanHandle(value, { allowPlaceholder: true }).toLowerCase();
    const from = legacyHandle(fromHandle);
    const to = cleanHandle(toHandle).toLowerCase();
    if (!from || !to || from === to) return { ok: true, changed: false, from, to };
    return enqueue(async () => {
      const stored = await root.chrome.storage.local.get([DAILY_KEY, LIMIT_KEY, STORAGE_KEY, HYPOTHESIS_KEY]);
      const daily = Array.isArray(stored?.[DAILY_KEY]) ? stored[DAILY_KEY] : [];
      const mergedDaily = new Map();
      for (const raw of daily) {
        let handle = legacyHandle(raw?.accountHandle) || to;
        if (handle === from) handle = to;
        const row = { ...raw, accountHandle: handle };
        const key = `${row.date || ""}::${row.accountHandle}`;
        const current = mergedDaily.get(key) || { date: row.date, accountHandle: row.accountHandle, counts: emptyCounts(), eventIds: [], updatedAt: 0, uploadedAt: 0 };
        for (const metric of Object.keys(current.counts)) current.counts[metric] = Math.max(0, Number(current.counts[metric]) || 0) + Math.max(0, Number(row.counts?.[metric]) || 0);
        current.taskCounts ||= {};
        for (const [mode, count] of Object.entries(row.taskCounts || {})) current.taskCounts[mode] = Math.max(0, Number(current.taskCounts[mode]) || 0) + Math.max(0, Number(count) || 0);
        current.eventIds = [...new Set([...current.eventIds, ...(Array.isArray(row.eventIds) ? row.eventIds : [])])].slice(-300);
        current.updatedAt = Math.max(Number(current.updatedAt) || 0, Number(row.updatedAt) || 0);
        current.uploadedAt = Math.max(Number(current.uploadedAt) || 0, Number(row.uploadedAt) || 0);
        mergedDaily.set(key, current);
      }
      const limits = Array.isArray(stored?.[LIMIT_KEY]) ? stored[LIMIT_KEY] : [];
      const mergedLimits = limits.map((row) => ({ ...row, accountHandle: legacyHandle(row?.accountHandle) === from ? to : legacyHandle(row?.accountHandle) }));
      const hypotheses = Array.isArray(stored?.[HYPOTHESIS_KEY]) ? stored[HYPOTHESIS_KEY] : [];
      const mergedHypotheses = hypotheses.map((row) => ({ ...row, accountHandle: legacyHandle(row?.accountHandle) === from ? to : legacyHandle(row?.accountHandle) }));
      const config = stored?.[STORAGE_KEY] && typeof stored[STORAGE_KEY] === "object" ? { ...stored[STORAGE_KEY] } : null;
      const configWasFrom = Boolean(config && legacyHandle(config.accountHandle) === from);
      if (config) {
        if (legacyHandle(config.accountHandle) === from) config.accountHandle = to;
        config.queue = Array.isArray(config.queue) ? config.queue.map((event) => ({ ...event, accountHandle: legacyHandle(event?.accountHandle) === from ? to : event.accountHandle })) : [];
      }
      await root.chrome.storage.local.set({
        [DAILY_KEY]: [...mergedDaily.values()].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))),
        [LIMIT_KEY]: mergedLimits,
        [HYPOTHESIS_KEY]: mergedHypotheses,
        ...(config ? { [STORAGE_KEY]: config } : {})
      });
      const changed = daily.some((row) => legacyHandle(row?.accountHandle) === from)
        || limits.some((row) => legacyHandle(row?.accountHandle) === from)
        || configWasFrom
        || (config?.queue || []).some((event, index) => legacyHandle(stored?.[STORAGE_KEY]?.queue?.[index]?.accountHandle) === from);
      return { ok: true, changed, from, to };
    });
  }

  async function recordLimitObservation(event, accountHandle) {
    if (!DAILY_TASKS[event.task] || !["success", "limited"].includes(event.result)) return;
    const rows = await limitObservations();
    if (rows.some((row) => row.id === event.id)) return;
    const at = Number(event.occurredAt) || Date.now();
    rows.push({ id: event.id, at, accountHandle: cleanHandle(accountHandle).toLowerCase(), task: event.task, result: event.result, errorCode: event.result === "limited" ? event.errorCode : "" });
    const cutoff = Date.now() - LIMIT_RETENTION_MS;
    await root.chrome.storage.local.set({ [LIMIT_KEY]: rows.filter((row) => row.at >= cutoff).slice(-LIMIT_MAX_EVENTS) });
    if (event.task === "timeline-reply" || event.task === "notification-reply") await recordLimitHypothesis(accountHandle);
  }

  function limitGroup(task) {
    if (["timeline-reply", "notification-reply"].includes(task)) return "reply";
    if (["post-like", "reply-like"].includes(task)) return "like";
    if (["mutual-target-follow", "mutual-follow-back"].includes(task)) return "follow";
    return task === "mutual-unfollow" ? "unfollow" : "";
  }

  function analyzeLimitObservations(rows, accountHandle = "") {
    const handle = cleanHandle(accountHandle).toLowerCase();
    const events = rows.filter((row) => (!handle || row.accountHandle === handle) && limitGroup(row.task))
      .sort((a, b) => a.at - b.at);
    const limits = events.filter((row) => row.result === "limited").slice(-30).map((row) => {
      const group = limitGroup(row.task);
      const prior = events.filter((item) => item.accountHandle === row.accountHandle && limitGroup(item.task) === group && item.result === "success" && item.at < row.at);
      const count = (ms) => prior.filter((item) => item.at >= row.at - ms).length;
      const last = prior.at(-1);
      const recent = prior.slice(-11);
      const gaps = recent.slice(1).map((item, index) => item.at - recent[index].at).sort((a, b) => a - b);
      return { at: row.at, accountHandle: row.accountHandle, task: row.task, group, errorCode: row.errorCode,
        lastGapMs: last ? row.at - last.at : null,
        recentMedianGapMs: gaps.length ? gaps[Math.floor(gaps.length / 2)] : null,
        in10m: count(10 * 60 * 1000), in30m: count(30 * 60 * 1000), in1h: count(60 * 60 * 1000), in24h: count(24 * 60 * 60 * 1000) };
    });
    return { events: events.length, limits: limits.slice(-30).reverse(), replySamples: limits.filter((row) => row.group === "reply") };
  }

  function createId() {
    if (root.crypto?.randomUUID) return root.crypto.randomUUID();
    return `evt-${Date.now()}-${Math.random().toString(16).slice(2, 12)}`;
  }

  function cleanHandle(value, { allowPlaceholder = false } = {}) {
    const handle = String(value || "").replace(/[\u0000-\u001f]/g, "").trim().replace(/^@+/u, "").replace(/\s+/g, "").slice(0, 40);
    if (handle.toLowerCase() === "default") return allowPlaceholder ? "default" : "";
    return handle;
  }

  function cleanCode(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
  }

  function normalizeEvent(raw) {
    const task = String(raw?.task || "");
    const result = String(raw?.result || "");
    if (!TASKS.has(task) || !RESULTS.has(result)) return null;
    const suppliedId = String(raw?.id || "");
    return {
      id: ID_RE.test(suppliedId) ? suppliedId : createId(),
      task,
      result,
      context: raw?.context && /^[a-f0-9]{64}$/.test(raw.context.promptHash || "") && /^[a-f0-9]{64}$/.test(raw.context.bodyHash || "") ? {
        experimentId: String(raw.context.experimentId || "").slice(0, 64), variant: String(raw.context.variant || "").slice(0, 1),
        market: raw.context.market === "en" ? "en" : "zh", source: String(raw.context.source || "").slice(0, 32),
        promptHash: raw.context.promptHash, bodyHash: raw.context.bodyHash
      } : null,
      postKind: task === "tweet-post" && ["premium", "x", "en", "mutual"].includes(raw?.postKind) ? raw.postKind : "normal",
      targetId: String(raw?.targetId || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80),
      // #939：成功评论带回自己那条评论的 id，站点据此回查被回复率。
      resultId: result === "success" && /^\d{5,25}$/.test(String(raw?.resultId || "")) ? String(raw.resultId) : "",
      accountHandle: cleanHandle(raw?.accountHandle),
      errorCode: cleanCode(raw?.errorCode),
      occurredAt: Date.now()
    };
  }

  async function storageGet() {
    const chrome = root.chrome;
    if (!chrome?.storage?.local) return {};
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    const config = stored?.[STORAGE_KEY];
    return config && typeof config === "object" ? config : {};
  }

  async function storageSet(config) {
    const chrome = root.chrome;
    if (!chrome?.storage?.local) return;
    await chrome.storage.local.set({ [STORAGE_KEY]: config });
  }

  async function ensureConfig() {
    const stored = await storageGet();
    const deviceId = ID_RE.test(String(stored.deviceId || "")) ? String(stored.deviceId) : createId();
    const config = {
      secret: String(stored.secret || "").trim(),
      deviceId,
      accountHandle: cleanHandle(stored.accountHandle),
      queue: Array.isArray(stored.queue) ? stored.queue.slice(-1000) : []
    };
    if (deviceId !== stored.deviceId || !Array.isArray(stored.queue)) await storageSet(config);
    return config;
  }

  function enqueue(work) {
    const run = chain.then(work);
    chain = run.catch(() => {});
    return run;
  }

  async function pendingExecutionAlerts() {
    const chrome = root.chrome;
    if (!chrome?.storage?.local) return [];
    try {
      const stored = await chrome.storage.local.get([ALERTS_KEY, ALERTS_ACK_KEY]);
      const alerts = Array.isArray(stored?.[ALERTS_KEY]) ? stored[ALERTS_KEY] : [];
      const ack = stored?.[ALERTS_ACK_KEY] && typeof stored[ALERTS_ACK_KEY] === "object" ? stored[ALERTS_ACK_KEY] : {};
      return alerts
        .filter((alert) => ID_RE.test(String(alert?.id || "")) && (Number(ack[alert.id]) || 0) < (Number(alert.count) || 1))
        // 最旧的先补传，刷屏的同一条不会一直挤掉别的。
        .sort((a, b) => (Number(a.occurredAt) || 0) - (Number(b.occurredAt) || 0))
        .slice(0, ALERTS_PER_REPORT)
        .map((alert) => ({
          id: alert.id, occurredAt: Number(alert.occurredAt) || 0, task: String(alert.task || ""),
          kind: String(alert.kind || ""), message: String(alert.message || "").slice(0, 240),
          attempts: Number(alert.attempts) || 0, count: Number(alert.count) || 1,
          accountHandle: cleanHandle(alert.accountHandle)
        }));
    } catch (error) {
      return [];
    }
  }

  async function ackExecutionAlerts(sent) {
    const chrome = root.chrome;
    if (!sent?.length || !chrome?.storage?.local) return;
    try {
      const stored = await chrome.storage.local.get([ALERTS_KEY, ALERTS_ACK_KEY]);
      const alive = new Set((Array.isArray(stored?.[ALERTS_KEY]) ? stored[ALERTS_KEY] : []).map((alert) => alert?.id));
      const previous = stored?.[ALERTS_ACK_KEY] && typeof stored[ALERTS_ACK_KEY] === "object" ? stored[ALERTS_ACK_KEY] : {};
      const next = {};
      for (const [id, count] of Object.entries(previous)) if (alive.has(id)) next[id] = count;
      for (const alert of sent) next[alert.id] = Math.max(Number(next[alert.id]) || 0, alert.count);
      await chrome.storage.local.set({ [ALERTS_ACK_KEY]: next });
    } catch (error) {}
  }

  // #939 动作效果回查的暂存区，只在后台 service worker 里有（outcomeStore.js 由 importScripts 载入）。
  let outcomeStoreInstance = null;
  function outcomeStore() {
    if (!outcomeStoreInstance && typeof root.XrcOutcomeStore?.createOutcomeStore === "function" && root.chrome?.storage?.local) {
      outcomeStoreInstance = root.XrcOutcomeStore.createOutcomeStore(root.chrome.storage.local);
    }
    return outcomeStoreInstance;
  }

  async function postPayload(extra = {}) {
    const config = await ensureConfig();
    if (!config.secret) return { ok: true, skipped: true, config };
    const version = root.chrome?.runtime?.getManifest?.().version || "";
    let runtime = null;
    try { runtime = await runtimeProvider?.(); } catch (error) {}
    const base = {
      deviceId: config.deviceId,
      platform: PLATFORM,
      extensionVersion: version,
      accountHandle: extra.accountHandle || config.accountHandle,
      ...(extra.accountProfile ? { accountProfile: extra.accountProfile } : {}),
      ...(Object.prototype.hasOwnProperty.call(extra, "attention") ? { attention: String(extra.attention || "") } : {}),
      events: (Array.isArray(extra.events) ? extra.events : config.queue)
        .filter(e => !(e.task === "tweet-post" && e.result === "failed" && e.errorCode === "send-unconfirmed"))
        .slice(0, 40),
      ...(runtime ? { runtime } : {}),
      ...(Array.isArray(extra.commandResults) ? { commandResults: extra.commandResults } : {})
    };
    const pool = await root.XrcTaskPool?.heartbeatReport?.(PLATFORM, base.accountHandle);
    if (pool && JSON.stringify({ ...base, pool }).length <= REPORT_BODY_BUDGET) base.pool = pool;
    let alerts = await pendingExecutionAlerts();
    let body = JSON.stringify(alerts.length ? { ...base, alerts } : base);
    // 站点单次回执上限 20000 字符；超了就这次不带告警，心跳和回执优先。
    if (alerts.length && body.length > REPORT_BODY_BUDGET) {
      alerts = [];
      body = JSON.stringify(base);
    }
    // Context hashes make each event larger. Fit batches and acknowledge only sent IDs.
    while (body.length > REPORT_BODY_BUDGET && base.events.length) {
      base.events = base.events.slice(0, -1);
      body = JSON.stringify(alerts.length ? { ...base, alerts } : base);
    }
    // 动作效果读数排在告警之后：超长时先减半，仍超就这次不带。
    let outcomes = null;
    const store = outcomeStore();
    if (store && config.accountHandle) {
      for (const scale of [1, 0.5, 0.25]) {
        let pending = null;
        try { pending = await store.pendingOutcomes(config.accountHandle, { scale }); } catch (error) { pending = null; }
        if (!pending) break;
        const withOutcomes = JSON.stringify({ ...JSON.parse(body), outcomes: store.wireOutcomes(pending) });
        if (withOutcomes.length <= REPORT_BODY_BUDGET) {
          outcomes = pending;
          body = withOutcomes;
          break;
        }
      }
    }
    let response;
    try {
      response = await fetch(REPORT_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-community-action-secret": config.secret
        },
        body
      });
    } catch (error) {
      return { ok: false, error: "network", config };
    }
    if (!response.ok) return { ok: false, error: `HTTP_${response.status}`, config };
    const payload = typeof response.json === "function" ? await response.json().catch(() => ({})) : {};
    // 旧站点不认 alerts 字段，不回 alertsSaved；此时不记 ACK，站点更新后自动补传。
    if (alerts.length && payload?.alertsSaved === true) await ackExecutionAlerts(alerts);
    // 旧站点或 0159 未执行时没有 outcomesSaved，读数留在本地下次重传。
    if (outcomes && payload?.outcomesSaved === true) await store.ackOutcomes(outcomes).catch(() => {});
    return { ok: true, sentEventIds: base.events.map(event => event.id), config, payload, commands: Array.isArray(payload?.commands) ? payload.commands : [] };
  }

  // Remote commands can read budgets through enqueue(). Finish the storage
  // operation first, then run command batches in order on their own queue.
  async function enqueuePoll(work) {
    const result = await enqueue(work);
    if (result?.ok && result.commands?.length) {
      const run = commandChain.then(() => handleRemoteCommands(result.commands));
      commandChain = run.catch(() => {});
      await run;
    }
    return result;
  }

  async function handleRemoteCommands(commands) {
    if (!commands?.length || typeof commandHandler !== "function") return;
    let results = [];
    try { results = await commandHandler(commands); } catch (error) { results = []; }
    if (Array.isArray(results) && results.length) {
      await enqueue(() => postPayload({ events: [], commandResults: results.slice(0, 20) })).catch(() => {});
    }
  }

  function normalizeAccountProfile(raw) {
    if (!raw || typeof raw !== "object") return null;
    const count = (value) => value === null || value === undefined || value === "" ? null : (Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : null);
    const displayName = String(raw.displayName || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);
    const profileUrl = String(raw.profileUrl || "").trim().slice(0, 300);
    const avatarUrl = String(raw.avatarUrl || "").trim().slice(0, 500);
    const bio = String(raw.bio || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 160);
    const followers = count(raw.followers);
    const following = count(raw.following);
    if (!displayName && !bio && !/^https?:\/\//i.test(avatarUrl) && followers === null && following === null) return null;
    const profile = { displayName, profileUrl: /^https?:\/\//i.test(profileUrl) ? profileUrl : "", avatarUrl: /^https?:\/\//i.test(avatarUrl) ? avatarUrl : "", bio, followers, following };
    if (followers !== null && raw.followersApproximate === true) profile.followersApproximate = true;
    if (following !== null && raw.followingApproximate === true) profile.followingApproximate = true;
    return profile;
  }

  async function reportAccountProfile(accountHandle, profile) {
    const handle = String(accountHandle || "").replace(/^@+/u, "").trim().slice(0, 40);
    const normalized = normalizeAccountProfile(profile);
    if (!handle || !normalized) return { ok: false, skipped: true };
    const key = "xrcAccountProfileSyncV1";
    const chrome = root.chrome;
    const now = Date.now();
    let state = {};
    try { state = (await chrome?.storage?.local?.get(key))?.[key] || {}; } catch (error) { state = {}; }
    if (state[handle.toLowerCase()] && now - Number(state[handle.toLowerCase()]) < 24 * 60 * 60 * 1000) {
      return { ok: true, skipped: true };
    }
    const posted = await postPayload({ events: [], accountHandle: handle, accountProfile: normalized });
    if (posted.ok && !posted.skipped) {
      try {
        const latest = (await chrome?.storage?.local?.get(key))?.[key] || {};
        await chrome?.storage?.local?.set({ [key]: { ...latest, [handle.toLowerCase()]: now } });
      } catch (error) {}
    }
    return posted;
  }

  /** Monitor-only POST: runtime + command poll, do not flush action queue. */
  async function postMonitorOnly(extra = {}) {
    const posted = await postPayload({ events: [], ...extra });
    if (!posted.ok || posted.skipped) return posted;
    return { ok: true, commands: posted.commands, mode: "monitor" };
  }

  /** Flush queued action events (and optionally keep runtime). */
  async function postCurrent() {
    const posted = await postPayload();
    if (!posted.ok) return posted;
    if (posted.skipped) return posted;
    const sent = new Set(posted.sentEventIds || []);
    posted.config.queue = posted.config.queue.filter(event => !sent.has(event.id));
    await storageSet(posted.config);
    return { ok: true, commands: posted.commands, mode: "stats" };
  }

  function report(event) {
    const payload = normalizeEvent(event);
    const chrome = root.chrome;
    if (!payload || !chrome?.runtime?.sendMessage) return;
    try {
      chrome.runtime.sendMessage({ type: EVENT_MESSAGE, event: payload }, () => {
        void chrome.runtime.lastError;
      });
    } catch (error) {}
  }

  function heartbeat(accountHandle, options = {}) {
    const chrome = root.chrome;
    if (!chrome?.runtime?.sendMessage) return;
    try {
      chrome.runtime.sendMessage({
        type: HEARTBEAT_MESSAGE,
        accountHandle: cleanHandle(accountHandle),
        force: Boolean(options.force)
      }, () => {
        void chrome.runtime.lastError;
      });
    } catch (error) {}
  }

  function accept(event) {
    const payload = normalizeEvent(event);
    if (!payload) return Promise.resolve({ ok: false, error: "invalid" });
    // Queue locally; hourly stats sync (or manual sync) uploads counts. Monitor uses a separate minute beat.
    return enqueue(async () => {
      const config = await ensureConfig();
      if (payload.accountHandle) config.accountHandle = payload.accountHandle;
      await recordDailySuccess(payload, payload.accountHandle);
      await recordLimitObservation(payload, payload.accountHandle);
      if (payload.resultId) {
        await outcomeStore()?.rememberResult(payload).catch(() => {});
      }
      config.queue = [...config.queue, payload].slice(-1000);
      await storageSet(config);
      return { ok: true, queued: true, queueSize: config.queue.length };
    });
  }

  // Only called by the worker after a published status has been matched to
  // the saved submission. A worker restart must never count a status twice.
  function acceptVerifiedPost({ statusId, occurredAt, postKind, accountHandle, priorId }) {
    const payload = normalizeEvent({ id: "x-post-" + statusId, task: "tweet-post", result: "success",
      accountHandle, postKind, targetId: statusId, resultId: statusId });
    payload.occurredAt = occurredAt;
    return enqueue(async () => {
      const config = await ensureConfig();
      if (!payload.accountHandle || (config.accountHandle &&
          config.accountHandle.toLowerCase() !== payload.accountHandle.toLowerCase())) return false;
      config.accountHandle = payload.accountHandle;
      await recordDailySuccess(payload, payload.accountHandle);
      // Older clients queued an unconfirmed attempt as failed. Replace only
      // that exact unsent item, never an acknowledged or unrelated event.
      config.queue = config.queue.filter(e => !(priorId && e.id === priorId && e.errorCode === "send-unconfirmed"
        && e.result === "failed" && e.task === payload.task && e.postKind === postKind
        && cleanHandle(e.accountHandle).toLowerCase() === payload.accountHandle.toLowerCase()));
      if (!config.queue.some(e => e.id === payload.id)) config.queue.push(payload);
      await storageSet(config);
      return true;
    });
  }

  async function uploadDailyNow(date, accountHandle) {
      const config = await ensureConfig();
      if (!config.secret) return { ok: false, error: "请先在设置里填写社区回执密钥" };
      const handle = cleanHandle(accountHandle).toLowerCase();
      if (!handle) return { ok: false, error: "账号未识别，跳过上传" };
      const rows = await dailyReports();
      const row = rows.find((item) => item.date === date && String(item.accountHandle || "").toLowerCase() === handle);
      if (!row) return { ok: false, error: "这一天没有本地报告" };
      let response;
      try {
        response = await fetch(REPORT_URL, {
          method: "POST",
          headers: { "content-type": "application/json", "x-community-action-secret": config.secret },
          body: JSON.stringify({
            deviceId: config.deviceId, platform: PLATFORM,
            extensionVersion: root.chrome?.runtime?.getManifest?.().version || "",
            accountHandle: row.accountHandle,
            dailyReport: { date: row.date, accountHandle: row.accountHandle, counts: row.counts }
          })
        });
      } catch (error) { return { ok: false, error: "网络不可用，报告仍保存在本地" }; }
      if (!response.ok) return { ok: false, error: `上传失败（HTTP ${response.status}）` };
      const result = await response.json().catch(() => null);
      if (result?.dailyReportSaved !== true) return { ok: false, error: "后台尚未支持每日报告，请先更新站点" };
      row.uploadedAt = Date.now();
      await root.chrome.storage.local.set({ [DAILY_KEY]: rows });
      return { ok: true, uploadedAt: row.uploadedAt };
  }

  function uploadDaily(date, accountHandle) {
    return enqueue(() => uploadDailyNow(date, accountHandle));
  }

  function dirtyDailyRows({ includeToday = true, beforeDate = shanghaiDate() } = {}) {
    return dailyReports().then((rows) => rows
      .filter((row) => {
        if (!/^\d{4}-\d{2}-\d{2}$/u.test(row?.date || "")) return false;
        if (!cleanHandle(row?.accountHandle)) return false;
        const dirty = !Number(row.uploadedAt) || Number(row.updatedAt) > Number(row.uploadedAt);
        if (!dirty) return false;
        if (includeToday && row.date === beforeDate) return true;
        return row.date < beforeDate;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.accountHandle || "").localeCompare(String(b.accountHandle || ""))));
  }

  function uploadPendingDailyReports(beforeDate = shanghaiDate(), { includeToday = false } = {}) {
    return enqueue(async () => {
      const rows = await dirtyDailyRows({ includeToday, beforeDate });
      let uploaded = 0;
      for (const row of rows) {
        const result = await uploadDailyNow(row.date, row.accountHandle);
        if (!result.ok) return { ok: false, uploaded, pending: rows.length - uploaded, error: result.error, failedDate: row.date };
        uploaded += 1;
      }
      return { ok: true, uploaded, pending: 0 };
    });
  }

  async function syncDailyReportsQuietly({ includeToday = true, limit = 3 } = {}) {
    const config = await ensureConfig();
    if (!config.secret) return { ok: true, skipped: true, uploaded: 0 };
    const rows = (await dirtyDailyRows({ includeToday })).slice(0, Math.max(1, Number(limit) || 3));
    let uploaded = 0;
    for (const row of rows) {
      const result = await uploadDailyNow(row.date, row.accountHandle);
      if (!result.ok) return { ok: false, uploaded, error: result.error, failedDate: row.date };
      uploaded += 1;
    }
    return { ok: true, uploaded, pending: Math.max(0, (await dirtyDailyRows({ includeToday })).length) };
  }

  function tomorrowShanghaiNine(now = Date.now()) {
    return Date.parse(`${shanghaiDate(now + 24 * 60 * 60 * 1000)}T01:00:00Z`);
  }

  async function dailyUploadSchedule() {
    const saved = await root.chrome.storage.local.get(DAILY_SCHEDULE_KEY);
    return saved?.[DAILY_SCHEDULE_KEY] || null;
  }

  async function runScheduledDailyUpload() {
    if (scheduledUpload) return scheduledUpload;
    scheduledUpload = (async () => {
      const result = await uploadPendingDailyReports(shanghaiDate(), { includeToday: true });
      const nextRunAt = result.ok ? tomorrowShanghaiNine() : Date.now() + 15 * 60 * 1000;
      const schedule = { nextRunAt, lastAttemptAt: Date.now(), lastResult: result };
      await root.chrome.storage.local.set({ [DAILY_SCHEDULE_KEY]: schedule });
      await root.chrome.alarms.create(DAILY_ALARM_NAME, { when: nextRunAt });
      return { ...result, schedule };
    })().finally(() => { scheduledUpload = null; });
    return scheduledUpload;
  }

  async function installDailyUploadSchedule() {
    const schedule = await dailyUploadSchedule();
    if (!Number.isFinite(Number(schedule?.nextRunAt))) {
      const nextRunAt = tomorrowShanghaiNine();
      await root.chrome.storage.local.set({ [DAILY_SCHEDULE_KEY]: { nextRunAt } });
      await root.chrome.alarms.create(DAILY_ALARM_NAME, { when: nextRunAt });
      return runScheduledDailyUpload();
    }
    if (Number(schedule.nextRunAt) <= Date.now()) return runScheduledDailyUpload();
    await root.chrome.alarms.create(DAILY_ALARM_NAME, { when: Number(schedule.nextRunAt) });
    return { ok: true, schedule };
  }

  async function readOutcomes(accountHandle) {
    const config = await ensureConfig();
    const handle = cleanHandle(accountHandle).toLowerCase();
    if (!handle || !config.secret) return { ok: false, unavailable: true, error: "效果数据尚未连接" };
    try {
      const response = await fetch(REPORT_URL, {
        method: "POST", headers: { "content-type": "application/json", "x-community-action-secret": config.secret },
        body: JSON.stringify({ action: "outcomes", accountHandle: handle, deviceId: config.deviceId }),
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) return { ok: false, unavailable: true, error: `效果读取失败（${response.status}）` };
      const data = await response.json();
      return data.account === handle ? data : { ok: false, unavailable: true, error: "效果账号不匹配" };
    } catch { return { ok: false, unavailable: true, error: "效果数据暂时无法读取" }; }
  }

  function pullRemoteData(accountHandle) {
    return enqueue(async () => {
      const config = await ensureConfig();
      const handle = cleanHandle(accountHandle || config.accountHandle).toLowerCase();
      if (!config.secret) return { ok: false, error: "请先在设置里填写社区回执密钥" };
      if (!handle) return { ok: false, error: "未识别当前 X 账号" };
      const fetchRemote = async (remoteHandle) => {
        const response = await fetch(`${REPORT_URL}?accountHandle=${encodeURIComponent(remoteHandle)}`, { headers: { "x-community-action-secret": config.secret } });
        if (!response.ok) return { ok: false, error: `读取失败（HTTP ${response.status}）` };
        return response.json().catch(() => null);
      };
      let remote;
      try { remote = await fetchRemote(handle); }
      catch (error) { return { ok: false, error: "网络不可用，无法读取站长后台" }; }
      if (remote?.error === "读取失败（HTTP 405）") {
        try {
          const response = await fetch(REPORT_URL, {
            method: "POST",
            headers: { "content-type": "application/json", "x-community-action-secret": config.secret },
            body: JSON.stringify({ action: "pull", accountHandle: handle })
          });
          remote = response.ok ? await response.json().catch(() => null) : { ok: false, error: `读取失败（HTTP ${response.status}）` };
        } catch (error) {
          return { ok: false, error: "同步云端接口尚未更新，请先部署站点后台" };
        }
      }
      if (!remote?.ok) return { ok: false, error: remote?.error || "站长后台未返回历史数据" };
      let fallbackUsed = false;
      if (!remote.dailyReports?.length && !remote.events?.length && handle !== "default") {
        try {
          const legacy = await fetchRemote("default");
          if (legacy?.ok && (legacy.dailyReports?.length || legacy.events?.length)) {
            remote = legacy;
            fallbackUsed = true;
          }
        } catch (error) {}
      }
      const local = await dailyReports();
      const merged = new Map(local.map((row) => [`${row.date}::${row.accountHandle}`, { ...row, counts: { ...emptyCounts(), ...(row.counts || {}) } }]));
      for (const row of Array.isArray(remote.dailyReports) ? remote.dailyReports : []) {
        const key = `${row.date}::${handle}`;
        const current = merged.get(key) || { date: row.date, accountHandle: handle, counts: emptyCounts(), eventIds: [], updatedAt: 0, uploadedAt: 0 };
        for (const metric of Object.keys(current.counts)) current.counts[metric] = Math.max(Number(current.counts[metric]) || 0, Number(row.counts?.[metric]) || 0);
        current.taskCounts ||= {};
        for (const [mode, count] of Object.entries(row.taskCounts || {})) current.taskCounts[mode] = Math.max(Number(current.taskCounts[mode]) || 0, Number(count) || 0);
        current.updatedAt = Math.max(Number(current.updatedAt) || 0, Number(row.updatedAt) || 0);
        current.uploadedAt = Math.max(Number(current.uploadedAt) || 0, Number(row.uploadedAt) || 0);
        merged.set(key, current);
      }
      await root.chrome.storage.local.set({ [DAILY_KEY]: [...merged.values()].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))) });
      for (const event of Array.isArray(remote.events) ? remote.events : []) await recordLimitObservation(event, handle);
      return { ok: true, reports: Array.isArray(remote.dailyReports) ? remote.dailyReports.length : 0, events: Array.isArray(remote.events) ? remote.events.length : 0, fallbackUsed };
    });
  }

  // A stored handle identifies past reports, not a live browser session.
  // null means no page answered (the scheduler may need to reopen it).
  // An empty string means the page answered without a signed-in identity.
  function xPathAttention(url) {
    try {
      const pathname = new URL(String(url || "")).pathname.toLowerCase();
      if (pathname.startsWith("/account/access")) return "account-access";
      if (pathname === "/login" || pathname.startsWith("/login/") || pathname.startsWith("/i/flow/login")) return "login";
    } catch (error) {}
    return "";
  }

  async function pageAttention() {
    const tabs = root.chrome?.tabs;
    if (!tabs?.query) return "";
    try {
      const pages = await tabs.query({ url: ["https://x.com/*", "https://twitter.com/*"] });
      const page = (pages || []).filter(tab => !tab.discarded && tab.id)
        .sort((a, b) => Number(b.active) - Number(a.active) || (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
      return xPathAttention(page?.url);
    } catch (error) { return ""; }
  }

  async function sessionHandle(accountHandle, { tabId } = {}) {
    if (accountHandle !== undefined) return cleanHandle(accountHandle);
    const tabs = root.chrome?.tabs;
    if (!tabs?.query || !tabs.sendMessage) return null;
    try {
      const pages = await tabs.query({ url: ["https://x.com/*", "https://twitter.com/*"] });
      const available = pages.filter(tab => !tab.discarded && !tab.frozen && tab.id && (!tabId || tab.id === tabId))
        .sort((a, b) => Number(b.active) - Number(a.active) || (b.lastAccessed || 0) - (a.lastAccessed || 0));
      // A stale content script can fail to reply. Only use a second live tab
      // on transport failure, never after a logout, challenge or wrong login.
      for (const page of available.slice(0, 2)) {
        if (/^https:\/\/(?:x|twitter)\.com\/(?:account\/access|login|i\/flow\/login)\b/i.test(page.url || "")) return "";
        let timer;
        try {
          const reply = tabs.sendMessage(page.id, { type: "xrc-session-account" });
          const live = typeof root.setTimeout === "function" ? await Promise.race([
            reply, new Promise(resolve => { timer = root.setTimeout(() => resolve(null), 1500); })
          ]) : await reply;
          if (typeof live?.accountHandle === "string") return cleanHandle(live.accountHandle);
        } catch { /* stale listener */ }
        finally { if (timer) root.clearTimeout?.(timer); }
      }
      return null;
    } catch { return null; }
  }

  async function heartbeatFromBackground(accountHandle, options = {}) {
    const attention = await pageAttention();
    let handle = await sessionHandle(accountHandle);
    if (!handle && attention) {
      try {
        const stored = await root.chrome.storage.local.get(["xrcTaskSchedule", "xrcCommunityReport"]);
        handle = cleanHandle(stored?.xrcTaskSchedule?.accountHandle || stored?.xrcCommunityReport?.accountHandle || "");
      } catch (error) { handle = ""; }
    }
    if (!handle) return { ok: true, skipped: true, mode: "monitor" };
    const force = Boolean(options?.force);
    const now = Date.now();
    if (!force && now - lastHeartbeatAt < HEARTBEAT_MIN_INTERVAL_MS && (!handle || handle === lastHeartbeatHandle)) {
      return Promise.resolve({ ok: true, skipped: true, mode: "monitor" });
    }
    lastHeartbeatAt = now;
    if (handle) lastHeartbeatHandle = handle;
    return enqueuePoll(async () => {
      const config = await ensureConfig();
      if (handle) config.accountHandle = handle;
      await storageSet(config);
      // Monitoring continues while the flow is paused. Record observation independently
      // of task progress so an enabled schedule has an explicit zero-action day.
      const stored = await root.chrome.storage.local.get("xrcTaskSchedule");
      const schedule = stored?.xrcTaskSchedule;
      const observedHandle = cleanHandle(config.accountHandle);
      if (schedule?.enabled && observedHandle
        && (!schedule.accountHandle || cleanHandle(schedule.accountHandle).toLowerCase() === observedHandle.toLowerCase())) {
        await ensureObservedDailyReport(observedHandle, now);
      }
      return postMonitorOnly({ attention });
    });
  }

  async function syncStatsFromBackground(accountHandle, options = {}) {
    const handle = await sessionHandle(accountHandle);
    if (!handle) return { ok: true, skipped: true, mode: "stats" };
    const force = Boolean(options?.force);
    const now = Date.now();
    if (!force && now - lastStatsSyncAt < STATS_MIN_INTERVAL_MS) {
      return Promise.resolve({ ok: true, skipped: true, mode: "stats" });
    }
    lastStatsSyncAt = now;
    return enqueuePoll(async () => {
      const config = await ensureConfig();
      if (handle) config.accountHandle = handle;
      await storageSet(config);
      const flushed = await postCurrent();
      const daily = await syncDailyReportsQuietly({ includeToday: true, limit: 5 }).catch((error) => ({
        ok: false,
        error: error?.message || "日报同步失败"
      }));
      return { ...flushed, daily, mode: "stats" };
    });
  }

  async function saveSecret(secret) {
    const config = await ensureConfig();
    config.secret = String(secret || "").trim();
    await storageSet(config);
    if (config.secret) await enqueuePoll(postCurrent);
    return config.secret;
  }

  async function readSecret() {
    const config = await ensureConfig();
    // 统一邀请码为空时，XrcModelAccess 会把旧版本留在其他平台的副本迁回来。
    if (!config.secret && root.XrcModelAccess) return root.XrcModelAccess.readSharedSecret();
    return config.secret;
  }

  const VOTE_URL = "https://2aran.com/api/community-actions/prompt-votes";
  const VOTE_QUEUE_KEY = "xrcPromptVoteQueue";
  const VOTE_STATE_KEY = "xrcPromptVoteState";

  async function readVoteQueue() {
    const chrome = root.chrome;
    if (!chrome?.storage?.local) return [];
    const stored = await chrome.storage.local.get(VOTE_QUEUE_KEY);
    return Array.isArray(stored?.[VOTE_QUEUE_KEY]) ? stored[VOTE_QUEUE_KEY] : [];
  }

  async function writeVoteQueue(queue) {
    const chrome = root.chrome;
    if (!chrome?.storage?.local) return;
    await chrome.storage.local.set({ [VOTE_QUEUE_KEY]: queue.slice(-80) });
  }

  async function rememberVoteState(vote) {
    const chrome = root.chrome;
    if (!chrome?.storage?.local || !vote?.sourceId) return;
    const stored = await chrome.storage.local.get(VOTE_STATE_KEY);
    const map = stored?.[VOTE_STATE_KEY] && typeof stored[VOTE_STATE_KEY] === "object" ? stored[VOTE_STATE_KEY] : {};
    map[String(vote.sourceId)] = { kind: vote.kind === "bad" ? "bad" : "good", at: Date.now() };
    await chrome.storage.local.set({ [VOTE_STATE_KEY]: map });
  }

  async function queuePromptVote(vote) {
    const sourceId = String(vote?.sourceId || "").trim();
    if (!sourceId) return { ok: false, error: "INVALID_VOTE" };
    await rememberVoteState({ ...vote, sourceId });
    const queue = (await readVoteQueue()).filter((item) => item?.sourceId !== sourceId);
    queue.push({ ...vote, sourceId, queuedAt: Date.now() });
    await writeVoteQueue(queue);
    return flushPromptVotes();
  }

  async function flushPromptVotes() {
    return enqueue(async () => {
      const config = await ensureConfig();
      const queue = await readVoteQueue();
      if (!queue.length) return { ok: true, synced: 0 };
      if (!config.secret) return { ok: false, skipped: true, error: "NO_SECRET" };
      const pending = [];
      let synced = 0;
      for (const vote of queue) {
        let response;
        try {
          response = await fetch(VOTE_URL, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-community-action-secret": config.secret
            },
            body: JSON.stringify({
              deviceId: config.deviceId,
              accountHandle: vote.accountHandle || config.accountHandle,
              sourceId: vote.sourceId,
              promptKey: vote.promptKey,
              kind: vote.kind,
              content: vote.content,
              topic: vote.topic || "",
              sourceLabel: vote.sourceLabel || "",
              sourceUrl: vote.sourceUrl || ""
            })
          });
        } catch (error) {
          pending.push(vote);
          continue;
        }
        if (response.ok) synced += 1;
        else if (response.status !== 400) pending.push(vote);
      }
      await writeVoteQueue(pending);
      return { ok: pending.length === 0, synced, pending: pending.length };
    });
  }

  function loadBundledSecret() {
    const chrome = root.chrome;
    if (!chrome?.runtime?.getURL) return Promise.resolve("");
    return enqueue(async () => {
      const config = await ensureConfig();
      if (config.secret) return config.secret;
      try {
        const response = await fetch(chrome.runtime.getURL("community-secret.local"));
        if (!response.ok) return "";
        const data = await response.json();
        const secret = String(data?.secret || "").trim();
        if (!secret) return "";
        config.secret = secret;
        await storageSet(config);
        enqueuePoll(postCurrent).catch(() => {});
        return secret;
      } catch (error) {
        return "";
      }
    });
  }

  function install() {
    const chrome = root.chrome;
    if (install.bound) return;
    install.bound = true;
    install.bundled = loadBundledSecret().catch(() => {}).finally(() => { install.bundled = null; });
    if (!chrome?.alarms?.create || !chrome.alarms.onAlarm) return;
    try {
      chrome.alarms.create(ALARM_NAME, { periodInMinutes: HEARTBEAT_ALARM_MINUTES });
      // Worker restarts must not postpone the next hourly upload.
      Promise.resolve(chrome.alarms.get(STATS_ALARM_NAME)).then((alarm) => {
        if (!alarm) return chrome.alarms.create(STATS_ALARM_NAME, { periodInMinutes: STATS_ALARM_MINUTES });
      }).catch(() => {});
      syncStatsFromBackground().catch(() => {});
      chrome.alarms.onAlarm.addListener((alarm) => {
        if (alarm?.name === ALARM_NAME) heartbeatFromBackground().catch(() => {});
        if (alarm?.name === STATS_ALARM_NAME) {
          syncStatsFromBackground().catch(() => {});
          flushPromptVotes().catch(() => {});
        }
        if (alarm?.name === DAILY_ALARM_NAME) runScheduledDailyUpload().catch(() => {});
      });
      installDailyUploadSchedule().catch(() => {});
    } catch (error) {
      install.bound = false;
    }
  }

  const api = {
    PLATFORM,
    REPORT_URL,
    EVENT_MESSAGE,
    HEARTBEAT_MESSAGE,
    HEARTBEAT_MIN_INTERVAL_MS,
    HEARTBEAT_ALARM_MINUTES,
    STATS_MIN_INTERVAL_MS,
    STATS_ALARM_MINUTES,
    normalizeEvent,
    report,
    heartbeat,
    accept,
    acceptVerifiedPost,
    sessionHandle,
    heartbeatFromBackground,
    reportAccountProfile,
    postMonitorOnly: extra => enqueuePoll(() => postMonitorOnly(extra)),
    pendingExecutionAlerts,
    outcomeStore,
    syncStatsFromBackground,
    setRuntimeProvider(provider) { runtimeProvider = typeof provider === "function" ? provider : null; },
    setCommandHandler(handler) { commandHandler = typeof handler === "function" ? handler : null; },
    createId,
    dailyReports,
    limitObservations,
    limitHypotheses,
    recordLimitHypothesis,
    analyzeLimitObservations,
    recordLimitObservation,
    uploadDaily,
    uploadPendingDailyReports,
    syncDailyReportsQuietly,
    dirtyDailyRows,
    dailyUploadSchedule,
    installDailyUploadSchedule,
    runScheduledDailyUpload,
    tomorrowShanghaiNine,
    pullRemoteData,
    readOutcomes,
    mergeAccountData,
    recordDailySuccess,
    ensureObservedDailyReport,
    shanghaiDate,
    COMMENT_DAILY_CAP_KEY,
    COMMENT_DAILY_CAP_MIN,
    COMMENT_DAILY_CAP_MAX,
    POST_DAILY_CAP_KEY,
    POST_DAILY_CAP_MIN,
    POST_DAILY_CAP_MAX,
    COMMUNITY_DAILY_CAP_KEY,
    COMMUNITY_DAILY_CAP_MIN,
    COMMUNITY_DAILY_CAP_MAX,
    rollCommentDailyCap,
    rollPostDailyCap,
    rollCommunityDailyCap,
    nextShanghaiMidnight,
    commentDailyBudget,
    postDailyBudget,
    communityDailyBudget,
    saveSecret,
    readSecret,
    bundledReady: () => install.bundled,
    queuePromptVote,
    flushPromptVotes,
    VOTE_URL,
    install
  };
  root.XrcCommunityReceipt = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
