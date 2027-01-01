(function initTaskPool(root) {
  "use strict";

  const PLATFORMS = Object.freeze(["x", "juejin", "xhs", "csdn"]);
  const AGING_STEP_MS = 30 * 60 * 1000;
  const AGING_MAX = 8;

  function text(value, max = 80) {
    return String(value || "").trim().slice(0, max);
  }

  function number(value, fallback = 0) {
    const result = Number(value);
    return Number.isFinite(result) ? result : fallback;
  }

  function normalizeCard(raw = {}, defaults = {}) {
    const platform = text(raw.platform || defaults.platform, 20);
    const taskId = text(raw.taskId || raw.id, 80);
    if (!PLATFORMS.includes(platform) || !taskId) return null;
    const account = text(raw.account || defaults.account, 80);
    return {
      key: `${platform}:${account || "-"}:${taskId}`,
      platform,
      account,
      taskId,
      label: text(raw.label || taskId, 80),
      action: text(raw.action || root.InteractionTaxonomy?.labelOf(platform === "xhs" ? "xiaohongshu" : platform, taskId), 40),
      quota: text(raw.quota, 100),
      enabledAt: Math.max(0, number(raw.enabledAt)),
      holdReason: text(raw.holdReason, 160),
      enabled: raw.enabled !== false,
      paused: Boolean(raw.paused || raw.manualStopped),
      blocked: Boolean(raw.blocked),
      pageReady: raw.pageReady !== false,
      accountMatched: Boolean(account) && raw.accountMatched !== false,
      nextAt: Math.max(0, number(raw.nextAt)),
      quotaReached: Boolean(raw.quotaReached),
      priority: Math.max(1, Math.min(10, number(raw.priority, defaults.priority || 5))),
      alwaysFirst: Boolean(raw.alwaysFirst),
      lastRunAt: Math.max(0, number(raw.lastRunAt)),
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
      for (const raw of Array.isArray(source?.tasks) ? source.tasks : []) {
        const card = normalizeCard({ ...raw, platform, account }, { platform, account });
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
    const reference = card.lastRunAt || card.enabledAt || now;
    const aging = Math.min(AGING_MAX, Math.floor(Math.max(0, now - reference) / AGING_STEP_MS));
    return card.priority + aging + (card.alwaysFirst ? 100 : 0);
  }

  function eligibleReason(card, context = {}, now = Date.now()) {
    if (!card) return "任务不存在";
    if (card.active) return "正在执行";
    if (!card.enabled) return "未参与排班";
    if (card.paused) return "已手动停止";
    if (card.blocked) return card.reason || "连续受限";
    if (!card.pageReady) return "平台页面不可用";
    if (!card.account || !card.accountMatched) return "账号不匹配";
    if (card.holdReason) return card.holdReason;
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

  function chooseNext(pool, context = {}, now = Date.now()) {
    const candidates = eligibleTasks(pool, context, now);
    return candidates.slice().sort((a, b) => {
      if (a.alwaysFirst !== b.alwaysFirst) return a.alwaysFirst ? -1 : 1;
      const score = cardScore(b, now) - cardScore(a, now);
      if (score) return score;
      if (a.lastRunAt !== b.lastRunAt) return a.lastRunAt - b.lastRunAt;
      if (a.platform !== b.platform) return PLATFORMS.indexOf(a.platform) - PLATFORMS.indexOf(b.platform);
      return a.taskId.localeCompare(b.taskId);
    })[0] || null;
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

  const api = { PLATFORMS, AGING_STEP_MS, AGING_MAX, normalizeCard, buildPool, cardScore, eligibleReason, eligibleTasks, chooseNext, validateSelection };
  root.XrcTaskPool = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
