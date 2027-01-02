(function (root) {
  "use strict";

  const DRAFT_CHANNEL = "x-reply-clipboard-draft-v2";
  const POST_EDITOR_SELECTOR = '[data-testid="tweetTextarea_0"][contenteditable="true"][role="textbox"]';
  const DEFAULT_POST_PACE = "slow";
  const POST_KIND_NORMAL = "normal";
  const POST_KIND_PREMIUM = "premium";
  const POST_KIND_X = "x";
  const POST_KIND_MUTUAL = "mutual";
  const POST_KIND_EN = "en";
  const EN_NEWS_SOURCES = /^(?:hn|bbcworld|bbctech):/u;
  const MUTUAL_TAGS = "#浇朋友 #互关 #蓝朋友";
  const CARD_DAILY_QUOTAS = Object.freeze([1, 3, 5, 10]);
  const DEFAULT_CARD_DAILY_QUOTA = 3;
  const CARD_SLOT_TIMES = Object.freeze({
    1: Object.freeze(["12:00"]),
    3: Object.freeze(["08:00", "14:00", "20:00"]),
    5: Object.freeze(["08:00", "11:00", "14:00", "17:00", "20:00"]),
    10: Object.freeze(["08:00", "09:30", "11:00", "12:30", "14:00", "15:30", "17:00", "18:30", "20:00", "21:30"])
  });
  const PREMIUM_DAILY_LIMIT = DEFAULT_CARD_DAILY_QUOTA;
  const PREMIUM_SLOT_TIMES = CARD_SLOT_TIMES[DEFAULT_CARD_DAILY_QUOTA];
  const PREMIUM_DAILY_KEY = "xrcPosterPremiumDaily";
  const CARD_QUOTA_KEY = "xrcPosterCardQuota";
  // One scheduled posting turn prepares and sends one post.
  const POST_SCHEDULE_PROFILES = [
    { id: "slow", label: "慢", minBatch: 1, maxBatch: 1, minGapSeconds: 12, maxGapSeconds: 20, minCycleMinutes: 45, maxCycleMinutes: 70 },
    { id: "medium", label: "中", minBatch: 1, maxBatch: 1, minGapSeconds: 10, maxGapSeconds: 18, minCycleMinutes: 25, maxCycleMinutes: 40 },
    { id: "fast", label: "快", minBatch: 1, maxBatch: 1, minGapSeconds: 8, maxGapSeconds: 15, minCycleMinutes: 15, maxCycleMinutes: 28 },
    { id: "turbo", label: "超快", minBatch: 1, maxBatch: 1, minGapSeconds: 6, maxGapSeconds: 12, minCycleMinutes: 10, maxCycleMinutes: 18 }
  ];
  // Shanghai-local peak windows: larger session batches inside, smaller outside.
  const POST_WAVE_WINDOWS = Object.freeze([
    { start: 7 * 60, end: 10 * 60 },
    { start: 12 * 60 + 30, end: 13 * 60 + 30 },
    { start: 18 * 60, end: 22 * 60 }
  ]);
  const RETRY_INTERVAL_MS = 60 * 1000;
  const SUCCESS_NOTICE_RE = /(?:Your post was sent\.?|你的帖子已发送|帖子已发送成功)/i;
  const DUPLICATE_POST_RE = /(?:Whoops!\s*)?You already said that\.?|(?:这句话|该内容|此内容).{0,8}(?:已经|已).{0,6}(?:说过|发布过|发过)|你已经说过了/u;
  const AUTOMATION_WARNING_RE = /(?:Your account may not be allowed to perform this action|This request looks like it might be automated|can(?:not|’t|'t) complete this action right now|请求似乎可能是自动化操作|无法立即完成此操作)/i;
  const DRAFT_POLICY_VERSION = 4;
  const CARD_VARIANTS = Object.freeze(["paper", "editorial", "highlight", "gradient"]);

  function sessionStorageKey(kind = POST_KIND_NORMAL) {
    if (kind === POST_KIND_PREMIUM) return "xrc-ai-poster-premium";
    if (kind === POST_KIND_X) return "xrc-ai-poster-x";
    if (kind === POST_KIND_MUTUAL) return "xrc-ai-poster-mutual";
    if (kind === POST_KIND_EN) return "xrc-ai-poster-en";
    return "xrc-ai-poster";
  }

  function publishListKey(kind = POST_KIND_NORMAL) {
    if (kind === POST_KIND_PREMIUM) return "xrcPosterPublishListPremium";
    if (kind === POST_KIND_X) return "xrcPosterPublishListX";
    if (kind === POST_KIND_MUTUAL) return "xrcPosterPublishListMutual";
    if (kind === POST_KIND_EN) return "xrcPosterPublishListEn";
    return "xrcPosterPublishList";
  }

  function shanghaiDateKey(at = Date.now()) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date(Number(at) || Date.now()));
  }

  function normalizeCardDailyQuota(value) {
    const quota = Number(value);
    return CARD_DAILY_QUOTAS.includes(quota) ? quota : DEFAULT_CARD_DAILY_QUOTA;
  }

  function cardSlotTimes(quota = state.cardDailyQuota) {
    return CARD_SLOT_TIMES[normalizeCardDailyQuota(quota)];
  }

  function premiumDailyLimit(quota = state.cardDailyQuota) {
    return cardSlotTimes(quota).length;
  }

  function premiumSlotAt(dateKey, time) {
    return Date.parse(`${dateKey}T${time}:00+08:00`);
  }

  function nextShanghaiDateKey(dateKey) {
    return shanghaiDateKey(Date.parse(`${dateKey}T12:00:00+08:00`) + 24 * 60 * 60 * 1000);
  }

  function normalizePostKind(value) {
    if (value === POST_KIND_PREMIUM) return POST_KIND_PREMIUM;
    if (value === "xhs") return POST_KIND_PREMIUM;
    if (value === POST_KIND_X) return POST_KIND_X;
    if (value === POST_KIND_MUTUAL) return POST_KIND_MUTUAL;
    if (value === POST_KIND_EN) return POST_KIND_EN;
    return POST_KIND_NORMAL;
  }

  function choosePostFormat(random = Math.random, cardIndex = 0, kind = POST_KIND_NORMAL) {
    const cardVariant = CARD_VARIANTS[Math.max(0, cardIndex) % CARD_VARIANTS.length];
    if (kind === POST_KIND_X) return { mediaMode: "image", imageStyle: "text-card", cardVariant, lengthMode: "regular" };
    if (kind === POST_KIND_PREMIUM) return { mediaMode: "image", imageStyle: "text-card", cardVariant, lengthMode: "regular" };
    if (kind === POST_KIND_MUTUAL) return { mediaMode: "text", lengthMode: "regular" };
    if (kind === POST_KIND_EN) {
      const enDraw = random();
      return { mediaMode: "text", lengthMode: enDraw < 0.4 ? "compact" : "regular" };
    }
    const draw = random();
    if (draw < 0.9) return { mediaMode: "text", lengthMode: "compact" };
    return { mediaMode: "text", lengthMode: "regular" };
  }

  function withPostFormat(item, kind = state.postKind) {
    kind = normalizePostKind(kind);
    const fallback = choosePostFormat(Math.random, 0, kind);
    const lengthMode = kind === POST_KIND_X || kind === POST_KIND_MUTUAL
      ? "regular"
      : item?.lengthMode === "compact" && kind !== POST_KIND_PREMIUM
      ? "compact"
      : item?.lengthMode === "regular" ? "regular" : fallback.lengthMode;
    const mediaMode = kind === POST_KIND_NORMAL || kind === POST_KIND_MUTUAL || kind === POST_KIND_EN ? "text" : kind === POST_KIND_X || kind === POST_KIND_PREMIUM
      ? "image"
      : item?.mediaMode === "image" && item?.imageStyle === "text-card" ? "image" : "text";
    return {
      ...item,
      mediaMode,
      lengthMode,
      ...(mediaMode === "image" ? { imageStyle: "text-card", cardVariant: CARD_VARIANTS.includes(item?.cardVariant) ? item.cardVariant : fallback.cardVariant } : {}),
      text: lengthMode === "compact" ? formatCompactPost(item?.text) : item?.text
    };
  }
  const USED_SOURCE_KEY = "xrc-poster-used-sources";
  const HISTORY_KEY = "xrcPosterHistoryV2";
  const history = { sourceIds: [], published: [] };
  let rewriteServiceError = "";
  let rewriteRejections = [];

  const state = {
    running: false,
    stopping: false,
    navigating: false,
    postKind: POST_KIND_NORMAL,
    status: "待命。先读知乎、头条，必要时补充 AI HOT，最后改写常用社会观察。",
    count: 0,
    errors: 0,
    startedAt: null,
    elapsedMs: 0,
    nextPostAt: 0,
    riskCooldownUntil: 0,
    riskRetries: 0,
    schedulePace: DEFAULT_POST_PACE,
    unlimited: false,
    premiumDaily: { date: "", count: 0 },
    cardDailyQuota: DEFAULT_CARD_DAILY_QUOTA,
    currentPost: "",
    lastPost: "",
    lastSentText: "",
    needsReview: false,
    lastError: "",
    imageStatus: "",
    currentSourceId: "",
    currentPostAttempts: 0,
    retiredDraftText: "",
    sourceQueue: [],
    publishQueue: [],
    onUpdate: null,
    loopPromise: null
  };

  function idleStatusForKind(kind = state.postKind) {
    if (kind === POST_KIND_PREMIUM) return `待命。发布文字图片帖每天 ${premiumDailyLimit()} 条，按 ${cardSlotTimes().join(" / ")}（北京时间）发布，每条都是文字卡片。`;
    if (kind === POST_KIND_MUTUAL) return "待命。发布互关帖每次任务发 1 条纯文字短帖，围绕交朋友、互相关注、互相问候和互相评论，末尾固定带三个标签。";
    if (kind === POST_KIND_X) return "待命。发布 X 主题帖每次任务只发 1 张文字卡片。题材围绕 X、Grok/xAI、Tesla、SpaceX、Neuralink 和 The Boring Company。";
    if (kind === POST_KIND_EN) return "待命。发布英文帖从 Hacker News、BBC 等英文源取材，每次任务发 1 条纯英文短帖。";
    return "待命。发布热点帖每次任务只准备并发送 1 条；发完进入下一次排班倒计时，高峰等待较短。";
  }

  function setCardDailyQuota(value) {
    state.cardDailyQuota = normalizeCardDailyQuota(value);
    return state.cardDailyQuota;
  }

  async function loadCardQuota() {
    try {
      if (!globalThis.chrome?.storage?.local?.get) return state.cardDailyQuota;
      const stored = await chrome.storage.local.get(CARD_QUOTA_KEY);
      if (stored && Object.prototype.hasOwnProperty.call(stored, CARD_QUOTA_KEY)) {
        state.cardDailyQuota = normalizeCardDailyQuota(stored[CARD_QUOTA_KEY]);
      }
    } catch (error) {
      // Keep the quota already chosen in this tab.
    }
    return state.cardDailyQuota;
  }

  function premiumDailyCount(at = Date.now()) {
    const date = shanghaiDateKey(at);
    if (state.premiumDaily?.date !== date) return 0;
    return Math.max(0, Math.min(premiumDailyLimit(), Number(state.premiumDaily.count) || 0));
  }

  function nextPremiumPostAt(at = Date.now(), quota = state.cardDailyQuota) {
    const date = shanghaiDateKey(at);
    const slots = cardSlotTimes(quota);
    const count = premiumDailyCount(at);
    if (count >= slots.length) {
      return premiumSlotAt(nextShanghaiDateKey(date), slots[0]);
    }
    const nextSlot = slots.map((time) => premiumSlotAt(date, time))
      .find((slotAt) => slotAt >= at);
    return nextSlot ?? premiumSlotAt(nextShanghaiDateKey(date), slots[0]);
  }

  // The scheduler can hand off any time in the first 15 minutes. Only
  // startup may use the open slot. A confirmed post advances to a later one.
  function premiumStartAt(at = Date.now(), quota = state.cardDailyQuota, notBefore = state.nextPostAt) {
    const earliest = Math.max(at, Number(notBefore) || 0);
    const slots = cardSlotTimes(quota);
    const date = shanghaiDateKey(earliest);
    if (premiumDailyCount(earliest) < slots.length && slots.some(time => {
      const slot = premiumSlotAt(date, time);
      return earliest >= slot && earliest < slot + 15 * 60000;
    })) return earliest;
    return nextPremiumPostAt(earliest, quota);
  }

  async function loadPremiumDaily() {
    try {
      if (!globalThis.chrome?.storage?.local?.get) return;
      const stored = await chrome.storage.local.get(PREMIUM_DAILY_KEY);
      const saved = stored?.[PREMIUM_DAILY_KEY];
      if (!saved || typeof saved !== "object") return;
      state.premiumDaily = {
        date: String(saved.date || ""),
        count: Math.max(0, Math.min(premiumDailyLimit(), Number(saved.count) || 0))
      };
    } catch (error) {
      // Keep in-memory daily count if storage is unavailable.
    }
  }

  async function bumpPremiumDaily(at = Date.now()) {
    const date = shanghaiDateKey(at);
    const count = premiumDailyCount(at) + 1;
    state.premiumDaily = { date, count: Math.min(premiumDailyLimit(), count) };
    try {
      if (globalThis.chrome?.storage?.local?.set) {
        await chrome.storage.local.set({ [PREMIUM_DAILY_KEY]: state.premiumDaily });
      }
    } catch (error) {
      // Local count still drives the rest of today's schedule.
    }
    return state.premiumDaily;
  }

  function setPostKind(kind) {
    if (state.running || state.loopPromise) return state.postKind;
    state.postKind = normalizePostKind(kind);
    state.status = idleStatusForKind(state.postKind);
    persist();
    return state.postKind;
  }

  const wait = (ms) => root.XInteractionTimer?.wait?.(ms) || new Promise((resolve) => window.setTimeout(resolve, ms));
  let wakePostSchedule = null;
  async function waitForPostSchedule(ms) {
    await Promise.race([wait(ms), new Promise((resolve) => { wakePostSchedule = resolve; })]);
    wakePostSchedule = null;
  }
  const textOf = (node) => String(node?.innerText || node?.textContent || "")
    .replace(/[\u200b-\u200d\ufeff]/gu, "")
    .normalize("NFC")
    .trim();

  function automationWarningVisible() {
    return Array.from(document.querySelectorAll('[data-testid="toast"], [role="alert"], [role="status"], [role="dialog"]'))
      .some((node) => AUTOMATION_WARNING_RE.test(textOf(node)));
  }

  function editorText(node) {
    return (node?.tagName === "TEXTAREA" ? String(node.value || "").normalize("NFC") : textOf(node))
      .replace(/\r/gu, "")
      .split(/\n+/u)
      .map((line) => line.trim())
      .filter((line) => line && !/^(?:What’s happening\?|What's happening\?|有什么新鲜事？)$/iu.test(line))
      .join("\n\n");
  }

  function snapshot() {
    return {
      running: state.running,
      needsReview: state.needsReview,
      stopping: state.stopping,
      postKind: state.postKind,
      status: state.status,
      count: state.count,
      errors: state.errors,
      startedAt: state.startedAt,
      elapsedMs: state.elapsedMs,
      nextPostAt: state.nextPostAt,
      riskCooldownUntil: state.riskCooldownUntil,
      riskRetries: state.riskRetries,
      schedulePace: state.schedulePace,
      premiumDaily: { ...state.premiumDaily },
      premiumTodayCount: premiumDailyCount(),
      premiumDailyLimit: premiumDailyLimit(),
      cardDailyQuota: state.cardDailyQuota,
      currentPost: state.currentPost,
      lastPost: state.lastPost,
      lastSentText: state.lastSentText,
      lastError: state.lastError,
      imageStatus: state.imageStatus,
      currentSourceId: state.currentSourceId,
      currentPostAttempts: state.currentPostAttempts,
      retiredDraftText: state.retiredDraftText,
      sourceQueue: state.sourceQueue,
      publishQueue: state.publishQueue
    };
  }

  function emit(status) {
    if (status) state.status = status;
    persist();
    state.onUpdate?.(snapshot());
  }

  function persist() {
    try {
      sessionStorage.setItem(sessionStorageKey(state.postKind), JSON.stringify(snapshot()));
    } catch (error) {
      // The current run can continue even if this tab blocks session storage.
    }
  }

  function shouldCollect(queueLength = state.publishQueue.length) {
    return Number(queueLength) <= 0;
  }

  function homePath() {
    return /^\/(?:home)?\/?$/iu.test(window.location.pathname);
  }

  function savePublishList({ required = false } = {}) {
    persist();
    const payload = {
      running: Boolean(state.running),
      postKind: state.postKind,
      items: state.publishQueue,
      needsReview: state.needsReview,
      ...(state.needsReview && state.submittedAt ? {
        submissionAccount: state.submissionAccount, submittedAt: state.submittedAt, reviewNextAt: state.reviewNextAt
      } : {}),
      count: state.count,
      nextPostAt: state.nextPostAt,
      riskCooldownUntil: state.riskCooldownUntil,
      riskRetries: state.riskRetries,
      currentPost: state.currentPost,
      lastSentText: state.lastSentText,
      lastError: state.lastError,
      currentSourceId: state.currentSourceId,
      retiredDraftText: state.retiredDraftText,
      startedAt: state.startedAt,
      schedulePace: state.schedulePace,
      premiumDaily: state.premiumDaily
    };
    try {
      if (!globalThis.chrome?.storage?.local?.set) {
        if (required) throw new Error("无法保存发帖待核对记录");
        return Promise.resolve();
      }
      return chrome.storage.local.set({ [publishListKey(state.postKind)]: payload });
    } catch (error) {
      if (required) throw error;
      return Promise.resolve();
    }
  }

  async function loadPublishList() {
    let saved = null;
    try {
      if (globalThis.chrome?.storage?.local?.get) {
        const key = publishListKey(state.postKind);
        const stored = await chrome.storage.local.get(key);
        saved = stored?.[key] || null;
      }
    } catch (error) {
      saved = null;
    }
    if (!saved || typeof saved !== "object") return false;
    state.needsReview ||= Boolean(saved.needsReview);
    if (saved.needsReview) {
      state.submissionAccount = saved.submissionAccount;
      state.submittedAt = saved.submittedAt;
      state.reviewNextAt = saved.reviewNextAt;
    }
    state.riskCooldownUntil = Math.max(state.riskCooldownUntil, Number(saved.riskCooldownUntil) || 0);
    state.nextPostAt = Math.max(Number(state.nextPostAt) || 0, Number(saved.nextPostAt) || 0);
    state.riskRetries = Math.max(state.riskRetries, Number(saved.riskRetries) || 0);
    if (saved.premiumDaily && typeof saved.premiumDaily === "object") {
      state.premiumDaily = {
        date: String(saved.premiumDaily.date || ""),
        count: Math.max(0, Math.min(premiumDailyLimit(), Number(saved.premiumDaily.count) || 0))
      };
    }
    if (Array.isArray(saved.items) && saved.items.length && !state.publishQueue.length) {
      state.publishQueue = saved.items.filter(keepSourceItem).map((item) => withPostFormat(item, state.postKind));
      if (!state.currentPost && saved.currentPost) state.currentPost = saved.currentPost;
      if (!state.currentSourceId && saved.currentSourceId) state.currentSourceId = saved.currentSourceId;
      if (!state.retiredDraftText && saved.retiredDraftText) state.retiredDraftText = saved.retiredDraftText;
      if (!state.lastSentText && saved.lastSentText) state.lastSentText = saved.lastSentText;
      if (!state.lastError && saved.lastError) state.lastError = saved.lastError;
      if (Number(saved.count) > state.count) state.count = Number(saved.count);
      if (!state.nextPostAt && Number(saved.nextPostAt) > Date.now()) state.nextPostAt = Number(saved.nextPostAt);
    }
    filterPromotionalSources();
    return state.publishQueue.length > 0;
  }

  function readSaved(kind = state.postKind) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(sessionStorageKey(kind)) || "null");
      return saved && typeof saved === "object" ? saved : null;
    } catch (error) {
      return null;
    }
  }

  function clearSaved(kind = state.postKind) {
    try { sessionStorage.removeItem(sessionStorageKey(kind)); } catch (error) { /* no-op */ }
  }

  function postScheduleProfile(pace = DEFAULT_POST_PACE) {
    if (Number.isInteger(pace)) {
      return POST_SCHEDULE_PROFILES[Math.min(POST_SCHEDULE_PROFILES.length - 1, Math.max(0, pace))] || postScheduleProfile();
    }
    return POST_SCHEDULE_PROFILES.find((item) => item.id === pace) || postScheduleProfile();
  }

  function postPaceIndex(pace = DEFAULT_POST_PACE) {
    const profile = postScheduleProfile(pace);
    return Math.max(0, POST_SCHEDULE_PROFILES.findIndex((item) => item.id === profile.id));
  }

  function formatPostSchedule(pace = state.schedulePace) {
    const profile = postScheduleProfile(pace);
    return {
      id: profile.id,
      label: profile.label,
      interval: "每次任务 1 条",
      wave: "高峰等待较短 · 低峰等待较长",
      cycle: `下次间隔 ${profile.minCycleMinutes}～${profile.maxCycleMinutes} 分钟`
    };
  }

  function setSchedulePace(pace) {
    state.schedulePace = postScheduleProfile(pace).id;
    persist();
    return state.schedulePace;
  }

  function shanghaiMinutesOfDay(at = Date.now()) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date(Number(at) || Date.now()));
    const hour = Number(parts.find((part) => part.type === "hour")?.value || 0);
    const minute = Number(parts.find((part) => part.type === "minute")?.value || 0);
    return hour * 60 + minute;
  }

  function minutesToPostWavePeak(minutes) {
    const day = ((Number(minutes) % 1440) + 1440) % 1440;
    for (const window of POST_WAVE_WINDOWS) {
      if (day >= window.start && day < window.end) return 0;
    }
    let best = 1440;
    for (const window of POST_WAVE_WINDOWS) {
      const distance = day < window.start
        ? window.start - day
        : Math.min(day - window.end, window.start + 1440 - day);
      best = Math.min(best, distance);
    }
    return best;
  }

  function postWaveFactor(at = Date.now()) {
    const minutes = shanghaiMinutesOfDay(at);
    const distance = minutesToPostWavePeak(minutes);
    if (distance === 0) return 0.55;
    if (distance <= 60) return 0.55 + (distance / 60) * 0.45;
    if (distance <= 180) return 1 + ((distance - 60) / 120) * 0.8;
    // Deep off-peak / overnight: still allow posts, just much sparser.
    if (minutes >= 22 * 60 || minutes < 7 * 60) return 2.4;
    return 2.0;
  }

  function randomInRange(random, minimum, maximum) {
    const low = Math.min(Number(minimum) || 0, Number(maximum) || 0);
    const high = Math.max(Number(minimum) || 0, Number(maximum) || 0);
    const value = Math.min(0.999999999999, Math.max(0, Number(random()) || 0));
    return low + Math.floor(value * (high - low + 1));
  }

  function randomPostGapMs(random = Math.random, pace = DEFAULT_POST_PACE) {
    const profile = postScheduleProfile(pace);
    return randomInRange(random, profile.minGapSeconds, profile.maxGapSeconds) * 1000;
  }

  function randomCycleDelayMs(random = Math.random, pace = DEFAULT_POST_PACE, at = Date.now()) {
    const profile = postScheduleProfile(pace);
    const baseMs = randomInRange(random, profile.minCycleMinutes, profile.maxCycleMinutes) * 60 * 1000;
    const factor = postWaveFactor(Number(at) + baseMs);
    const minWait = Math.round(profile.minCycleMinutes * 60 * 1000 * 0.5);
    const maxWait = Math.round(profile.maxCycleMinutes * 60 * 1000 * 2.5);
    return Math.min(maxWait, Math.max(minWait, Math.round(baseMs * factor)));
  }

  function sessionBatchSize(random = Math.random, pace = DEFAULT_POST_PACE, at = Date.now()) {
    return 1;
  }

  // Within a session: short gap. After the batch is empty: wait for the next session.
  function scheduleNextNormalPostAt(from = Date.now(), random = Math.random, pace = DEFAULT_POST_PACE, { queueRemaining = 0, unlimited = state.unlimited } = {}) {
    // A saved queue from an older release must not trigger another post seconds later.
    return Number(from) + randomCycleDelayMs(random, pace, from);
  }

  // Backward-compatible name used by older tests: now returns the within-session gap.
  function randomIntervalMs(random = Math.random, pace = DEFAULT_POST_PACE) {
    return randomPostGapMs(random, pace);
  }

  function formatPost(value) {
    const lines = String(value || "")
      .replace(/^(?:推文|文案|帖子)\s*[：:]\s*/u, "")
      .replace(/^[“"']+|[”"']+$/gu, "")
      .split(/\n+/u)
      .map((line) => line.trim())
      .filter(Boolean);
    const selected = lines.slice(0, 6);
    let formatted = selected.join("\n\n").trim();
    if (Array.from(formatted).length > 180) formatted = Array.from(formatted).slice(0, 180).join("").trim();
    return formatted;
  }

  function preserveLines(value) {
    return String(value || "")
      .replace(/[\u200b-\u200d\ufeff]/g, "")
      .replace(/\r/g, "")
      .split("\n")
      .map((line) => line.trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function formatNaturalParagraphs(value) {
    return preserveLines(value).split(/\n+/u).map((line) => line.trim()).filter(Boolean).join("\n\n");
  }

  function formatEnPost(value) {
    const lines = preserveLines(value)
      .replace(/[$＄][A-Za-z][A-Za-z0-9]{0,20}/gu, "")
      .split("\n")
      .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
      .filter(Boolean)
      .slice(0, 6);
  let body = lines.join("\n\n").trim();
  if (Array.from(body).length > 260) body = Array.from(body).slice(0, 260).join("").trim();
    return body;
  }

  function formatShortPost(value) {
    return formatNaturalParagraphs(value);
  }

  function simplifyPostRhetoric(value) {
    const text = preserveLines(value).replace(/^(?:我真的很好奇|说个暴论|卧槽卧槽卧槽|讲真|说句难听的|我有点想不通|这事真离谱|等等，这就有意思了|我突然意识到一件事|我越想越不对劲|这回我站这一边|我是真没想到|先说结论|别急，先看这件事|说实话我不服|这点太关键了|讲个事实|我真心觉得|我操我操我操)[，,。：:\s]*/u, "").trim();
    const body = text
      .replace(/(^|[。！？\n])(?:这|那|它|此事|这件事)?更像([^，,。！？\n]+?)[，,]\s*(?:而非|而不是)[^。！？\n]+/gu, "$1$2")
      .replace(/(^|[。！？\n])(?:这|那|它|此事|这件事)?不是[^，,。！？\n]+[，,]\s*而是([^。！？\n]+)/gu, "$1$2")
      .replace(/(^|[。！？\n])与其说[^，,。！？\n]+[，,]?\s*不如说([^。！？\n]+)/gu, "$1$2")
      .replace(/(^|[。！？\n])看似[^，,。！？\n]+[，,]?\s*其实([^。！？\n]+)/gu, "$1$2")
      .replace(/(^|[。！？\n，,])最硬的地方是[^。！？\n]+[。！？]/gu, "$1真硬啊。")
      .replace(/(^|[。！？\n，,])最(?:厉害|了不起|牛)的地方是[^。！？\n]+[。！？]/gu, "$1真厉害。")
      .replace(/[，,]这比[^。！？\n]+更能说明[^。！？\n]*分量([。！？])/gu, "，太有分量了$1")
      .replace(/[，,]这比[^。！？\n]+更能说明[^。！？\n]+([。！？])/gu, "$1");
    const revised = body;
    const emptyCoda = revised.match(/(^|[。！？\n])[^。！？\n]*(?:最.{1,8}的那一环|先跑的就是|最后买单的还是)[^。！？\n]*[。！？]?$/u);
    if (!emptyCoda) return revised;
    const cutoff = emptyCoda.index + (/[。！？]/u.test(emptyCoda[1]) ? 1 : 0);
    const remaining = preserveLines(revised.slice(0, cutoff));
    return remaining || revised;
  }

  function formatXThemePost(value) {
    const lines = preserveLines(value).split(/\n+/u).map((line) => line.trim()).filter(Boolean).slice(0, 2);
    if (lines.length >= 2) return `${lines[0]}\n\n${lines[1]}`;
    if (!lines.length) return "";
    const formatted = formatModelPost(lines[0]).split(/\n+/u).map((line) => line.trim()).filter(Boolean).slice(0, 2);
    return formatted.join("\n\n");
  }

  function formatModelPost(value) {
    return formatNaturalParagraphs(value);
  }

  function formatCompactPost(value) {
    return formatNaturalParagraphs(value);
  }

  function normalized(value) {
    return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  }

  function sameDraftText(left, right) {
    return Boolean(normalized(left)) && normalized(left) === normalized(right);
  }

  async function loadHistory() {
    let saved = null;
    try {
      // History is useful for deduplication, but it must never block posting.
      // Some X content-script contexts expose storage.get without allowing a
      // write, and a failed write should not create an endless retry loop.
      if (!globalThis.chrome?.storage?.local?.get) return true;
      saved = (await globalThis.chrome?.storage?.local?.get?.(HISTORY_KEY))?.[HISTORY_KEY];
    } catch (error) {
      history.sourceIds = [];
      history.published = [];
      return true;
    }
    history.sourceIds = Array.isArray(saved?.sourceIds) ? saved.sourceIds.map(String).slice(-10000) : [];
    history.published = Array.isArray(saved?.published) ? saved.published.filter((item) => item?.text).slice(-2000) : [];
    try {
      const legacy = JSON.parse(sessionStorage.getItem(USED_SOURCE_KEY) || "[]");
      if (Array.isArray(legacy)) history.sourceIds = [...new Set([...history.sourceIds, ...legacy.map(String)])].slice(-10000);
    } catch (error) {}
    await saveHistory();
    return true;
  }

  async function saveHistory() {
    try {
      await globalThis.chrome?.storage?.local?.set?.({ [HISTORY_KEY]: { sourceIds: history.sourceIds, published: history.published } });
      return true;
    } catch (error) { return false; }
  }

  function recentEntries() {
    return [...history.published, ...state.publishQueue].filter((item) => item?.text);
  }

  function isSubscriptionPromotion(value) {
    const text = preserveLines(value).replace(/\s+/gu, "");
    return /(?:订阅|subscribe|subscription).{0,24}(?:我|本人|我的|帖子|推文|内容|账号|频道|my|me|posts?|content|account)/iu.test(text)
      || /(?:欢迎|请|点击|点此|记得|开通|支持).{0,24}(?:订阅|subscribe)/iu.test(text);
  }

  function keepSourceItem(item) {
    if (!item?.text || isSubscriptionPromotion(item.text)) return false;
    if (state.postKind === POST_KIND_EN) {
      return item.sourceType === "news" && EN_NEWS_SOURCES.test(String(item.id || "")) && globalThis.XrcMarketProfile?.textMatchesEnglishMarket?.(item.text) !== false;
    }
    return Boolean(item?.sourceType === "news" && /^(?:aihot|evergreen|opinion|toutiao|zhihu|xtheme|mutual):/u.test(String(item.id || "")));
  }

  const EVERGREEN_TOPIC_ITEMS = [
    ["房地产", "房贷、租房和家庭现金流，普通人现在更该先算哪一笔账？", "看房先算每月现金流。\n\n月供之外还有物业、通勤和维修，预算只留一条缝，生活就容易被意外支出挤住。"],
    ["房地产", "买房最容易被忽略的成本，不在首付，而在长期现金流。", "买房最容易让人乐观的，是只盯着首付。\n\n月供要付很多年，真正难熬的是收入波动时还能不能照常生活。"],
    ["金融", "存款、消费和投资怎么排顺序，很多家庭缺的不是收入而是计划。", "家里的钱一到账就全分给消费和投资，手上很容易没余地。\n\n留出应急的钱，再安排长期目标，心里会踏实些。"],
    ["金融", "利率变化传到普通人的生活里，最先影响的往往是每月固定支出。", "利率变化听起来像大词，落到家里就是月供和存款收益。\n\n别只看宣传里的年化数字，把每个月实际进出的钱算清楚。"],
    ["育儿", "育儿最难的阶段，常常不是花钱，而是父母时间和精力怎么分配。", "带孩子最容易被忽略的成本是时间。\n\n接送、陪伴和生病请假都要有人负责，安排之前最好把这些事摊开讲。"],
    ["育儿", "孩子的兴趣班越报越多之前，先问一句：这真是孩子需要的吗？", "兴趣班排满周末，孩子可能连自己玩一会儿的时间都没了。\n\n报班前问问孩子想学什么，也看看家里能不能长期陪着练。"],
    ["赚钱", "想增加收入，先把一项能重复交付的小事做稳定，比追风口更实际。", "想多赚一点，先看手里哪件事能稳定交付。\n\n一次接单靠运气，客户愿意再来，才说明这份本事有价值。"],
    ["赚钱", "副业最容易高估的是收入，最容易低估的是获客、交付和售后。", "副业晒出来的常是收入，没晒出来的是找客户和处理售后。\n\n算收益时把花掉的时间也记上，数字会更接近真实。"],
    ["业务", "小生意最怕的不是没订单，而是每一单都没有留下可复用的经验。", "小生意每接一单都重新摸索，忙起来也很难轻松。\n\n把报价、交付和客户常问的问题记下来，下次才有东西可复用。"],
    ["业务", "做业务时把客户的抱怨记下来，常常比再做一轮宣传更有用。", "客户抱怨哪里麻烦，往往比一句好评更有用。\n\n把重复出现的问题改掉，老客户愿意留下来，宣传才不白做。"],
    ["消费", "便宜不等于省钱，真正该算的是使用频率和买错之后的成本。", "一件东西打折时很容易觉得自己赚了。\n\n买回去只用几次，省下的那点钱还抵不过占地方和重新购买的成本。"],
    ["教育", "家长焦虑最容易变成课程清单，但孩子真正缺的可能是稳定的练习时间。", "给孩子加课很容易，留出练习时间反而难。\n\n课程排得再满，回家没有消化和休息，进度表也只是家长看着安心。"],
    ["养老", "养老准备不是退休前才开始，家庭现金流和照护安排都要提前想。", "养老这件事，光算账户里有多少钱还不够。\n\n谁能陪诊、住在哪儿、日常花销由谁承担，也该早点和家人谈。"],
    ["职场", "工作越忙越要留下可交接的流程，否则忙碌只会变成下一次加班。", "工作一忙就靠记忆撑着，换个人接手又得从头问。\n\n把常见问题和操作步骤留一份，自己休息时也少被电话叫回去。"],
    ["生活", "很多家庭的压力不是某一笔大支出，而是每个月都在漏掉的小钱。", "家庭账本里最难发现的，常常是自动续费和随手下单。\n\n每月看一眼固定扣款，砍掉不用的项目，比盲目勒紧日常开销容易。"]
  ].map(([topic, text, fallbackText]) => ({
    id: `evergreen:${topic}:${text}`,
    sourceType: "news",
    source: "evergreen",
    sourceLabel: "常用社会观察",
    text,
    fallbackText,
    summary: `围绕${topic}的长期民生观察，可结合普通人的实际选择写出具体判断。`,
    url: "https://2aran.com/",
    sourcePageUrl: "https://2aran.com/"
  }));

  const X_THEME_TOPIC_ITEMS = [
    ["X", "时间线把回复顶到原帖前面之后，讨论经常接不上上下文。", "时间线把回复顶到前面，原帖上下文经常丢了。\n\n想看完整对话，还是得点进那条帖子。"],
    ["X", "关注页和推荐页混在一起时，想看的人反而更容易被冲走。", "关注页里掺进推荐之后，想看的账号更容易被冲走。\n\n想稳定看到某个人，还是得专门点进主页。"],
    ["Grok", "Grok 把依据写在句子旁边，比先甩结论再补链接更容易核对。", "Grok 把依据放在句子旁边，核对起来少翻一层。\n\n先给结论、链接藏在折叠里的回答，更像让人直接相信。"],
    ["xAI", "xAI 把模型和 X 的时间线放在一起，问答会带上正在发生的讨论。", "xAI 把模型和 X 的时间线放在一起，问答能碰到正在发生的讨论。\n\n实时不等于已经核对过，引用还是要能点开。"],
    ["Tesla", "电动车真正影响日常的，是家充能不能稳定过夜，不是宣传续航数字。", "电动车进家庭，先看家里能不能稳定过夜充电。\n\n宣传续航解决不了小区电桩排队。"],
    ["Tesla", "家用储能值钱的时候，是电价在峰谷之间差得开，而不是电池参数表更长。", "家用储能有没有用，看峰谷电价能不能拉开。\n\n电池参数表再长，电价贴在一起就省不下钱。"],
    ["Tesla", "机器人进工厂，先要能重复做同一道工序，再谈进家庭。", "工厂里的机器人，先看能不能把同一道工序重复做稳。\n\n进家庭之前，这条还没过。"],
    ["SpaceX", "火箭能不能重复飞，比单次发射画面更决定发射还能不能排上。", "火箭能不能再飞一次，比单次发射画面更决定后面还能不能排上。\n\n回收失败一次，后面的窗口就要重排。"],
    ["星链", "星链解决的是地面网络到不了的地方，城市里已经有宽带时它不是默认选项。", "星链补的是地面网络到不了的地方。\n\n城里已经有宽带时，它不是第一选择。"],
    ["Neuralink", "脑机接口现在能讨论的是已公开的植入和信号，不是未宣布的能力。", "脑机接口现在能谈的，是已经公开的植入和读出的信号。\n\n没宣布的能力，不能当成已经做到。"],
    ["The Boring Company", "地下隧道值不值得挖，要看两端出入口能不能接上现有的路，不是看洞有多长。", "隧道值不值得挖，看两端出入口能不能接上现有的路。\n\n洞挖得再长，出口还在堵，车还是出不来。"],
    ["X", "长帖折叠之后，第一句就要把判断说完，后面的展开才有人点开。", "长帖一折叠，第一句就得把判断说完。\n\n后面的展开，是给愿意点开的人看的。"]
  ].map(([topic, text, fallbackText]) => ({
    id: `xtheme:${topic}:${text}`,
    sourceType: "news",
    source: "xtheme",
    sourceLabel: "X主题",
    text,
    fallbackText,
    summary: `围绕${topic}的产品与使用方式写一条文字卡片。只使用已经公开的产品事实，不编造财报、销量和未宣布的能力。`,
    url: "https://x.com/",
    sourcePageUrl: "https://x.com/"
  }));

  function buildXThemeFallback(item) {
    const topic = String(item?.text || "X主题").replace(/[？?！!。]+$/u, "").trim().slice(0, 36) || "X主题";
    return { topic, text: formatXThemePost(item?.fallbackText || "") };
  }

  function buildEvergreenFallback(item) {
    const topic = String(item?.text || "常用社会观察").replace(/[？?！!。]+$/u, "").trim().slice(0, 36) || "常用社会观察";
    return { topic, text: formatShortPost(item?.fallbackText || "") };
  }

  function keepPublishItem(item) {
    return keepSourceItem(item) && item.draftPolicyVersion === DRAFT_POLICY_VERSION;
  }

  function filterPromotionalSources() {
    const previousDraft = state.currentPost;
    const retained = (items) => Array.isArray(items) ? items.filter(keepSourceItem).map((item) => {
      const source = item.source || String(item.id).split(":")[0];
      return { ...item, source, sourceLabel: item.sourceLabel || sourceLabel(source), sourcePageUrl: item.sourcePageUrl || item.sourceUrl || item.url || "" };
    }) : [];
    state.sourceQueue = retained(state.sourceQueue);
    state.publishQueue = retained(state.publishQueue).filter(keepPublishItem).map(item => withPostFormat(item, state.postKind));
    if ((state.currentPost && !state.currentSourceId) || (state.currentSourceId && !state.publishQueue.some((item) => item.id === state.currentSourceId))) {
      state.retiredDraftText = previousDraft;
      state.currentPost = "";
      state.currentSourceId = "";
      state.lastError = "";
    }
  }

  function requestSourceRewrite(sourceText, recentTopics, item = null, avoidPost = "", avoidReason = "", recentOpenings = [], recentEndings = [], lengthMode = "regular") {
    return new Promise((resolve, reject) => {
      if (!globalThis.chrome?.runtime?.sendMessage) {
        reject(new Error("改写只在已安装的 Chrome 扩展中可用"));
        return;
      }
      const sent = chrome.runtime.sendMessage({ type: "xrc-ai-news-rewrite", title: sourceText, summary: item?.summary, source: item?.source, recentTopics, recentOpenings, recentEndings, avoidPost, avoidReason, lengthMode, postKind: state.postKind, interactionMarket: state.postKind === POST_KIND_EN ? "en" : "zh" }, (response) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) {
          reject(new Error(runtimeError.message || "无法连接改写服务"));
          return;
        }
        if (!response?.ok || (!response.post && !response.skip)) {
          reject(new Error(response?.error || "模型没有返回可用改写"));
          return;
        }
        resolve({ post: String(response.post || ""), topic: String(response.topic || ""), skip: Boolean(response.skip) });
      });
      if (sent && typeof sent.catch === "function") sent.catch(() => {});
    });
  }

  function requestNewsSources(tier = "all") {
    return new Promise((resolve, reject) => {
      if (!globalThis.chrome?.runtime?.sendMessage) return reject(new Error("热点取材只在 Chrome 扩展中可用"));
      const sent = chrome.runtime.sendMessage({ type: "xrc-ai-news-sources", tier }, (response) => {
        const error = chrome.runtime.lastError;
        if (error || !response?.ok) return reject(new Error(error?.message || response?.error || "热点来源读取失败"));
        resolve({ items: Array.isArray(response.items) ? response.items : [], errors: Array.isArray(response.errors) ? response.errors : [] });
      });
      if (sent && typeof sent.catch === "function") sent.catch(() => {});
    });
  }

  function shuffleNewsItems(items, random = Math.random) {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  async function collectXThemeBatch() {
    const batchTarget = sessionBatchSize(Math.random, state.schedulePace);
    emit(`正在准备本批 ${batchTarget} 条 X 主题文字卡片…`);
    rewriteServiceError = "";
    rewriteRejections = [];
    const used = readUsedSourceIds();
    const fresh = shuffleNewsItems(X_THEME_TOPIC_ITEMS).filter((item) => !used.has(item.id));
    const reusable = () => shuffleNewsItems(X_THEME_TOPIC_ITEMS).map((item, index) => ({
      ...item,
      id: `${item.id}:reuse:${Math.floor(Date.now() / 86400000)}:${index}`,
      summary: `${item.summary} 这是同一主题的再次取材，必须换一个具体切口，避免重复近期卡片。`
    }));
    state.sourceQueue = (fresh.length ? fresh : reusable()).slice(0, Math.max(batchTarget * 2, 12));
    if (state.sourceQueue.length) await buildPublishList(batchTarget);
    if (state.publishQueue.length < batchTarget && fresh.length && !state.stopping && !rewriteServiceError) {
      emit("X 主题已写过，换切口继续补满本批…");
      state.sourceQueue = reusable().slice(0, Math.max(batchTarget * 2, 12));
      await buildPublishList(batchTarget - state.publishQueue.length);
    }
    if (!state.publishQueue.length && !state.stopping) {
      const rejected = [...new Set(rewriteRejections)].slice(-5).join("；");
      throw new Error(`本轮未写出 X 主题卡片${rejected ? `；未通过：${rejected}` : ""}${state.lastError ? `；改写：${state.lastError}` : ""}`);
    }
    state.lastError = "";
    return state.publishQueue.length;
  }


  const MUTUAL_BANNED_RE = /我都看|我挨个回|我会回复|我都会回|必回|秒回|求关注|求互关|互粉|关注我|回关/u;

  function formatMutualPost(value) {
    const lines = preserveLines(value)
      .replace(/[#＃][^\s#＃]+/gu, "")
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/u, "").trim());
    const body = lines.join("\n").replace(/\n{3,}/gu, "\n\n").trim();
    if (!body || MUTUAL_BANNED_RE.test(body)) return "";
    const trimmed = body.split("\n").slice(0, 7).join("\n").trim();
    return `${trimmed}\n\n${MUTUAL_TAGS}`;
  }

  function mutualPeriod(at = Date.now()) {
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", hour: "2-digit", hour12: false }).format(new Date(at))) % 24;
    if (hour < 5) return "深夜";
    if (hour < 9) return "早上";
    if (hour < 12) return "上午";
    if (hour < 14) return "中午";
    if (hour < 18) return "下午";
    return "晚上";
  }

  const MUTUAL_TOPIC_ITEMS = [
    ["打招呼", "路过打个卡，今天有人在线吗", "路过打个卡\n\n今天有人在线吗"],
    ["打招呼", "报到：刷到这条的都算认识了", "报个到，刷到这条的都算认识了\n\n留个言让我知道你来过"],
    ["打招呼", "问一句最近过得怎么样", "最近还好吗\n\n随便说一句就行"],
    ["抛话题", "问大家今天最想吐槽的一件小事", "今天最想吐槽的一件小事是什么？\n\n评论区聊两句"],
    ["抛话题", "问大家现在在做什么、在忙什么", "现在手上在忙什么？\n\n说一个就行"],
    ["抛话题", "问大家最近发现的一个好用的小东西", "最近发现了什么好用的小东西？\n\n分享一个，我先蹲着"],
    ["邀请互动", "邀请新朋友在评论区留一句话", "新来的朋友，留一句话吧\n\n不用自我介绍，随便聊"],
    ["邀请互动", "邀请大家用一个词形容今天", "用一个词形容今天\n\n我先来：还行"],
    ["自我介绍", "一句话自我介绍，邀请同路人认识", "平时聊聊 AI、折腾小东西、偶尔发疯\n\n同路人评论区认识一下"],
    ["自我介绍", "说自己平时爱聊什么，问对方呢", "我平时爱聊 AI 和一些没用的小事\n\n你们呢？"],
    ["夸人感谢", "感谢这周在评论区聊过天的朋友", "这周评论区聊过天的朋友，谢了\n\n下周继续"],
    ["夸人感谢", "夸一下总在评论区接话的朋友", "评论区总能接住话的朋友，真的有点厉害\n\n继续保持"]
  ].map(([action, text, fallbackText], index) => ({
    id: `mutual:${action}:${index}`,
    sourceType: "news",
    source: "mutual",
    sourceLabel: "互关",
    action,
    text,
    fallbackText,
    summary: `本次动作：${action}。要点：${text}`,
    url: "https://x.com/",
    sourcePageUrl: "https://x.com/"
  }));

  function buildMutualFallback(item) {
    const topic = `${item?.action || "互关"}：${String(item?.text || "").slice(0, 24)}`;
    return { topic, text: formatMutualPost(item?.fallbackText || "") };
  }

  async function collectMutualBatch() {
    const batchTarget = sessionBatchSize(Math.random, state.schedulePace);
    emit(`正在准备本批 ${batchTarget} 条互关短帖…`);
    rewriteServiceError = "";
    rewriteRejections = [];
    const period = mutualPeriod();
    const day = Math.floor(Date.now() / 86400000);
    const items = shuffleNewsItems(MUTUAL_TOPIC_ITEMS).map((item, index) => ({
      ...item,
      id: `${item.id}:${day}:${index}`,
      summary: `${item.summary}。当前时段：北京时间${period}。`
    }));
    const used = readUsedSourceIds();
    state.sourceQueue = items.filter((item) => !used.has(item.id)).slice(0, Math.max(batchTarget * 2, 6));
    if (state.sourceQueue.length) await buildPublishList(batchTarget);
    if (!state.publishQueue.length && !state.stopping) {
      const rejected = [...new Set(rewriteRejections)].slice(-5).join("；");
      throw new Error(`本轮未写出互关短帖${rejected ? `；未通过：${rejected}` : ""}${state.lastError ? `；改写：${state.lastError}` : ""}`);
    }
    state.lastError = "";
    return state.publishQueue.length;
  }

  async function collectEnNewsBatch() {
    const batchTarget = sessionBatchSize(Math.random, state.schedulePace);
    emit(`正在准备本批 ${batchTarget} 条 EN 发帖稿…`);
    rewriteServiceError = "";
    rewriteRejections = [];
    const used = readUsedSourceIds();
    const errors = [];
    let result;
    try {
      result = await requestNewsSources("en");
    } catch (error) {
      throw new Error(`英文热点来源读取失败：${error?.message || "未知错误"}`);
    }
    errors.push(...(result.errors || []));
    const items = shuffleNewsItems(result.items.filter((entry) => keepSourceItem(entry)).filter((entry) => !used.has(entry.id)));
    state.sourceQueue = items.slice(0, Math.max(batchTarget * 2, 12));
    if (state.sourceQueue.length) await buildPublishList(batchTarget);
    if (!state.publishQueue.length && !state.stopping) {
      const rejected = [...new Set(rewriteRejections)].slice(-5).join("；");
      throw new Error(`本轮未写出 EN 发帖稿${rejected ? `；未通过：${rejected}` : ""}${errors.length ? `；来源：${errors.slice(0, 3).join("；")}` : ""}${state.lastError ? `；改写：${state.lastError}` : ""}`);
    }
    state.lastError = "";
    return state.publishQueue.length;
  }

  async function collectNewsFallback() {
    if (state.postKind === POST_KIND_MUTUAL) return collectMutualBatch();
    if (state.postKind === POST_KIND_X) return collectXThemeBatch();
    if (state.postKind === POST_KIND_EN) return collectEnNewsBatch();
    const batchTarget = sessionBatchSize(Math.random, state.schedulePace);
    emit(`正在准备本批 ${batchTarget} 条待发稿…`);
    rewriteServiceError = "";
    rewriteRejections = [];
    const used = readUsedSourceIds();
    const errors = [];
    const sourceCounts = [];
    for (const tier of ["external", "aihot"]) {
      if (state.stopping || state.publishQueue.length >= batchTarget || rewriteServiceError) break;
      if (tier === "aihot") emit(`知乎、头条尚未写满本批（${sourceCounts.join("；") || "来源读取失败"}），正在读取 AI HOT…`);
      let result;
      try { result = await requestNewsSources(tier); }
      catch (error) { errors.push(`${tier === "aihot" ? "AI HOT" : "头条、知乎"}：${error?.message || "读取失败"}`); continue; }
      errors.push(...result.errors);
      const sources = tier === "aihot" ? ["aihot"] : ["zhihu", "toutiao"];
      for (const source of sources) {
        if (state.publishQueue.length >= batchTarget || state.stopping || rewriteServiceError) break;
        const parsed = result.items.filter((item) => item?.source === source && keepSourceItem(item));
        const items = shuffleNewsItems(parsed.filter((item) => !used.has(item.id)));
        sourceCounts.push(`${sourceLabel(source)} ${parsed.length} 条，未用 ${items.length} 条`);
        state.sourceQueue = items.slice(0, Math.max(batchTarget * 2, 12));
        if (state.sourceQueue.length) await buildPublishList(batchTarget - state.publishQueue.length);
      }
    }
    if (!state.publishQueue.length && !state.stopping) {
      emit(rewriteServiceError ? `改写服务异常（${rewriteServiceError}），正在检查本地常用社会观察…` : "热点尚未写出可发内容，正在改写常用社会观察…");
      const used = readUsedSourceIds();
      const freshEvergreen = shuffleNewsItems(EVERGREEN_TOPIC_ITEMS).filter((item) => !used.has(item.id));
      const reusableEvergreen = () => shuffleNewsItems(EVERGREEN_TOPIC_ITEMS).map((item, index) => ({
        ...item,
        id: `${item.id}:reuse:${Math.floor(Date.now() / 86400000)}:${index}`,
        summary: `${item.summary} 这是常用主题的再次取材，必须换一个具体角度，避免重复近期发帖。`
      }));
      state.sourceQueue = (freshEvergreen.length ? freshEvergreen : reusableEvergreen()).slice(0, Math.max(batchTarget * 2, 15));
      if (state.sourceQueue.length) await buildPublishList(batchTarget);
      if (state.publishQueue.length < batchTarget && freshEvergreen.length && !state.stopping && !rewriteServiceError) {
        emit("常用主题已写过，换角度继续补满本批…");
        state.sourceQueue = reusableEvergreen().slice(0, Math.max(batchTarget * 2, 15));
        await buildPublishList(batchTarget - state.publishQueue.length);
      }
    }
    if (!state.publishQueue.length && !state.stopping) {
      const rejected = [...new Set(rewriteRejections)].slice(-5).join("；");
      const newsAttempts = rewriteRejections.filter((entry) => !entry.startsWith("常用社会观察：")).length;
      throw new Error(`本轮未写出可发内容。来源：${sourceCounts.join("；") || "无"}；热点实际尝试 ${newsAttempts} 条${errors.length ? `；读取异常：${errors.join("；")}` : ""}${rejected ? `；未通过：${rejected}` : ""}${state.lastError ? `；改写：${state.lastError}` : ""}`);
    }
    state.lastError = "";
    return state.publishQueue.length;
  }

  async function buildPublishList(limit = 20) {
    filterPromotionalSources();
    const used = readUsedSourceIds();
    const pending = state.sourceQueue.filter((item) => !used.has(item.id) && !state.publishQueue.some((done) => done.id === item.id));
    const total = pending.length;
    let evergreenModelCandidates = 0;
    for (const [index, item] of pending.entries()) {
      if (state.stopping) return state.publishQueue.length;
      if (state.publishQueue.length >= limit) break;
      emit(`已取得${sourceLabel(item.source)}素材，正在改写第 ${index + 1}/${total} 条`);
      let text = "";
      let topic = "";
      let reason = "";
      const cardIndex = history.published.filter((entry) => entry.imageStyle === "text-card").length
        + state.publishQueue.filter((entry) => entry.mediaMode === "image" && entry.imageStyle === "text-card").length;
      const postFormat = choosePostFormat(Math.random, cardIndex, state.postKind);
      try {
        const recentTopics = recentEntries().map((entry) => entry.topic).filter(Boolean).slice(-30);
        const recentOpenings = recentEntries().map((entry) => preserveLines(entry.text).split("\n").find(Boolean)).filter(Boolean).slice(-8);
        const recentEndings = recentEntries().map((entry) => preserveLines(entry.text).split("\n").filter(Boolean).at(-1)).filter(Boolean).slice(-8);
        const tryModel = item.source === "xtheme" || item.source === "mutual"
          ? !rewriteServiceError
          : item.source !== "evergreen" || (!rewriteServiceError && evergreenModelCandidates++ < 3);
        if (tryModel) {
          const result = await requestSourceRewrite(item.text, recentTopics, item, "", "", recentOpenings, recentEndings, postFormat.lengthMode);
          if (result.skip) {
            reason = item.source === "mutual" ? "模型未返回互关草稿" : item.source === "xtheme" ? "模型未返回 X 主题草稿" : item.source === "evergreen" ? "模型未返回常用社会观察草稿" : "主题与近期内容重复或素材不足";
          } else {
            const rewritten = state.postKind === POST_KIND_EN ? formatEnPost(result.post) : simplifyPostRhetoric(result.post);
            text = state.postKind === POST_KIND_MUTUAL
              ? formatMutualPost(rewritten)
              : state.postKind === POST_KIND_X
              ? formatXThemePost(rewritten)
              : state.postKind === POST_KIND_EN
              ? rewritten
              : (postFormat.lengthMode === "compact" ? formatCompactPost : formatModelPost)(rewritten);
            topic = String(result.topic || item.text).trim().slice(0, 60);
            if (state.postKind === POST_KIND_EN && globalThis.XrcMarketProfile?.textHasCjk?.(text)) {
              reason = "正文含 CJK，未通过 EN 发帖门禁";
              text = "";
            }
            if (!text && !reason) reason = state.postKind === POST_KIND_MUTUAL ? "正文为空或含承诺话术" : "模型未返回正文";
          }
        }
      } catch (error) {
        reason = error?.message || "改写失败";
        state.lastError = reason;
        rewriteServiceError = reason;
      }
      if (state.stopping) return state.publishQueue.length;
      if ((item.source === "evergreen" || item.source === "xtheme" || item.source === "mutual") && (reason || !text)) {
        const fallback = item.source === "mutual" ? buildMutualFallback(item) : item.source === "xtheme" ? buildXThemeFallback(item) : buildEvergreenFallback(item);
        const fallbackReason = !fallback.text ? "没有正文" : recentEntries().some((entry) => sameDraftText(entry.text, fallback.text)) ? "正文与已发内容完全相同" : "";
        if (!fallbackReason) {
          text = postFormat.lengthMode === "compact" && item.source !== "mutual" ? formatCompactPost(fallback.text) : fallback.text;
          topic = fallback.topic;
          reason = "";
          emit(item.source === "mutual" ? "模型暂未返回合适草稿，已切换本地互关短帖" : item.source === "xtheme"
            ? (rewriteServiceError ? `改写服务异常（${rewriteServiceError}），已切换本地 X 主题卡片` : "模型暂未返回合适草稿，已切换本地 X 主题卡片")
            : (rewriteServiceError ? `改写服务异常（${rewriteServiceError}），已切换本地常用社会观察内容` : "模型暂未返回合适草稿，已切换常用社会观察兜底内容"));
        } else reason = `本地兜底${fallbackReason}`;
      }
      if (reason) {
        rewriteRejections.push(`${sourceLabel(item.source)}：${reason}`);
        emit(`${sourceLabel(item.source)}第 ${index + 1}/${total} 条未通过：${reason}；继续尝试下一条`);
        if (rewriteServiceError && item.source !== "evergreen" && item.source !== "xtheme" && item.source !== "mutual") break;
        continue;
      }
      state.publishQueue.push({ id: item.id, text, topic, ...postFormat, sourceText: item.text, sourceSummary: item.summary || "", sourceType: item.source === "evergreen" ? "evergreen" : "news", draftPolicyVersion: DRAFT_POLICY_VERSION, source: item.source, sourceLabel: item.sourceLabel || sourceLabel(item.source), sourceUrl: item.url || "", sourcePageUrl: item.sourcePageUrl || item.url || "" });
      await savePublishList();
      await rememberUsedSourceId(item.id);
      emit(`待发列表 ${state.publishQueue.length}/${total} 条。列表发完前不会重新抓取`);
    }
    state.sourceQueue = [];
    await savePublishList();
    return state.publishQueue.length;
  }

  function readUsedSourceIds() {
    const published = new Set(history.published.map((item) => String(item.sourceId || "")).filter(Boolean));
    const queued = new Set(state.publishQueue.map((item) => String(item.id || "")).filter(Boolean));
    return new Set(history.sourceIds.filter((id) => !/^(?:aihot|evergreen|opinion|toutiao|zhihu|xtheme|mutual|hn|bbcworld|bbctech):/u.test(id) || published.has(id) || queued.has(id)).concat([...published, ...queued]));
  }

  async function rememberUsedSourceId(id) {
    if (!id) return;
    const ids = readUsedSourceIds();
    ids.add(String(id));
    const previous = history.sourceIds;
    history.sourceIds = [...ids].slice(-10000);
    if (!await saveHistory()) {
      history.sourceIds = previous;
      throw new Error("发帖历史保存失败，已暂停这条素材");
    }
  }

  function sourceLabel(source) {
    return { aihot: "AI HOT", evergreen: "常用社会观察", opinion: "2aran 舆情分析", toutiao: "今日头条", zhihu: "知乎", xtheme: "X主题", mutual: "互关", hn: "Hacker News", bbcworld: "BBC World", bbctech: "BBC Tech" }[source] || "热点";
  }

  function publishedKind(item) {
    if (item?.postKind === POST_KIND_PREMIUM || item?.postKind === POST_KIND_X || item?.postKind === POST_KIND_MUTUAL || item?.postKind === POST_KIND_NORMAL || item?.postKind === POST_KIND_EN) return item.postKind;
    if (item?.source === "mutual") return POST_KIND_MUTUAL;
    if (item?.source === "xtheme") return POST_KIND_X;
    return POST_KIND_NORMAL;
  }

  function listPublished(kind, limit = 8) {
    const selected = normalizePostKind(kind);
    const size = Math.min(20, Math.max(1, Number(limit) || 8));
    return history.published
      .filter((item) => item?.text && publishedKind(item) === selected)
      .slice(-size)
      .reverse();
  }

  async function rememberPublishedPost(sourceId, text, topic, item = null) {
    const at = Date.now();
    history.published.push({
      sourceId: String(sourceId || `local-${at}`),
      postKind: normalizePostKind(state.postKind),
      text,
      topic,
      imageStyle: item?.imageStyle || "",
      cardVariant: item?.cardVariant || "",
      source: item?.source || "",
      sourceLabel: item?.sourceLabel || sourceLabel(item?.source),
      sourceUrl: item?.sourceUrl || "",
      sourcePageUrl: item?.sourcePageUrl || "",
      sourceTitle: item?.sourceText || "",
      at
    });
    history.published = history.published.slice(-2000);
    if (sourceId) await rememberUsedSourceId(sourceId);
    else if (!await saveHistory()) throw new Error("发帖历史保存失败，已暂停这条素材");
  }

  async function leaveFor(url, status) {
    const target = new URL(url, window.location.origin);
    const targetPath = target.pathname.replace(/\/+$/u, "");
    const currentPath = () => window.location.pathname.replace(/\/+$/u, "");
    if (currentPath() === targetPath) {
      state.navigating = false;
      return;
    }
    state.navigating = true;
    state.running = true;
    await savePublishList();
    emit(status);
    window.location.assign(`${target.pathname}${target.search}`);
    const arrived = await waitUntil(() => currentPath() === targetPath, 20000);
    if (arrived) state.navigating = false;
  }

  async function ensureSources() {
    if (!shouldCollect()) return state.publishQueue.length;
    if (!state.stopping) await collectNewsFallback();
    if (state.stopping) return state.publishQueue.length;
    if (!state.publishQueue.length) throw new Error(state.postKind === POST_KIND_MUTUAL ? "互关短帖没有形成可发草稿" : state.postKind === POST_KIND_X ? "X 主题没有形成可发草稿" : state.postKind === POST_KIND_EN ? "EN 发帖没有形成可发草稿" : "热点没有形成可发草稿");
    state.lastError = "";
    await savePublishList();
    await leaveFor("/home", `待发 ${state.publishQueue.length} 条，回到首页发送`);
    return state.publishQueue.length;
  }

  function collectTopicContext() {
    const seen = new Set();
    const items = [];
    const add = (label, value) => {
      const text = String(value || "").replace(/\s+/gu, " ").trim().slice(0, 260);
      if (text.length < 8 || seen.has(text)) return;
      seen.add(text);
      items.push(`${label}：${text}`);
    };
    document.querySelectorAll('[data-testid="trend"]').forEach((node) => add("趋势", textOf(node)));
    document.querySelectorAll('article[data-testid="tweet"] [data-testid="tweetText"]').forEach((node) => add("时间线", textOf(node)));
    return items.slice(0, 14).join("\n");
  }

  function visible(node) {
    const rect = node?.getBoundingClientRect?.();
    return Boolean(node && (!rect || (rect.width > 0 && rect.height > 0)));
  }

  function findHomeTextarea() {
    const excluded = '[role="dialog"], [role="article"], article, #x-reply-clipboard-panel';
    const editors = Array.from(document.querySelectorAll("main textarea")).filter(editor =>
      visible(editor) && !editor.closest(excluded) && ["placeholder", "aria-label"].some(key =>
        /^(?:What['’]s happening\?|有什么新鲜事[?？])$/iu.test(editor.getAttribute(key)?.trim())));
    if (editors.length !== 1) return null;
    const [editor] = editors;
    for (let container = editor.parentElement; container && container.tagName !== "MAIN"; container = container.parentElement) {
      if (container.querySelector("article, [role=article]")) break;
      const buttons = Array.from(container.querySelectorAll("button")).filter(button =>
        visible(button) && !button.closest(excluded) && /^(?:Post|发帖|发布|发推)$/iu.test(textOf(button)));
      if (buttons.length > 1) return null;
      if (buttons.length === 1) return { editor, submit: buttons[0], container };
    }
    return null;
  }

  function findInlineComposer() {
    const editors = Array.from(document.querySelectorAll(POST_EDITOR_SELECTOR));
    const visibleSubmits = Array.from(document.querySelectorAll('[data-testid="tweetButtonInline"]'))
      .filter((button) => visible(button) && !button.closest('[role="dialog"]') && !button.closest("article"));
    for (const editor of editors) {
      if (!visible(editor) || editor.closest('[role="dialog"]') || editor.closest("article")) continue;
      let container = editor.parentElement;
      for (let depth = 0; depth < 30 && container && container !== document.body; depth += 1, container = container.parentElement) {
        const submit = container.querySelector?.('[data-testid="tweetButtonInline"]');
        if (submit && visible(submit) && !submit.closest('[role="dialog"]') && !submit.closest("article")) {
          return { editor, submit, container };
        }
      }
      const editorRect = editor.getBoundingClientRect?.();
      const submit = visibleSubmits
        .map((button) => ({ button, rect: button.getBoundingClientRect?.() }))
        .sort((left, right) => Math.abs((left.rect?.top || 0) - (editorRect?.bottom || 0)) - Math.abs((right.rect?.top || 0) - (editorRect?.bottom || 0)))[0]?.button;
      if (submit) return { editor, submit, container: submit.parentElement };
    }
    return findHomeTextarea();
  }

  function submitEnabled(button) {
    return Boolean(button && !button.disabled && button.getAttribute("aria-disabled") !== "true");
  }

  function composerHasMedia(composer = findInlineComposer()) {
    return Boolean(composer?.container?.querySelector?.('[data-testid="attachments"] img, [data-testid="tweetPhoto"] img, [data-testid="attachments"] video, [data-testid="tweetPhoto"] video, img[src^="blob:"], video, [aria-label="Remove media"], [aria-label="移除媒体"]'));
  }

  function composerImageInput(composer = findInlineComposer()) {
    const selector = 'input[data-testid="fileInput"][type="file"], input[type="file"][accept*="image"]';
    return composer?.container?.querySelector?.(selector) || Array.from(document.querySelectorAll(selector))
      .find((input) => !input.closest('[role="dialog"]') && !input.closest("article")) || null;
  }

  function dataUrlToFile(dataUrl, name) {
    const [head, body = ""] = String(dataUrl).split(",");
    const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
    return new File([bytes], name, { type: /data:([^;]+)/.exec(head)?.[1] || "image/png" });
  }

  // 文字图片：优先用小红书式 3:4 排版（标题、分段、页码，最多 4 张），失败再退回单张横版卡片
  async function buildTextImageFiles(postText, item) {
    if (state.postKind === POST_KIND_PREMIUM && root.XrcXhsCards?.render) {
      try {
        const pages = await root.XrcXhsCards.render(postText);
        if (pages.length) return pages.map((page, index) => dataUrlToFile(page, `text-image-${Date.now()}-${index + 1}.png`));
      } catch {}
    }
    return [await root.XInteractionPostImage.createPostCard(
      postText,
      item?.topic || "话题观察",
      item?.cardVariant || "paper",
      state.postKind === POST_KIND_X ? { align: "center" } : {}
    )];
  }

  async function attachPostImage(postText, item) {
    const input = composerImageInput();
    if (!input) return "页面没有图片上传入口，已改为纯文字";
    if (!root.XInteractionPostImage?.createPostCard) return "配图模块未加载，已改为纯文字";
    if (typeof DataTransfer !== "function") return "浏览器不支持自动选择图片，已改为纯文字";
    try {
      const files = await buildTextImageFiles(postText, item);
      const transfer = new DataTransfer();
      files.forEach((file) => transfer.items.add(file));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      const preview = await waitUntil(() => composerHasMedia(), 15000);
      return preview ? "已配图" : "配图预览未确认";
    } catch (error) {
      return `配图失败，已改为纯文字：${String(error?.message || "未知错误").slice(0, 80)}`;
    }
  }

  function realClick(element) {
    element?.scrollIntoView?.({ block: "center", behavior: "auto" });
    element?.dispatchEvent?.(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
    element?.dispatchEvent?.(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
    element?.click?.();
  }

  async function waitUntil(predicate, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (!state.stopping && Date.now() < deadline) {
      if (predicate()) return true;
      await wait(Math.min(200, Math.max(0, deadline - Date.now())));
    }
    return false;
  }

  async function waitForHomeComposer(timeoutMs) {
    const found = await waitUntil(() => homePath() && Boolean(findInlineComposer()), timeoutMs);
    if (!found) return false;
    await wait(500);
    return homePath() && Boolean(findInlineComposer());
  }

  function requestDraftFill(text, { clear = false, scope = "post", forceDraft = false } = {}) {
    const requestId = `post_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        window.removeEventListener("message", onMessage);
        resolve(result);
      };
      function onMessage(event) {
        if (event.source !== window || event.data?.channel !== DRAFT_CHANNEL || event.data?.direction !== "response" || event.data?.requestId !== requestId) return;
        finish(event.data.result || { ok: false, reason: "compose-failed" });
      }
      window.addEventListener("message", onMessage);
      window.postMessage({ channel: DRAFT_CHANNEL, direction: "request", requestId, text, clear, forceDraft, scope }, "*");
      wait(3500).then(() => finish({ ok: false, reason: "compose-timeout" }));
    });
  }

  function isReplyDialog(dialog) {
    if (!dialog) return false;
    const button = dialog.querySelector?.('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]');
    const label = textOf(button);
    if (/^(?:Reply|回复)$/iu.test(label)) return true;
    return /Replying to|正在回复|Tweet your reply|发布你的回复/iu.test(textOf(dialog).slice(0, 240));
  }

  function findComposeDialog() {
    return Array.from(document.querySelectorAll('[role="dialog"]')).find((dialog) => {
      if (isReplyDialog(dialog)) return false;
      const editor = dialog.querySelector(POST_EDITOR_SELECTOR);
      return visible(editor) && !editor.closest("article");
    }) || null;
  }

  function replyDialogOpen() {
    return Array.from(document.querySelectorAll('[role="dialog"]')).some((dialog) => isReplyDialog(dialog) && dialog.querySelector(POST_EDITOR_SELECTOR));
  }

  // 互动数据盘点只把文案写入发帖框。这里不点击发送按钮。
  async function fillPostDraft(text) {
    const phrase = String(text || "").replace(/\u200b/g, "").trim();
    if (!phrase) return { ok: false, sent: false, reason: "empty" };
    if (state.running || state.loopPromise) return { ok: false, sent: false, reason: "poster-running" };
    if (replyDialogOpen()) return { ok: false, sent: false, reason: "reply-dialog-open" };
    let inline = findInlineComposer();
    if (!inline) {
      const opener = document.querySelector('[data-testid="SideNav_NewTweet_Button"]');
      if (!opener && !findComposeDialog()) return { ok: false, sent: false, reason: "no-composer" };
      if (opener && !findComposeDialog()) opener.click();
      const opened = await waitUntil(() => Boolean(findInlineComposer() || findComposeDialog()), 8000);
      if (!opened) return { ok: false, sent: false, reason: "no-composer" };
      inline = findInlineComposer();
    }
    const dialog = inline ? null : findComposeDialog();
    const editor = inline?.editor || dialog?.querySelector(POST_EDITOR_SELECTOR);
    if (!editor) return { ok: false, sent: false, reason: "no-composer" };
    const existing = editorText(editor);
    if (existing && existing !== phrase) return { ok: false, sent: false, reason: "composer-not-empty" };
    if (existing === phrase) return { ok: true, sent: false, reason: "already-filled", seen: existing };
    const filled = await requestDraftFill(phrase, { scope: inline ? "post" : "compose" });
    const live = findInlineComposer()?.editor || findComposeDialog()?.querySelector(POST_EDITOR_SELECTOR) || editor;
    const seen = editorText(live);
    const ok = Boolean(filled?.ok) && seen === phrase;
    return { ok, sent: false, reason: ok ? "" : (filled?.reason || "compose-failed"), seen };
  }

  function successNoticeNodes() {
    return Array.from(document.querySelectorAll('[data-testid="toast"], [role="alert"], [role="status"], [data-slot="toast"]'))
      .filter((node) => !node.closest?.('article, [role="article"], #x-reply-clipboard-panel') && SUCCESS_NOTICE_RE.test(textOf(node)));
  }

  function duplicatePostNoticeNodes() {
    const semantic = Array.from(document.querySelectorAll('[data-testid="toast"], [role="alert"], [role="status"], [data-testid="inlineError"]'))
      .filter((node) => DUPLICATE_POST_RE.test(textOf(node)));
    if (semantic.length) return semantic;
    return Array.from(document.querySelectorAll('main span, main div'))
      .filter((node) => DUPLICATE_POST_RE.test(Array.from(node.childNodes || [])
        .filter((child) => child.nodeType === 3)
        .map((child) => child.textContent)
        .join(" ")));
  }

  async function skipDuplicatePost() {
    const cleared = await requestDraftFill("", { clear: true });
    if (!cleared.ok || editorText(findInlineComposer()?.editor)) {
      state.errors += 1;
      state.lastError = "重复内容仍留在发帖框，正在清空";
      state.nextPostAt = Date.now() + RETRY_INTERVAL_MS;
      await savePublishList();
      emit(`${state.lastError}；1 分钟后重试清空`);
      return false;
    }
    const skippedId = state.currentSourceId;
    if ((skippedId && state.publishQueue[0]?.id === skippedId) || sameDraftText(state.publishQueue[0]?.text, state.currentPost)) state.publishQueue.shift();
    try {
      globalThis.XrcCommunityReceipt?.report({ task: "tweet-post", result: "skipped", targetId: skippedId || "", errorCode: "duplicate-post" });
    } catch (error) {}
    state.lastSentText = state.currentPost;
    state.currentPost = "";
    state.currentSourceId = "";
    state.lastError = "";
    if (state.postKind !== POST_KIND_PREMIUM) state.nextPostAt = 0;
    await savePublishList();
    emit(state.publishQueue.length ? `X 提示这条内容已说过，已跳过并发送下一条；待发 ${state.publishQueue.length} 条` : "X 提示这条内容已说过，已跳过，正在读取新内容");
    return true;
  }

  async function skipUnsafeQueuedPost(item, reason) {
    const composerText = editorText(findInlineComposer()?.editor);
    if (sameDraftText(composerText, item.text)) {
      const cleared = await requestDraftFill("", { clear: true });
      if (!cleared.ok || editorText(findInlineComposer()?.editor)) {
        state.lastError = "不合格草稿仍留在发帖框，正在清空";
        await savePublishList();
        emit(state.lastError);
        await wait(1500);
        return false;
      }
    }
    state.publishQueue.shift();
    if (sameDraftText(state.currentPost, item.text)) {
      state.currentPost = "";
      state.currentSourceId = "";
    }
    state.lastError = "";
    await savePublishList();
    emit(`跳过待发内容：${reason}；待发 ${state.publishQueue.length} 条`);
    return true;
  }

  async function publishPost(postText, item = null, { workbench = false } = {}) {
    const kind = workbench ? POST_KIND_NORMAL : state.postKind;
    if (state.needsReview || (workbench && state.running)) return "preflight-failed";
    if (kind === "x") {
      const images = [await new Promise(async (resolve, reject) => {
            try { const file = await root.XInteractionPostImage.createPostCard(postText, item?.topic || '', item?.cardVariant || 'paper', {align:'center'}); const reader = new FileReader(); reader.onload=()=>resolve(reader.result); reader.onerror=reject; reader.readAsDataURL(file); } catch(error) { reject(error); }
          })];
      const key = 'xrcDebugDrafts';
      const stored = await chrome.storage.local.get(key);
      const drafts = Array.isArray(stored[key]) ? stored[key] : [];
      await chrome.storage.local.set({[key]:[{id:Date.now(),kind:state.postKind,text:postText,images,createdAt:new Date().toISOString(),status:'draft'},...drafts].slice(0,8)});
      return "draft-saved";
    }

    let composer = findInlineComposer();
    if (!composer) {
      await waitForHomeComposer(12000);
      composer = findInlineComposer();
      if (!composer) return "no-composer";
    }
    if (composerHasMedia(composer)) return "existing-media";
    let existing = editorText(composer.editor);
    const expected = editorText({ textContent: postText });
    if (!expected || (existing && existing !== expected)) return "compose-mismatch";
    if (!existing) {
      await requestDraftFill(postText);
      composer = findInlineComposer();
      existing = composer ? editorText(composer.editor) : "";
      if (!existing || existing !== expected) return "compose-failed";
    }
    if (!workbench) {
      state.currentPost = existing;
      state.imageStatus = "";
    }
    if (item?.mediaMode === "image" && item?.imageStyle === "text-card") {
      state.imageStatus = await attachPostImage(existing, item);
      if (state.imageStatus === "配图预览未确认") return "image-unconfirmed";
    }
    const ready = await waitUntil(() => submitEnabled(findInlineComposer()?.submit), 8000);
    if (!ready) return "submit-disabled";
    if (state.stopping || state.needsReview || automationWarningVisible()) return "preflight-failed";
    let verified;
    // On a freshly navigated page the editor can be ready before Chrome
    // reports the tab as complete. Retry only this read, never the click.
    for (let attempt = 0; attempt < 9; attempt++) {
      if (state.stopping || automationWarningVisible()) return "preflight-failed";
      verified = await chrome.runtime.sendMessage({ type: "xrc-post-preflight", kind, workbench }).catch(() => null);
      if (verified?.reason !== "loading") break;
      if (attempt < 8) await wait(500);
    }
    const current = findInlineComposer();
    if (!verified?.ok || !verified.accountHandle || !current || state.stopping || !submitEnabled(current.submit)
        || current.editor !== composer.editor || editorText(current.editor) !== expected
        || automationWarningVisible() || (composerHasMedia(current) && item?.mediaMode !== "image")) return "preflight-failed";
    const noticesBefore = new Map(successNoticeNodes().map(node => [node, textOf(node)]));
    const duplicateBefore = new Map(duplicatePostNoticeNodes().map((node) => [node, textOf(node)]));
    const hasNewNotice = () => successNoticeNodes().some(node => noticesBefore.get(node) !== textOf(node));
    const hasNewDuplicate = () => duplicatePostNoticeNodes().some((node) => duplicateBefore.get(node) !== textOf(node));
    // Persist before the side effect. A navigation, a cleared editor or a
    // worker restart cannot prove publication and must not trigger a resend.
    // A workbench claim already owns a separate durable pending report.
    if (!workbench) {
      state.submissionAccount = verified.accountHandle;
      state.submittedAt = Date.now();
      state.reviewNextAt = kind === POST_KIND_MUTUAL ? 0 : kind === POST_KIND_PREMIUM
        ? nextPremiumPostAt(state.submittedAt + 1)
        : scheduleNextNormalPostAt(state.submittedAt, Math.random, state.schedulePace);
      state.needsReview = true;
      try { await savePublishList({ required: true }); }
      catch { state.needsReview = false; return "preflight-failed"; }
    }
    const live = findInlineComposer();
    if (state.stopping || live?.submit !== current.submit || !submitEnabled(live.submit)
      || editorText(live.editor) !== expected || automationWarningVisible()) {
      if (!workbench) state.needsReview = false;
      return "preflight-failed";
    }
    realClick(live.submit);
    const confirmed = await waitUntil(() => hasNewDuplicate() || hasNewNotice(), 12000);
    if (confirmed && !workbench) state.needsReview = false;
    if (hasNewDuplicate()) return "duplicate-post";
    return confirmed ? "ok" : "send-unconfirmed";
  }

  function failureLabel(result) {
    if (result === "compose-mismatch") return "发帖框有其他内容，已保留草稿";
    if (result === "preflight-failed") return "发帖前排班、账号或页面条件已变化";
    if (result === "no-composer") return "没有找到 X 首页发帖框";
    if (result === "existing-media") return "发帖框仍有旧图片，请先移除图片";
    if (result === "image-unconfirmed") return "图片上传后没有确认预览，请检查发帖框";
    if (result === "compose-failed") return "生成内容没有写进发帖框";
    if (result === "submit-disabled") return "Post 按钮仍不可用";
    if (result === "send-unconfirmed") return "没有确认推文发送成功";
    return result;
  }

  function readPostDailyBudget() {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (budget) => {
        if (settled) return;
        settled = true;
        resolve(budget);
      };
      const unread = { uncertain: true, reached: true, resumeAt: Date.now() + 15 * 60 * 1000 };
      try {
        if (!chrome?.runtime?.sendMessage) {
          finish(unread);
          return;
        }
        chrome.runtime.sendMessage({ type: "xrc-post-daily-budget" }, (response) => {
          void chrome.runtime.lastError;
          finish(response?.ok && response.budget ? response.budget : unread);
        });
      } catch (error) {
        finish(unread);
      }
    });
  }

  async function holdPostDailyCap() {
    const budget = await readPostDailyBudget();
    if (budget && !budget.uncertain && !budget.reached) return "";
    if (budget?.reached && !budget.uncertain) {
      state.nextPostAt = Number(budget.resumeAt) || Date.now() + 24 * 60 * 60 * 1000;
      state.running = false;
      emit(`今日发帖已到 ${budget.count}/${budget.cap}，明天继续`);
      return "stopped";
    }
    emit("今日发帖额度暂时读不到，稍后再核对");
    await wait(15000);
    const retry = await readPostDailyBudget();
    if (retry && !retry.uncertain && !retry.reached) return "";
    if (retry?.reached && !retry.uncertain) {
      state.nextPostAt = Number(retry.resumeAt) || Date.now() + 24 * 60 * 60 * 1000;
      state.running = false;
      emit(`今日发帖已到 ${retry.count}/${retry.cap}，明天继续`);
      return "stopped";
    }
    state.nextPostAt = Date.now() + 15 * 60 * 1000;
    emit("今日发帖额度暂时读不到，稍后再核对");
    return "retry";
  }

  async function run() {
    while (state.running && !state.stopping && !await loadHistory()) {
      state.errors += 1;
      state.lastError = "无法读取发帖历史，稍后重试";
      emit(state.lastError);
      await wait(5000);
    }
    if (state.stopping) return;
    if (state.postKind === POST_KIND_PREMIUM) {
      await loadCardQuota();
      await loadPremiumDaily();
    }
    await loadPublishList();
    if (state.needsReview) { emit("上次发帖结果待核对，已暂停自动重发"); return; }
    if (state.postKind === "x") {
      if (state.nextPostAt > Date.now()) { emit("图文草稿等待下次排班"); return; }
      const held = await holdPostDailyCap();
      if (held) return;
      try {
        if (!state.publishQueue.length) await collectNewsFallback();
        if (state.stopping) return;
        const item = state.publishQueue[0];
        if (!item?.text) throw new Error("尚未形成图文草稿");
        await publishPost(item.text, item);
        state.publishQueue.shift(); state.currentPost = ""; state.currentSourceId = "";
        state.nextPostAt = scheduleNextNormalPostAt(Date.now(), Math.random, state.schedulePace);
        await savePublishList();
        emit("图文已保存到本机草稿库（调试中，未发布）");
      } catch (error) { state.lastError = error?.message || "草稿保存失败"; state.errors += 1; await savePublishList(); emit(state.lastError); }
      return;
    }
    if (state.postKind === POST_KIND_PREMIUM) {
      state.nextPostAt = premiumStartAt();
      const waitingForSlot = Number(state.nextPostAt) > Date.now();
      emit(`发布文字图片帖今日 ${premiumDailyCount()}/${premiumDailyLimit()}${waitingForSlot ? "，等待下一档" : "，准备发布"}`);
    }
    filterPromotionalSources();
    while (state.running && !state.stopping && !state.needsReview) {
      // Resolve a confirmed duplicate left in the composer before waiting for the next slot.
      // Cleanup does not send a post and must not consume another publishing interval.
      if (state.currentPost && state.lastError === "没有确认推文发送成功" && duplicatePostNoticeNodes().length) {
        const draft = editorText(findInlineComposer()?.editor);
        if (sameDraftText(draft, state.currentPost)) {
          await skipDuplicatePost();
          continue;
        }
      }
      if (state.postKind !== POST_KIND_PREMIUM && state.nextPostAt > Date.now()) {
        emit(`本次已发完，约 ${Math.ceil((state.nextPostAt - Date.now()) / 60000)} 分钟后再发下一条`);
        await waitForPostSchedule(Math.min(5000, state.nextPostAt - Date.now()));
        continue;
      }
      if (state.riskCooldownUntil > Date.now()) {
        emit(`X 提示疑似自动化，${Math.ceil((state.riskCooldownUntil - Date.now()) / 60000)} 分钟后自动重试发布定时帖`);
        await waitForPostSchedule(Math.min(5000, state.riskCooldownUntil - Date.now()));
        continue;
      }
      if (state.riskCooldownUntil) {
        state.riskCooldownUntil = 0;
        if (automationWarningVisible()) {
          coolDownForRisk();
          continue;
        }
        if (state.postKind === POST_KIND_PREMIUM) state.nextPostAt = premiumStartAt();
        emit("风控冷却结束，继续发布定时帖");
      }
      if (state.lastError.startsWith("发帖历史保存失败")) {
        if (!await saveHistory()) {
          emit("发帖历史保存失败，稍后继续重试");
          await wait(5000);
          continue;
        }
        state.lastError = "";
      }
      if (!homePath()) {
        await leaveFor("/home", `待发 ${state.publishQueue.length} 条，回到首页一条条发送`);
        if (state.stopping) break;
        continue;
      }
      if (homePath() && (state.publishQueue.length || state.currentPost) && (state.count === 0 || !findInlineComposer())) {
        if (!findInlineComposer()) emit("首页已打开，等待发帖框和 Post 按钮加载…");
        const ready = await waitForHomeComposer(30000);
        if (state.stopping) break;
        if (!ready) {
          emit("首页发帖框仍在加载，稍后继续检查");
          await wait(1500);
          continue;
        }
      }
      if (homePath() && state.lastError === "没有找到 X 首页发帖框" && findInlineComposer()) {
        state.lastError = "";
        if (state.postKind !== POST_KIND_PREMIUM) state.nextPostAt = 0;
        await savePublishList();
      }
      const queued = editorText(findInlineComposer()?.editor);
      if (state.retiredDraftText && sameDraftText(queued, state.retiredDraftText)) {
        const cleared = await requestDraftFill("", { clear: true });
        if (!cleared.ok || editorText(findInlineComposer()?.editor)) {
          emit("旧素材草稿仍在发帖框，等待清空后继续");
          await wait(1500);
          continue;
        }
        state.retiredDraftText = "";
        emit("已清理旧版素材草稿，继续读取热点");
        continue;
      }
      if (state.currentPost && sameDraftText(queued, state.currentPost) &&
          (state.lastError === "重复内容仍留在发帖框，正在清空" ||
            ((state.lastError === "没有确认推文发送成功" || state.nextPostAt > 0) && duplicatePostNoticeNodes().length))) {
        await skipDuplicatePost();
        continue;
      }
      const nextItem = state.publishQueue[0];
      if (nextItem) {
        if (!preserveLines(nextItem.text)) {
          await skipUnsafeQueuedPost(nextItem, "草稿没有正文");
          continue;
        }
      }
      const queuedIsNew = Boolean(queued) && !sameDraftText(queued, state.lastSentText) && !sameDraftText(queued, state.currentPost);
      if (composerHasMedia()) {
        emit("发帖框已有图片，请先确认或移除，避免误发或重复配图");
        await wait(1500);
        continue;
      }
      if (queuedIsNew) {
        emit("发帖框有未发送内容，请手动处理后继续发帖");
        await wait(1500);
        continue;
      }
      if (!queuedIsNew && state.nextPostAt > Date.now()) {
        const remainMs = state.nextPostAt - Date.now();
        const remainText = remainMs >= 60000
          ? `约 ${Math.ceil(remainMs / 60000)} 分钟`
          : `约 ${Math.max(1, Math.ceil(remainMs / 1000))} 秒`;
        const premiumProgress = state.postKind === POST_KIND_PREMIUM
          ? `今日卡片 ${premiumDailyCount()}/${premiumDailyLimit()}；`
          : "";
        emit(state.lastError
          ? `上次异常：${state.lastError}；${remainText}后再次尝试`
          : state.publishQueue.length
            ? `${premiumProgress}本批待发 ${state.publishQueue.length} 条，${remainText}后发下一条`
            : `${premiumProgress}本批已发完，${remainText}后开始下一批`);
        if (state.nextPostAt <= Date.now()) continue;
        await waitForPostSchedule(Math.min(5000, state.nextPostAt - Date.now()));
        continue;
      }
      try {
        if (!state.currentPost) {
          if (shouldCollect()) {
            await ensureSources();
            if (state.stopping) break;
            continue;
          }
          const item = state.publishQueue[0];
          if (state.currentSourceId !== item.id) state.currentPostAttempts = 0;
          state.currentSourceId = item.id;
          const revisedText = simplifyPostRhetoric(item.text);
          if (revisedText !== item.text) {
            item.text = revisedText;
            await savePublishList();
          }
          state.currentPost = revisedText;
          emit(`第 3 步：正在发送待发列表，还剩 ${state.publishQueue.length} 条`);
        } else {
          emit(`正在重试待发列表中的这一条，还剩 ${state.publishQueue.length} 条`);
        }
        const revisedCurrentPost = state.publishQueue[0]?.lengthMode === "compact"
          ? formatCompactPost(simplifyPostRhetoric(state.currentPost))
          : simplifyPostRhetoric(state.currentPost);
        if (revisedCurrentPost !== state.currentPost) {
          const existingDraft = editorText(findInlineComposer()?.editor);
          if (existingDraft && sameDraftText(existingDraft, state.currentPost)) {
            const cleared = await requestDraftFill("", { clear: true });
            if (!cleared.ok) {
              emit("旧草稿仍在发帖框，等待清空后使用修改后的内容");
              await wait(1500);
              continue;
            }
          }
          state.currentPost = revisedCurrentPost;
          if (state.publishQueue[0]) state.publishQueue[0].text = revisedCurrentPost;
          await savePublishList();
        }
        const held = await holdPostDailyCap();
        if (held === "stopped") break;
        if (held) continue;
        const result = await publishPost(state.currentPost, state.publishQueue[0]);
        if (result === "draft-saved") {
          state.publishQueue.shift(); state.currentPost = ""; state.currentSourceId = "";
          state.currentPostAttempts = 0; state.lastError = "";
          state.nextPostAt = scheduleNextNormalPostAt(Date.now(), Math.random, state.schedulePace);
          await savePublishList(); emit("图文已保存到本机草稿库（调试中，未发布）"); break;
        }
        if (result === "send-unconfirmed") {
          state.errors += 1;
          state.lastError = "上次发帖结果待核对，已暂停自动重发。请打开本人 X 主页核对原帖";
          await savePublishList();
          // A missing toast is inconclusive. The coordinator checks the
          // account's public timeline before attributing a result.
          emit(state.lastError);
          break;
        }
        if (result !== "ok" && automationWarningVisible()) {
          coolDownForRisk();
          continue;
        }
        if (result === "duplicate-post") {
          await skipDuplicatePost();
          continue;
        }
        if (result !== "ok") {
          state.errors += 1;
          state.lastError = failureLabel(result);
          state.currentPostAttempts += 1;
          if (state.currentPostAttempts >= 3) {
            const failedItem = state.publishQueue[0];
            const skipped = failedItem ? await skipUnsafeQueuedPost(failedItem, `${state.lastError}连续 3 次，已跳过这条内容`) : false;
            if (skipped) {
              state.currentPostAttempts = 0;
              state.currentPost = "";
              state.currentSourceId = "";
              if (state.postKind !== POST_KIND_PREMIUM) state.nextPostAt = 0;
              emit(`这条内容连续失败 3 次，已跳过；待发 ${state.publishQueue.length} 条`);
              continue;
            }
          }
          state.nextPostAt = Date.now() + RETRY_INTERVAL_MS;
          await savePublishList();
          emit(`遇到${state.lastError}；本轮发帖暂停，1 分钟后再次尝试同一条`);
          continue;
        }
        state.count += 1;
        try {
          globalThis.XrcCommunityReceipt?.report({
            task: "tweet-post",
            result: "success",
            accountHandle: state.submissionAccount,
            postKind: state.postKind,
            targetId: state.currentSourceId || ""
          });
        } catch (error) {}
        const publishedItem = state.publishQueue[0]?.id === state.currentSourceId ? state.publishQueue.shift() : null;
        const publishedSourceId = state.currentSourceId;
        const publishedText = state.currentPost;
        state.currentSourceId = "";
        state.currentPostAttempts = 0;
        state.lastPost = state.currentPost;
        state.lastSentText = state.currentPost;
        state.currentPost = "";
        state.lastError = "";
        if (state.postKind === POST_KIND_PREMIUM) {
          await bumpPremiumDaily();
          state.nextPostAt = nextPremiumPostAt(Date.now() + 1);
        } else if (state.postKind === POST_KIND_MUTUAL) {
          state.nextPostAt = 0;
        } else {
          state.nextPostAt = scheduleNextNormalPostAt(Date.now(), Math.random, state.schedulePace, {
            queueRemaining: state.publishQueue.length,
            unlimited: state.unlimited
          });
        }
        await savePublishList();
        await rememberPublishedPost(publishedSourceId, publishedText, publishedItem?.topic, publishedItem);
        const premiumNote = state.postKind === POST_KIND_PREMIUM
          ? `今日卡片 ${premiumDailyCount()}/${premiumDailyLimit()}；`
          : "";
        emit(state.postKind === POST_KIND_PREMIUM
          ? `${premiumNote}第 ${state.count} 条已发送，等待下一档`
          : `本次任务已发送 1 条${state.publishQueue.length ? `；待发列表还剩 ${state.publishQueue.length} 条` : ""}`);
        if (state.postKind !== POST_KIND_PREMIUM) break;
      } catch (error) {
        state.errors += 1;
        state.currentPost = "";
        state.currentPostAttempts += 1;
        state.lastError = error?.message || "取材失败";
        state.nextPostAt = Date.now() + RETRY_INTERVAL_MS;
        await savePublishList();
          emit(`遇到${state.lastError}；本轮发帖暂停，1 分钟后再次尝试`);
      }
    }
  }

  function start(onUpdate, { resume = false, kind, unlimited = false } = {}) {
    if (state.loopPromise) return state.loopPromise;
    if (kind) state.postKind = normalizePostKind(kind);
    state.needsReview = false;
    state.unlimited = false;
    state.onUpdate = onUpdate;
    const saved = resume ? readSaved(state.postKind) : null;
    if (saved?.running) {
      Object.assign(state, saved, {
        onUpdate,
        loopPromise: null,
        stopping: false,
        navigating: false,
        postKind: normalizePostKind(saved.postKind || state.postKind)
      });
      state.unlimited = false;
      if (!Array.isArray(state.sourceQueue)) state.sourceQueue = [];
      if (!Array.isArray(state.publishQueue) || !state.publishQueue.length) {
        state.publishQueue = Array.isArray(state.rewriteQueue) ? state.rewriteQueue : [];
      }
      state.schedulePace = postScheduleProfile(state.schedulePace).id;
      filterPromotionalSources();
    } else {
      state.running = true;
      state.stopping = false;
      state.status = state.postKind === POST_KIND_PREMIUM ? "正在准备卡片待发列表" : state.postKind === POST_KIND_MUTUAL ? "正在准备互关短帖" : state.postKind === POST_KIND_X ? "正在准备 X 主题文字卡片" : state.postKind === POST_KIND_EN ? "正在准备 EN 发帖稿" : "正在准备待发列表";
      state.count = 0;
      state.errors = 0;
      state.startedAt = Date.now();
      state.elapsedMs = 0;
      state.nextPostAt = 0;
      state.currentPost = "";
      state.lastPost = "";
      state.lastSentText = "";
      state.lastError = "";
      state.currentSourceId = "";
      state.retiredDraftText = "";
      state.sourceQueue = [];
      state.publishQueue = [];
      state.navigating = false;
    }
    emit();
    state.loopPromise = run().finally(() => {
      state.loopPromise = null;
      if (state.navigating) return;
      const keepList = state.publishQueue.length > 0;
      state.running = false;
      state.elapsedMs = state.startedAt ? Math.max(0, Date.now() - state.startedAt) : state.elapsedMs;
      state.startedAt = null;
      if (state.stopping) state.status = keepList ? `已停止，待发列表还剩 ${state.publishQueue.length} 条` : "已停止";
      savePublishList();
      state.stopping = false;
      clearSaved(state.postKind);
      state.onUpdate?.(snapshot());
    });
    return state.loopPromise;
  }

  function stop() {
    if (!state.running && !state.loopPromise) return false;
    state.stopping = true;
    state.running = false;
    state.navigating = false;
    wakePostSchedule?.();
    savePublishList();
    emit(state.publishQueue.length ? `正在停止，待发列表还剩 ${state.publishQueue.length} 条，下次开始会继续发` : "正在停止，当前步骤结束后停下");
    return true;
  }

  async function startNow() {
    if (!state.running || state.stopping || state.postKind === POST_KIND_PREMIUM || state.riskCooldownUntil > Date.now() || state.nextPostAt <= Date.now()) return false;
    state.nextPostAt = 0;
    await savePublishList();
    emit("手动开始，正在准备下一条");
    wakePostSchedule?.();
    return true;
  }

  function coolDownForRisk() {
    if (!state.running || state.stopping || state.riskCooldownUntil > Date.now()) return false;
    globalThis.XrcCommunityReceipt?.report({ task: "tweet-post", result: "limited", errorCode: "risk-blocked" });
    state.riskRetries += 1;
    state.riskCooldownUntil = Date.now() + (root.XReplyClipboardLoop?.automationCooldownMs?.(state.riskRetries) || state.riskRetries * 600000);
    state.nextPostAt = state.riskCooldownUntil;
    savePublishList();
    emit(`X 提示疑似自动化，当前发帖任务等待 ${Math.ceil((state.riskCooldownUntil - Date.now()) / 60000)} 分钟后自动重试`);
    return true;
  }

  function restore(onUpdate) {
    const saved = readSaved();
    if (!saved?.running) return false;
    start(onUpdate, { resume: true });
    return true;
  }

  async function resumeIfPending(onUpdate, kind = state.postKind) {
    if (state.loopPromise) return true;
    state.postKind = normalizePostKind(kind);
    if (restore(onUpdate)) return true;
    let saved = null;
    try {
      if (globalThis.chrome?.storage?.local?.get) {
        const key = publishListKey(state.postKind);
        const stored = await chrome.storage.local.get(key);
        saved = stored?.[key] || null;
      }
    } catch (error) {
      saved = null;
    }
    if (!saved?.running) return false;
    start(onUpdate, { resume: false, kind: state.postKind });
    return true;
  }

  const api = {
    snapshot,
    findInlineComposer,
    publishPost,
    fillPostDraft,
    start,
    persistForSuspend: savePublishList,
    startNow,
    stop,
    coolDownForRisk,
    restore,
    resumeIfPending,
    shouldCollect,
    randomIntervalMs,
    randomPostGapMs,
    randomCycleDelayMs,
    sessionBatchSize,
    scheduleNextNormalPostAt,
    postWaveFactor,
    shanghaiMinutesOfDay,
    minutesToPostWavePeak,
    POST_WAVE_WINDOWS,
    formatPost,
    formatShortPost,
    simplifyPostRhetoric,
    formatModelPost,
    formatCompactPost,
    choosePostFormat,
    withPostFormat,
    editorText,
    duplicatePostNoticeNodes,
    loadHistory,
    readUsedSourceIds,
    rememberUsedSourceId,
    rememberPublishedPost,
    listPublished,
    publishedKind,
    buildPublishList,
    collectNewsFallback,
    DRAFT_POLICY_VERSION,
    shuffleNewsItems,
    collectTopicContext,
    DEFAULT_POST_PACE,
    POST_KIND_NORMAL,
    POST_KIND_PREMIUM,
    POST_KIND_X,
    POST_KIND_MUTUAL,
    POST_KIND_EN,
    formatEnPost,
    collectEnNewsBatch,
    formatMutualPost,
    PREMIUM_DAILY_LIMIT,
    PREMIUM_SLOT_TIMES,
    CARD_DAILY_QUOTAS,
    DEFAULT_CARD_DAILY_QUOTA,
    CARD_SLOT_TIMES,
    CARD_QUOTA_KEY,
    normalizeCardDailyQuota,
    cardSlotTimes,
    premiumDailyLimit,
    setCardDailyQuota,
    POST_SCHEDULE_PROFILES,
    postScheduleProfile,
    postPaceIndex,
    formatPostSchedule,
    setSchedulePace,
    setPostKind,
    normalizePostKind,
    shanghaiDateKey,
    nextPremiumPostAt,
    premiumStartAt,
    premiumDailyCount,
    loadPremiumDaily
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.XInteractionPoster = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
