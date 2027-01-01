// X keeps its single-tab plan, cooldowns and receipts. The pool reads them
// through the classic worker's background.js helpers without claiming a tab.
(function initPoolX(root) {
  "use strict";

  const DAY = 86400000;
  // mutual.js enforces this ceiling. FOLLOW_DAILY_TARGET is a reporting goal.
  const FOLLOW_LIMIT = 400;
  const PUBLISH_LIST = {
    poster: "xrcPosterPublishList", "poster-en": "xrcPosterPublishListEn",
    "poster-x": "xrcPosterPublishListX", "poster-mutual": "xrcPosterPublishListMutual",
    "poster-premium": "xrcPosterPublishListPremium"
  };

  function midnight(now) {
    return Date.parse(`${shanghaiDateKey(now)}T00:00:00+08:00`);
  }

  // Find a task slot that is also inside the account's active hours. Both
  // windows repeat daily, so two consecutive days cover overnight plans.
  function windowAt(mode, rule, dailyPlan, earliest, item) {
    let at = earliest;
    const end = earliest + 2 * DAY;
    while (at < end) {
      at = nextTaskWindowAt(mode, rule, at);
      if (!at) return 0;
      if (!dailyPlanHoursOpen(dailyPlan, at)) {
        const start = midnight(at) + dailyPlan.startHour * 3600000;
        at = start > at ? start : start + DAY;
        continue;
      }
      if (mode === "community-copy") {
        const slot = communityCopySlotId(shanghaiMinutesOfDay(at));
        if (item.copySlots?.[slot] === shanghaiDateKey(at)) {
          at += COMMUNITY_COPY_SLOT_WINDOW_MINUTES * 60000;
          continue;
        }
      }
      return at;
    }
    return 0;
  }

  function limits(mode, rule, item, facts) {
    const { today, tomorrow, stored, budgets, now, likeKey } = facts;
    const counters = [];
    let nextAt = 0, quotaReached = false, holdReason = "";
    const add = (count, cap, title = "") => {
      counters.push(`${title}${count}/${cap}`);
      if (count >= cap) quotaReached = true;
    };
    const budget = REPLY_TASKS.includes(mode) ? budgets.comments
      : POST_TASKS.includes(mode) ? budgets.posts
      : COMMUNITY_TASKS.includes(mode) ? budgets.community : undefined;
    if (budget !== undefined) {
      if (!budget || !budget.cap) holdReason = "今日额度暂时读不到";
      else {
        add(budget.count, budget.cap);
        quotaReached ||= budget.reached;
      }
    }
    if (SHARED_FOLLOW_MODES.includes(mode)) {
      const follow = stored[FOLLOW_RATE_STORAGE_KEY] || {};
      const current = follow.date === today;
      add(current ? Number(follow.count) || 0 : 0, FOLLOW_LIMIT);
      nextAt = Math.max(current ? Number(follow.cooldownUntil) || 0 : 0, Number(follow.riskCooldownUntil) || 0);
    }
    if (mode === "likes-posts" || mode === "likes-replies") nextAt = Number(stored[likeKey]?.until) || 0;
    if (PUBLISH_LIST[mode]) {
      const saved = stored[PUBLISH_LIST[mode]] || {};
      nextAt = Math.max(Number(saved.nextPostAt) || 0, Number(saved.riskCooldownUntil) || 0);
      if (mode === "poster-premium") {
        const premium = stored.xrcPosterPremiumDaily || saved.premiumDaily;
        add(premium?.date === today ? Number(premium.count) || 0 : 0, rule.dailyQuota, "文字图片帖 ");
      }
      if (mode === "poster-mutual") {
        add(item.mutualDaily?.date === today ? Number(item.mutualDaily.count) || 0 : 0, MUTUAL_POST_DAILY_LIMIT, "互关帖 ");
        nextAt = Math.max(nextAt, Number(item.mutualNextAt) || 0);
      }
    }
    if (mode === "site-forward") {
      if (item.uncertainDate === today) holdReason = "今日转发结果待核对";
      add(item.successDate === today ? 1 : 0, 1, "转发 ");
      if (item.uncertainDate === today) nextAt = Math.max(nextAt, tomorrow);
    }
    if (mode === "reply-dm") counters.push("每轮最多 10 个个人会话");
    if (facts.dailyPlan.target) add(facts.done, facts.dailyPlan.target, "每日目标 ");
    if (quotaReached) nextAt = Math.max(nextAt, tomorrow);
    return { quota: counters.join(" · "), quotaReached, holdReason, nextAt: nextAt > now ? nextAt : 0 };
  }

  function card(mode, facts) {
    const { plan, runtime, now, due, focus, dailyPlan, tabs } = facts;
    const rule = plan.rules[mode];
    const item = plan.items[mode] || {};
    const live = runtime.tasks?.[mode];
    const active = (plan.enabled && plan.current === mode) || (["starting", "running", "stopping"].includes(live?.phase)
      && now - Number(live.updatedAt) < 90000 && tabs.some(tab => tab.id === Number(live.tabId)));
    const paused = Boolean(item.manualStopped && !isScheduleWaitReason(item.reason));
    const limit = limits(mode, rule, item, facts);
    const earliest = Math.max(now, Number(plan.watchdogHoldUntil) || 0, Number(item.resumeAt) || 0,
      taskGapReadyAt(item, rule, now), limit.nextAt, active ? Number(live?.waitUntil) || 0 : 0);
    const at = windowAt(mode, rule, dailyPlan, earliest, item);
    const wrongMarket = facts.english ? ["poster", "poster-mutual", "poster-x", "poster-premium"].includes(mode) : mode === "poster-en";
    const holdReason = !plan.enabled ? "X 排班已暂停"
      : focus && mode !== focus ? "等待手动任务"
      : wrongMarket ? "当前账号未使用此语言的发帖任务"
      : limit.holdReason || (!at ? "任务时段与活跃时段不重合" : "")
        || (!paused && !item.blocked && !limit.quotaReached && at <= now && !due.has(mode) ? "等待 X 排班就绪" : "");
    const reason = item.blocked || paused ? item.reason
      : !facts.pageReady ? "请打开可用的 X 页面"
      : !facts.accountMatched ? "请核对当前 X 登录账号"
      : holdReason || facts.gate
        || (limit.quotaReached ? "今日额度已到" : "")
        || (Number(plan.watchdogHoldUntil) > now ? "等待 X 页面恢复" : "")
        || (Number(item.resumeAt) > now ? item.reason : "")
        || (limit.nextAt > now ? "等待 X 操作冷却" : "")
        || (at > now ? (at > earliest ? "等待任务时段" : "等待任务间隔") : "");
    return {
      taskId: mode, label: TASK_TITLE_LABELS[mode] || mode,
      action: root.InteractionTaxonomy.labelOf("x", mode),
      enabled: true, enabledAt: plan.enabledAt, paused, blocked: Boolean(item.blocked), active,
      phase: live?.phase || "starting", pageReady: facts.pageReady, accountMatched: facts.accountMatched,
      frequency: root.XrcTaskPool.frequencyLabel(rule.minGapMs, rule.pace),
      priority: rule.priority,
      quota: limit.quota, quotaReached: limit.quotaReached, nextAt: at > now ? at : 0,
      lastRunAt: Number(item.lastRunAt) || 0, lastResult: String(item.reason || ""), reason, holdReason
    };
  }

  async function source(now = Date.now(), { reconcile = false } = {}) {
    const [plan, runtime, pages, handle] = await Promise.all([
      readTaskSchedule({ readOnly: true }), readPluginRuntime({ readOnly: true }), openXSiteTabs(), root.XrcCommunityReceipt.sessionHandle()
    ]);
    const account = accountHandleFrom(handle);
    const expected = accountHandleFrom(plan.accountHandle);
    const tabs = (pages || []).filter(tab => Number.isInteger(tab.id) && tab.id > 0 && !tab.discarded);
    const ready = tab => !tab.pendingUrl && tab.status !== "loading" && !watchdogAccessPath(tab.url)
      && !String(tab.url).includes("xrcOutcomeReadOnly");
    const work = tabs.find(tab => tab.id === Number(plan.workTabId));
    const pageReady = tabs.some(ready) && (!work || ready(work));
    const accountMatched = Boolean(account && expected && sameAccount(account, expected));
    const likeKey = `xrcAutoLikeCooldownV2:${account.toLowerCase()}`;
    const [stored, comments, posts, community] = await Promise.all([
      chrome.storage.local.get([FOLLOW_RATE_STORAGE_KEY, "xrcPosterPremiumDaily", likeKey, ...Object.values(PUBLISH_LIST)]),
      readDailyBudget("commentDailyBudget", account, now, !reconcile),
      readDailyBudget("postDailyBudget", account, now, !reconcile),
      readDailyBudget("communityDailyBudget", account, now, !reconcile)
    ]);
    // A manual request may bypass ordinary gaps in X's own queue. Neither
    // the pool nor the planner may reuse that privilege for automatic work.
    const focus = scheduledManualFocusMode(plan, now);
    const items = Object.fromEntries(QUEUED_TASKS.map(mode =>
      [mode, { ...plan.items[mode], manualRequestedAt: 0 }]));
    const automatic = { ...plan, items, manualFocusMode: "" };
    const facts = {
      plan: automatic, runtime, tabs, pageReady, accountMatched, now, focus,
      english: root.XrcInteractionAgentPool?.isEnglishMarket(account), gate: dailyPlanGate(plan, now),
      due: new Set(dueTaskModes(automatic, now)), dailyPlan: normalizeDailyPlan(plan.dailyPlan),
      done: dailyPlanDoneToday(plan, now), today: shanghaiDateKey(now), tomorrow: midnight(now) + DAY,
      stored, likeKey, budgets: { comments, posts, community }
    };
    return { platform: "x", account, tasks: QUEUED_TASKS.map(mode => card(mode, facts)) };
  }

  root.XrcPoolX = Object.freeze({ source });
})(globalThis);
