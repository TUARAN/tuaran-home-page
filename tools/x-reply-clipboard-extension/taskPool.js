(function initTaskPool(root) {
  "use strict";

  const PLATFORMS = Object.freeze(["x", "juejin", "xhs", "csdn", "zhihu", "toutiao"]);
  const AGING_STEP_MS = 30 * 60 * 1000;
  const AGING_MAX = 8;

  function text(value, max = 80) {
    return String(value || "").trim().slice(0, max);
  }

  function number(value, fallback = 0) {
    const result = Number(value);
    return Number.isFinite(result) ? result : fallback;
  }

  function frequencyLabel(intervalMs, pace) {
    if (intervalMs > 0) {
      const [unit, name] = [[86400000, "天"], [3600000, "小时"], [60000, "分钟"], [1000, "秒"]]
        .find(([unit]) => intervalMs % unit === 0) || [1000, "秒"];
      return "间隔至少 " + (intervalMs / unit) + " " + name;
    }
    const names = { slow: "慢档", medium: "中档", fast: "快档", turbo: "超快档", boundary: "动态调速" };
    return Object.hasOwn(names, pace) ? names[pace] : "";
  }

  // Only these fixed action names and weights leave the profile. Neither
  // the model nor the task card receives free-form goals, memories or prompts.
  const INTENTS = [
    ["私信", /(?:回复|查看|处理|收发|发|回)?私信|一对一|咨询|\bdms?\b|direct messages?/iu],
    ["对话", /评论|回复(?!私信)|问答|互评|答疑|交流|讨论|请教|对话|\b(?:chat|repl(?:y|ies)|comments?|discuss\w*)\b/iu],
    ["创作", /创作|(?<!关注)(?<!关注新)作者|写作|写文章|写清|记录|发帖|发文|发布|笔记|草稿|原创|\b(?:writ\w+|posts?|articles?|creator)\b/iu],
    ["连接", /回关|互关|关注(?:新?作者|同行|粉丝|候选|新?用户|为主|与|和|(?=[，。、；,.;!！]|$))|交友|认识|结识|社交|\b(?:follow\w*|friendship|networking)\b/iu],
    ["表态", /点赞|互赞|\blikes?\b/iu],
    ["群发", /群发/iu],
    ["传播", /社群|分发|转发|分享|传播|\b(?:shar\w*|reposts?)\b/iu],
    ["收束", /取关|清理|清退|删帖|可见范围|\b(?:unfollow\w*|clean\w*|prune)\b/iu],
    ["维护", /签到|补签|\bcheck[ -]?in\b/iu]
  ];
  const NEGATIVE = /(?:不再|不要|避免|减少|少做|不主动|尽量少|不|少|\b(?:no|less|avoid|not)\b)\s*$/iu;

  function actionStrategy(persona = {}) {
    for (const field of ["goal", "role"]) {
      const value = text(persona?.[field], 120);
      if (!value || root.XrcAgentPlanner?.principleConflict?.(value)) continue;
      const focus = [], lower = [];
      for (const [action, pattern] of INTENTS) {
        // “少群发私信”指粉丝群发，不同时提权个人会话。
        const subject = action === "私信" ? value.replace(/群发(?:粉丝)?私信/gu, "群发") : value;
        const match = pattern.exec(subject);
        if (!match) continue;
        (NEGATIVE.test(subject.slice(0, match.index)) ? lower : focus).push(action);
      }
      if (focus.length || lower.length) return { focus, lower, source: field === "goal" ? "账号目标" : "账号定位" };
    }
    return { focus: [], lower: [], source: "" };
  }

  function strategyForTask(strategy, taskId, action) {
    const { focus, lower, source } = strategy;
    const subject = taskId === "reply-dm" && (focus.includes("私信") || lower.includes("私信")) ? "私信"
      : taskId === "broadcast" ? "群发" : action;
    const weight = lower.includes(subject) ? -4 : focus.includes(subject) ? 4 : 0;
    const label = [focus.length ? focus.join("、") + "优先" : "", lower.length ? "减少" + lower.join("、") : ""]
      .filter(Boolean).join(" · ") || "均衡轮换";
    return {
      strategy: label,
      strategyWeight: weight,
      strategyReason: weight ? `${source} · ${subject} ${weight > 0 ? "+" : ""}${weight}` : "基础优先级与等待时长"
    };
  }

  function normalizeCard(raw = {}, defaults = {}) {
    const platform = text(raw.platform || defaults.platform, 20);
    const taskId = text(raw.taskId || raw.id, 80);
    if (!PLATFORMS.includes(platform) || !taskId) return null;
    const account = text(raw.account || defaults.account, 80);
    const action = text(root.InteractionTaxonomy?.labelOf(platform, taskId) || raw.action, 40);
    return {
      key: `${platform}:${account || "-"}:${taskId}`,
      platform,
      account,
      taskId,
      label: text(raw.label || taskId, 80),
      action,
      ...strategyForTask(defaults.strategy || actionStrategy(), taskId, action),
      frequency: text(raw.frequency, 60),
      quota: text(raw.quota, 100),
      enabledAt: Math.max(0, number(raw.enabledAt)),
      holdReason: text(raw.holdReason, 160),
      enabled: true, // old per-card checkboxes are no longer membership settings
      scheduleEnabled: raw.scheduleEnabled !== false,
      pageStatus: text(raw.pageStatus, 24),
      queueIndex: Math.max(0, number(raw.queueIndex, defaults.queueIndex || 0)),
      paused: Boolean(raw.paused || raw.manualStopped),
      blocked: Boolean(raw.blocked),
      pageReady: raw.pageReady !== false,
      accountMatched: Boolean(account) && raw.accountMatched !== false,
      nextAt: Math.max(0, number(raw.nextAt)),
      timing: Object.fromEntries(["nextPostAt", "riskCooldownUntil", "mutualNextAt", "windowAt"]
        .filter(key => Number.isSafeInteger(raw.timing?.[key]) && raw.timing[key] >= 0)
        .map(key => [key, raw.timing[key]])),
      quotaReached: Boolean(raw.quotaReached),
      priority: Math.max(1, Math.min(10, number(raw.priority, defaults.priority || 5))),
      lastRunAt: Math.max(0, number(raw.lastRunAt)),
      // A failed start spent its turn too. It earns waiting credit again
      // from dispatch, without changing cooldowns, run history or receipts.
      waitSince: Math.max(0, number(raw.lastDispatchAt), number(raw.lastRunAt) || number(raw.enabledAt)),
      lastResult: text(raw.lastResult, 40),
      reason: text(raw.reason, 160),
      active: Boolean(raw.active),
      phase: raw.active ? text(raw.phase || "running", 16) : ""
    };
  }

  function buildPool(sources = [], { now = Date.now() } = {}) {
    const cards = [];
    for (const source of Array.isArray(sources) ? sources : []) {
      const platform = text(source?.platform, 20);
      const account = text(source?.account, 80);
      const strategy = actionStrategy(source?.persona);
      for (const raw of Array.isArray(source?.tasks) ? source.tasks : []) {
        const card = normalizeCard({ ...raw, platform, account }, { strategy, queueIndex: cards.length });
        if (card) cards.push(card);
      }
    }
    const active = cards.find(card => card.active);
    for (const card of cards) {
      card.score = cardScore(card, now);
      card.eligibleReason = eligibleReason(card, { activePlatform: active?.platform }, now);
    }
    return { version: 1, generatedAt: number(now), cards };
  }

  function cardScore(card, now = Date.now()) {
    const reference = card.waitSince || card.lastRunAt || card.enabledAt || now;
    const aging = Math.min(AGING_MAX, Math.floor(Math.max(0, now - reference) / AGING_STEP_MS));
    return card.priority + aging + (card.strategyWeight || 0);
  }

  function eligibleReason(card, context = {}, now = Date.now()) {
    if (!card) return "任务不存在";
    if (card.active) return "正在执行";
    if (card.paused) return "已手动停止";
    if (card.blocked) return card.reason || "连续受限";
    if (!card.pageReady) return "平台页面不可用";
    if (!card.account || !card.accountMatched) return "账号不匹配";
    if (card.holdReason) return card.holdReason;
    if (card.scheduleEnabled === false) return "平台排班已暂停";
    if (card.quotaReached) return "额度已到";
    if (card.nextAt > now) return "冷却中";
    if (context.activePlatform) return context.activePlatform === card.platform ? "平台执行位已占用" : "其他平台正在执行";
    if (context.platform && context.platform !== card.platform) return "不是当前平台";
    if (context.account && card.account && context.account !== card.account) return "不是当前账号";
    return "";
  }

  function eligibleTasks(pool, context = {}, now = Date.now()) {
    const cards = Array.isArray(pool?.cards) ? pool.cards : [];
    if (cards.some(card => card.active)) return [];
    return cards.filter((card) => !eligibleReason(card, context, now));
  }

  // Keep the full candidate list visible to the planner. Within X, a due
  // reply takes precedence. This does not preempt a different platform.
  function preferReply(card, candidates) {
    return card?.platform === "x"
      ? candidates.find(item => item.platform === "x" && item.account === card.account && item.taskId === "notifications") || card
      : card;
  }

  function chooseNext(pool, context = {}, now = Date.now()) {
    const candidates = eligibleTasks(pool, context, now);
    const ranked = candidates.slice().sort((a, b) => {
      const score = cardScore(b, now) - cardScore(a, now);
      if (score) return score;
      const wait = (a.waitSince || a.lastRunAt || a.enabledAt || 0) - (b.waitSince || b.lastRunAt || b.enabledAt || 0);
      if (wait) return wait;
      return a.queueIndex - b.queueIndex;
    });
    return preferReply(ranked[0], candidates) || null;
  }

  function validateSelection(pool, selection, context = {}, now = Date.now()) {
    const { platform, taskId, account } = selection || {};
    if (!PLATFORMS.includes(platform) || !taskId) return { ok: false, reason: "选择格式无效" };
    const card = (pool?.cards || []).find((entry) => entry.platform === platform && entry.taskId === taskId
      && entry.account === account);
    if (!card) return { ok: false, reason: "任务不在统一池中" };
    const active = pool.cards.find(entry => entry.active);
    const invalid = eligibleReason(card, { ...context, activePlatform: active?.platform || context.activePlatform }, now);
    if (invalid) return { ok: false, reason: invalid, card };
    return { ok: true, card: { ...card }, taskId: card.taskId, platform: card.platform, account: card.account };
  }

  // Heartbeats never probe tabs or start a scheduling cycle. Reuse the last
  // verified snapshot in this worker and send only the reporting account's rows.
  const SESSION_KEY = "xrcScheduleReports";
  let latest = null;
  async function remember(pool, persist = false) {
    if (latest && latest.generatedAt > pool.generatedAt) return;
    latest = pool;
    // MV3 can suspend the worker between the coordinator alarm and heartbeat.
    // Cache only the same compact report, never a profile or a message.
    if (!persist || !root.chrome?.storage?.session) return;
    const reports = {};
    for (const platform of PLATFORMS) {
      const account = pool.cards.find(card => card.platform === platform && card.accountMatched)?.account;
      const report = reportFor(platform, account);
      if (report) reports[platform] = { account: account.replace(/^@/u, "").toLowerCase(), report };
    }
    try { await root.chrome.storage.session.set({ [SESSION_KEY]: reports }); } catch { /* memory remains usable */ }
  }

  async function heartbeatReport(platform, handle, now = Date.now()) {
    if (latest) return reportFor(platform, handle, now);
    if (!handle || !root.chrome?.storage?.session) return null;
    try {
      const stored = await root.chrome.storage.session.get(SESSION_KEY);
      const cached = stored[SESSION_KEY]?.[platform];
      if (cached?.account === String(handle).trim().replace(/^@/u, "").toLowerCase()
        && now - cached.report.at >= 0 && now - cached.report.at <= 120000) return cached.report;
    } catch { /* receipts still work when session storage isn't available */ }
    return null;
  }

  function reportFor(platform, handle, now = Date.now()) {
    const account = String(handle || "").trim().replace(/^@/u, "").toLowerCase();
    if (!account || !latest || now - latest.generatedAt > 120000) return null;
    const cards = latest.cards.filter(card => card.platform === platform && card.accountMatched
      && card.account.replace(/^@/u, "").toLowerCase() === account);
    if (!cards.length) return null;
    const status = card => {
      if (card.active) return "running";
      if (card.paused || /排班已暂停/u.test(card.holdReason)) return "paused";
      if (card.blocked) return "blocked";
      if (card.quotaReached) return "quota";
      if (card.nextAt > latest.generatedAt) return "cooling";
      return card.eligibleReason ? "waiting" : "ready";
    };
    return {
      at: latest.generatedAt, strategy: cards[0].strategy,
      tasks: cards.map(card => ({
        id: card.taskId, state: status(card), score: card.score, weight: card.strategyWeight
      }))
    };
  }

  const api = { PLATFORMS, remember, reportFor, heartbeatReport, AGING_STEP_MS, AGING_MAX, frequencyLabel, normalizeCard, buildPool, cardScore, eligibleReason, eligibleTasks, chooseNext, preferReply, validateSelection };
  root.XrcTaskPool = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
