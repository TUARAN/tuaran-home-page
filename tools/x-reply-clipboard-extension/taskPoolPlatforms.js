// 只把平台已有的任务与排班条件投影到统一池。写入、换页、执行与回执仍由各站负责。
(function initPoolPlatforms(root) {
  "use strict";

  const platforms = () => root.createPlatformScheduler.platforms;
  const accountPatterns = { juejin: /^[1-9]\d{1,79}$/, xhs: /^[a-z0-9]{1,80}$/i, csdn: /^[a-z0-9_-]{1,80}$/i };
  const priorities = { "对话": 8, "创作": 7, "表态": 6 };

  function matches(platform, expected, actual) {
    if (typeof expected !== "string" || typeof actual !== "string" || !accountPatterns[platform]?.test(actual)) return false;
    if (!expected) return true;
    return platform === "csdn" ? expected.toLowerCase() === actual.toLowerCase() : expected === actual;
  }

  async function executionPage({ scheduler, adapter }, stored, settings, selection) {
    const platform = adapter.poolPlatform;
    const expected = stored.poolAccount || (platform === "csdn" && settings.username) || selection?.account || "";
    const tabs = (await scheduler.openTabs()).filter(tab => Number.isInteger(tab.id) && tab.id > 0
      && tab.url.startsWith("https://") && !tab.pendingUrl && !tab.discarded && tab.status !== "loading");
    const preferred = tabs.findIndex(tab => tab.id === stored.tabId);
    if (preferred > 0) tabs.unshift(...tabs.splice(preferred, 1));
    let fallback = { account: "", pageReady: false, accountMatched: false };
    for (const tab of tabs) {
      const reply = await scheduler.probe(tab.id, { type: "xrc-pool-probe", platform, fresh: Boolean(selection) });
      if (reply?.platform !== platform) continue;
      fallback.pageReady = true;
      if (matches(platform, "", reply.account)) fallback.account ||= reply.account;
      if (!matches(platform, expected, reply.account)) continue;
      let remaining = null;
      if (platform === "csdn" && settings.scheduleEnabled && settings.username && !settings.broadcastNeedsPreparation
        && (!selection || selection.taskId === "broadcast")) {
        const quota = await scheduler.probe(tab.id, {
          type: "csdnia-pool-quota", account: reply.account, audience: settings.audience, fresh: Boolean(selection)
        });
        if (quota?.account === reply.account) remaining = quota.remaining;
      }
      return {
        tab, account: reply.account, pageReady: true, accountMatched: true,
        risk: reply.risk, remaining, audience: settings.audience, confirming: reply.confirming
      };
    }
    return fallback;
  }

  function taskStatus(platform, core, id, settings, state, page, now) {
    const item = state[id] || {};
    let nextAt = item.nextAt || 0;
    let lastRunAt = item.lastRunAt || 0;
    let lastResult = item.lastResult || "";
    let review = item.needsReview;
    let quota = "", quotaReached = false, reason = "";
    const limit = core.dailyLimit?.(id);
    if (Number.isFinite(limit)) {
      const count = core.dailyCount(id, state, now);
      quota = count + "/" + limit;
      quotaReached = count >= limit;
    }
    if (platform === "juejin") {
      nextAt = state[id + "NextAt"] || 0;
      lastRunAt = state[id + "LastRunAt"] || 0;
      lastResult = state[id + "Note"] || "";
      review = core.needsReview(id, state);
      if (id === "checkin") {
        const signed = state.checkinDay === core.dayKey(now);
        nextAt = signed ? 0 : state.checkinRetryAt || 0;
        quota = signed ? "今日已签到" : "今日未签到";
        quotaReached = signed && !core.shouldRunMakeup(settings, state, now);
        if (signed && state.makeupBlockedDay === core.dayKey(now)) reason = "今日补签受限";
      }
    }
    if (platform === "csdn" && id === "broadcast") {
      if (!settings.username) reason = "请先绑定群发账号";
      else if (page.confirming) reason = "等待确认手动群发";
      else if (settings.broadcastNeedsPreparation) reason = "请先重新准备群发";
      if (Number.isFinite(page.remaining) && page.audience === settings.audience) {
        quota = "剩余 " + page.remaining + " 次";
        quotaReached = page.remaining < 1;
      } else {
        quota = "额度未确认";
        if (page.accountMatched) reason ||= "等待核对群发额度";
      }
    }
    if (review) reason = "上次提交结果待核对";
    if (page.risk) reason = page.risk;
    return { nextAt, lastRunAt, lastResult, quota, quotaReached, reason };
  }

  // 调用者持有当前平台的队列。页面探测只读登录态，不调用进入同一队列的后台接口。
  async function inspect(entry, now, { reconcile = false, selection } = {}) {
    const { scheduler, adapter } = entry;
    const platform = adapter.poolPlatform;
    const core = adapter.poolCore();
    let { settings, state, scheduler: stored } = await scheduler.read();
    stored = await scheduler.reconcile(stored, { persist: reconcile });
    // 队列中较早的一次派发可能比调用者传入的快照时间更晚，以实际读锁时间核对。
    if (!stored.running && stored.activeTask && !scheduler.dispatchLeft(stored)) {
      const idle = root.createPlatformScheduler.IDLE;
      stored = reconcile ? await scheduler.write(idle) : { ...stored, ...idle };
    }
    const page = await executionPage(entry, stored, settings, selection);
    if (selection) {
      // 页面探测可能跨过冷却边界，期间用户也可能刚改过设置。
      ({ settings, state, scheduler: stored } = await scheduler.read());
      now = Date.now();
      if (platform === "csdn" && settings.username && !matches(platform, settings.username, page.account)) page.accountMatched = false;
    }
    const tasks = core.TASKS.map(({ id, label, category }) => {
      const status = taskStatus(platform, core, id, settings, state, page, now);
      const enabled = settings.scheduleEnabled;
      const active = stored.activeTask === id && Boolean(stored.running || scheduler.dispatchLeft(stored));
      const due = adapter.nextDue({ settings, state, now, prefer: id }) === id;
      const unavailable = enabled && !due && !status.quotaReached && status.nextAt <= now;
      const reason = status.reason || (unavailable ? "等待平台任务就绪" : "");
      return {
        frequency: id === "checkin" ? "每日签到" : root.XrcTaskPool.frequencyLabel(
          root.InteractionTaxonomy.taskPolicy(platform, id)?.intervalMs, settings.pace?.[id]),
        taskId: id, label, action: category, priority: priorities[category] || 5, active,
        holdReason: enabled ? "" : "平台排班已暂停",
        phase: stored.running ? "running" : "starting", ...status,
        pageReady: page.pageReady, accountMatched: page.accountMatched,
        blocked: Boolean(reason), reason
      };
    });
    return { source: { platform, account: page.account, tasks }, tab: page.tab, now };
  }

  function sources(now = Date.now(), { reconcile = false } = {}) {
    return Promise.all(Array.from(platforms().values(), entry => entry.scheduler.serialize(async () =>
      (await inspect(entry, now, { reconcile })).source)));
  }

  async function dispatch(card) {
    const entry = platforms().get(card?.platform);
    if (!entry || !card.key || !card.account || !entry.adapter.taskIds().includes(card.taskId)) {
      return { ok: false, reason: "任务不在统一池中" };
    }
    return entry.scheduler.serialize(async () => {
      const { source, tab, now } = await inspect(entry, Date.now(), { reconcile: true, selection: card });
      if (source.tasks.some(task => task.active)) return { ok: false, reason: "平台执行位已占用" };
      const pool = root.XrcTaskPool.buildPool([source], { now });
      const fresh = pool.cards.find(item => item.key === card.key && item.taskId === card.taskId && item.account === card.account);
      const reason = root.XrcTaskPool.eligibleReason(fresh, {}, now);
      if (reason || !tab) return { ok: false, reason: reason || "平台页面不可用" };
      try {
        await entry.scheduler.ensureTab(fresh.taskId, { verifiedTab: tab, poolAccount: fresh.account });
        return { ok: true, task: fresh.taskId, tabId: tab.id };
      } catch (error) {
        return { ok: false, reason: error.message };
      }
    });
  }

  root.XrcPoolPlatforms = Object.freeze({ sources, dispatch, matches });
})(globalThis);
