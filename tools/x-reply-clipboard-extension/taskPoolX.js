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
    const timing = {};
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
      if (saved.needsReview) holdReason = "上次发帖结果待核对";
      timing.nextPostAt = Number(saved.nextPostAt) || 0;
      timing.riskCooldownUntil = Number(saved.riskCooldownUntil) || 0;
      nextAt = Math.max(timing.nextPostAt, timing.riskCooldownUntil);
      if (mode === "poster-premium") {
        const premium = stored.xrcPosterPremiumDaily || saved.premiumDaily;
        add(premium?.date === today ? Number(premium.count) || 0 : 0, rule.dailyQuota, "文字图片帖 ");
      }
      if (mode === "poster-mutual") {
        add(item.mutualDaily?.date === today ? Number(item.mutualDaily.count) || 0 : 0, MUTUAL_POST_DAILY_LIMIT, "互关帖 ");
        timing.mutualNextAt = Number(item.mutualNextAt) || 0;
        nextAt = Math.max(nextAt, timing.mutualNextAt);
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
    return { quota: counters.join(" · "), quotaReached, holdReason, nextAt: nextAt > now ? nextAt : 0, timing };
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
    if (at > earliest) limit.timing.windowAt = at;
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
      enabled: true, scheduleEnabled: plan.enabled, enabledAt: plan.enabledAt,
      queueIndex: facts.queue.indexOf(mode), pageStatus: facts.pageStatus, paused, blocked: Boolean(item.blocked), active,
      phase: live?.phase || "starting", pageReady: facts.pageReady, accountMatched: facts.accountMatched,
      frequency: root.XrcTaskPool.frequencyLabel(rule.minGapMs, rule.pace),
      priority: rule.priority,
      lastDispatchAt: Math.max(Number(item.lastDispatchAt) || 0, Number(item.autoStartRecoveredAt) || 0),
      quota: limit.quota, quotaReached: limit.quotaReached, nextAt: at > now ? at : 0, timing: limit.timing,
      lastRunAt: Number(item.lastRunAt) || 0, lastResult: String(item.reason || ""), reason, holdReason
    };
  }

  async function source(now = Date.now(), { reconcile = false } = {}) {
    const [plan, runtime, pages] = await Promise.all([
      readTaskSchedule({ readOnly: true }), readPluginRuntime({ readOnly: true }), openXSiteTabs()
    ]);
    const expected = accountHandleFrom(plan.accountHandle);
    const tabs = (pages || []).filter(tab => Number.isInteger(tab.id) && tab.id > 0);
    const ready = tab => !tab.discarded && !tab.frozen && !tab.pendingUrl && tab.status !== "loading" && !watchdogAccessPath(tab.url)
      && !String(tab.url).includes("xrcOutcomeReadOnly");
    const work = tabs.find(tab => tab.id === Number(plan.workTabId));
    // A healthy sibling tab cannot vouch for an assigned execution page.
    const target = work || tabs.find(ready) || tabs[0];
    const available = target && ready(target);
    const handle = available ? await root.XrcCommunityReceipt.sessionHandle(undefined, { tabId: work?.id }) : null;
    const account = accountHandleFrom(handle);
    const pageReady = Boolean(available && handle != null);
    const accountMatched = Boolean(account && expected && sameAccount(account, expected));
    const pageStatus = !target ? "closed" : watchdogAccessPath(target.url)
      || (target.discarded ? "discarded" : target.frozen ? "frozen" : !available ? "loading"
        : handle == null ? "unresponsive" : !account ? "login" : !accountMatched ? "mismatch" : "ready");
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
      plan: automatic, runtime, tabs, pageReady, accountMatched, now, focus, queue: scheduleQueue(plan),
      pageStatus,
      english: root.XrcInteractionAgentPool?.isEnglishMarket(account), gate: dailyPlanGate(plan, now),
      due: new Set(dueTaskModes(automatic, now)), dailyPlan: normalizeDailyPlan(plan.dailyPlan),
      done: dailyPlanDoneToday(plan, now), today: shanghaiDateKey(now), tomorrow: midnight(now) + DAY,
      stored, likeKey, budgets: { comments, posts, community }
    };
    return { platform: "x", account, tasks: QUEUED_TASKS.map(mode => card(mode, facts)) };
  }

  async function reviewPending(mode) {
    const key = PUBLISH_LIST[mode];
    if (!key) return false;
    const saved = (await chrome.storage.local.get(key))?.[key];
    return Boolean(saved?.needsReview && !saved.running);
  }

  const kinds = { poster: "normal", "poster-en": "en", "poster-mutual": "mutual", "poster-premium": "premium" };
  function pendingEvidence(list, mode, plan, queue) {
    const first = list?.items?.[0];
    if (!list?.needsReview || list.running || !first?.id || first.id !== list.currentSourceId
      || !list.currentPost?.trim() || list.postKind !== kinds[mode]) return null;
    if (list.submittedAt) {
      return list.submissionAccount && sameAccount(list.submissionAccount, plan.accountHandle)
        ? { submittedAt: list.submittedAt } : null;
    }
    // Before submission timestamps were persisted, the unsent queue retained
    // the account and time of a missed toast. Require a unique matching turn.
    const dispatched = Number(plan.items?.[mode]?.lastDispatchAt);
    const pending = queue?.filter(e => e.task === "tweet-post" && e.postKind === kinds[mode]
      && e.result === "failed" && e.errorCode === "send-unconfirmed" && e.accountHandle
      && sameAccount(e.accountHandle, plan.accountHandle) && e.occurredAt >= dispatched
      && e.occurredAt - dispatched <= 120000);
    if (!dispatched || pending?.length !== 1 || first.text !== list.currentPost) return null;
    return { submittedAt: dispatched, priorId: pending[0].id, failedAt: pending[0].occurredAt };
  }

  async function readPublishedStatus(tabs, accountHandle, text, evidence) {
    for (const tab of tabs) {
      const result = await sendTabMessageWithTimeout(tab.id, {
        type: "xrc-post-readback", accountHandle, text, submittedAt: evidence.submittedAt
      }).catch(() => null);
      const id = result?.statusId;
      if (!result?.ok || !result.accountHandle || !sameAccount(result.accountHandle, accountHandle)
        || typeof id !== "string" || !/^\d{18,20}$/u.test(id)) continue;
      const at = Number(BigInt(id) >> 22n) + 1288834974657;
      if (at < evidence.submittedAt || at > evidence.submittedAt + 120000 || at > Date.now() + 10000
        || (evidence.failedAt && at > evidence.failedAt) || shanghaiDateKey(at) !== shanghaiDateKey(Date.now())) continue;
      return { id, at };
    }
    return null;
  }

  // Read only an already open account profile or the assigned home timeline.
  // Never open a tab or repeat a post to obtain a receipt.
  async function reconcilePublished() {
    const stored = await chrome.storage.local.get(Object.values(PUBLISH_LIST));
    if (!Object.values(stored).some(row => row?.needsReview && !row.running)) return;
    const plan = await readTaskSchedule({ readOnly: true });
    const handle = accountHandleFrom(plan.accountHandle);
    if (!handle || !plan.workTabId || kinds[plan.current]) return;
    const pages = (await openXSiteTabs() || []).filter(tab => !tab.discarded && !tab.frozen
      && !tab.pendingUrl && tab.status !== "loading" && !/xrcContext|xrcOutcomeReadOnly/u.test(tab.url));
    const work = pages.find(tab => tab.id === Number(plan.workTabId));
    if (!work || watchdogAccessPath(work.url)) return;
    const owner = "/" + handle.toLowerCase();
    const tabs = pages.filter(t => pathnameOf(t.url).toLowerCase().replace(/\/$/, "") === owner
      || (t.id === work.id && pathnameOf(t.url) === "/home"));
    if (!tabs.length) return;
    const login = await root.XrcCommunityReceipt.sessionHandle(undefined, { tabId: work.id });
    if (!login || !sameAccount(handle, login)) return;
    const queue = (await chrome.storage.local.get("xrcCommunityReport")).xrcCommunityReport?.queue;
    for (const [mode, postKind] of Object.entries(kinds)) {
      const key = PUBLISH_LIST[mode];
      const list = stored[key];
      const evidence = pendingEvidence(list, mode, plan, queue);
      if (!evidence) continue;
      const post = await readPublishedStatus(tabs, handle, list.currentPost, evidence);
      if (!post) continue;
      const latest = await chrome.storage.local.get([key, "xrcPosterHistoryV2", "xrcPosterPremiumDaily"]);
      const fresh = latest[key];
      if (!fresh?.needsReview || fresh.running || fresh.currentPost !== list.currentPost
        || fresh.currentSourceId !== list.currentSourceId || fresh.submittedAt !== list.submittedAt
        || fresh.items?.[0]?.id !== list.currentSourceId) continue;
      const current = await readTaskSchedule({ readOnly: true });
      if (current.workTabId !== plan.workTabId || !current.accountHandle || !sameAccount(current.accountHandle, handle)
        || kinds[current.current]) return;
      const event = { task: "tweet-post", result: "success", resultId: post.id, accountHandle: handle, postKind, occurredAt: post.at };
      if (!await root.XrcCommunityReceipt.acceptVerifiedPost({ ...event, statusId: post.id, priorId: evidence.priorId })) continue;
      if (!await noteScheduledAction(event, mode)) continue;

      const history = latest.xrcPosterHistoryV2 || {};
      const [first, ...items] = fresh.items;
      const published = { sourceId: first.id, text: fresh.currentPost, topic: first.topic, source: first.source,
        sourceUrl: first.sourceUrl, postKind, at: post.at, statusId: post.id };
      const patch = { xrcPosterHistoryV2: {
        ...history, sourceIds: [...new Set([...(history.sourceIds || []), first.id])].slice(-10000),
        published: [...(history.published || []), published].slice(-2000)
      } };
      let nextAt = Number(fresh.reviewNextAt) || 0;
      if (postKind === "premium") {
        const daily = latest.xrcPosterPremiumDaily || fresh.premiumDaily;
        const date = shanghaiDateKey(post.at);
        const count = (daily?.date === date ? Number(daily.count) || 0 : 0) + 1;
        patch.xrcPosterPremiumDaily = fresh.premiumDaily = { date, count };
        nextAt = root.XInteractionPoster.nextPremiumPostAt(post.at + 1, current.rules[mode].dailyQuota);
      } else if (postKind !== "mutual") {
        nextAt = Math.max(nextAt, root.XInteractionPoster.scheduleNextNormalPostAt(post.at, Math.random, fresh.schedulePace));
      }
      patch[key] = { ...fresh, needsReview: false, currentPost: "", currentSourceId: "", items,
        lastSentText: fresh.currentPost, lastError: "", count: (Number(fresh.count) || 0) + 1,
        nextPostAt: Math.max(Number(fresh.nextPostAt) || 0, nextAt), submittedAt: 0, submissionAccount: "", reviewNextAt: 0 };
      await chrome.storage.local.set(patch);
      noteEngine(mode, "verified-post");
    }
  }

  root.XrcPoolX = Object.freeze({ source, reviewPending, reconcilePublished });
})(globalThis);
