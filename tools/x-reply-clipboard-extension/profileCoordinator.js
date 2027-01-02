// One service worker per Chrome profile. Platform schedulers persist ownership
// before navigating, so a worker restart can recover the slot from their state.
(function initProfileCoordinator(root) {
  "use strict";

  // Never log model output, free-form task details, page URLs, identities or exceptions.
  // Only fixed status codes and local scheduler counters enter the diagnostic snapshot.
  function reasonCode(value) {
    if (!value) return "";
    const reasons = [
      [/正在执行|执行位|占用/, "occupied"], [/待核对|上次提交|重新准备|等待确认/, "review"],
      [/限制|风控|风险|安全验证|频繁|限流/, "risk"], [/语言/, "language"], [/账号|登录|绑定/, "account"],
      [/暂停|手动停止/, "paused"], [/手动任务|手动启动/, "manual"],
      [/读不到|核对群发额度/, "quota-unknown"], [/额度|上限/, "quota"],
      [/时段|时间窗/, "window"], [/冷却|间隔|未认领/, "cooldown"],
      [/页面|页签|执行页/, "page"], [/就绪/, "not-ready"], [/不在统一池|任务不存在/, "changed"]
    ];
    return reasons.find(([pattern]) => pattern.test(value))?.[1] || "rejected";
  }

  function summarize(pool, now, api) {
    const active = pool.cards.find(card => card.active);
    const filtered = {};
    let candidates = 0;
    const tasks = pool.cards.map(card => {
      const reason = api.eligibleReason(card, { activePlatform: active?.platform }, now);
      const holdReason = reason === "冷却中" && card.timing?.riskCooldownUntil > now ? "risk"
        : reason === "冷却中" && card.timing?.windowAt > now ? "window" : reasonCode(reason);
      if (holdReason) filtered[holdReason] = (filtered[holdReason] || 0) + 1;
      else candidates++;
      const { platform, taskId, nextAt, quotaReached, pageReady, accountMatched, paused, blocked, active: running, score } = card;
      const pageStatus = /^(ready|loading|closed|discarded|frozen|unresponsive|login|mismatch|risk|account-access)$/.test(card.pageStatus) ? card.pageStatus : "";
      const quota = /^(?:[0-9 /·]|文字图片帖|互关帖|转发|每日目标|每轮最多|个个人会话|今日已签到|今日未签到|剩余|次|额度未确认)+$/u.test(card.quota) ? card.quota : "";
      return { platform, taskId, holdReason, nextAt, quota, quotaReached, pageReady, pageStatus, accountMatched,
        enabled: card.scheduleEnabled, paused, blocked, active: running, score, timing: card.timing };
    });
    return { candidates, filtered, tasks };
  }

  function create({ poolApi, snapshot, select, dispatch, maintain, whenIdle, pendingManual, record, diagnose, serialize, clock = () => Date.now() }) {
    let pending;
    let queue = Promise.resolve();
    const enqueue = serialize || (work => {
      const result = queue.then(work);
      queue = result.catch(() => {});
      return result;
    });

    async function run(trace) {
      trace.stage = "maintain";
      if (await maintain() === false) return { ok: true, skipped: "maintenance" };
      trace.stage = "snapshot";
      const initial = await snapshot();
      Object.assign(trace, summarize(initial, clock(), poolApi));
      if (initial.cards.some(card => card.active)) return { ok: true, skipped: "occupied" };
      if (await whenIdle?.() === false) return { ok: true, skipped: "maintenance" };
      // Explicit user requests stay outside the model's permissions. The X
      // executor applies its existing manual-start rules within this same slot.
      const manual = await pendingManual?.(initial);
      if (manual) {
        trace.stage = "dispatch";
        trace.source = "manual";
        trace.selected = manual.platform + "/" + manual.taskId;
        const result = await dispatch(manual, { manual: true });
        if (result?.ok) await record({ key: manual.key, platform: manual.platform, label: manual.label, source: "manual", at: clock() });
        return result;
      }
      const candidates = poolApi.eligibleTasks(initial, {}, clock());
      if (!candidates.length) return { ok: true, skipped: "busy-or-waiting" };

      // A model only chooses from the offered snapshot. In particular it has no
      // access to manual-start, settings, page navigation or confirmation APIs.
      let choice;
      trace.stage = "select";
      try {
        choice = await select(candidates, reason => {
          trace.harness = ["timeout", "invalid", "unavailable"].includes(reason) ? reason : "unavailable";
        });
      } catch { trace.harness = "unavailable"; }
      const original = candidates.find(c => c.platform === choice?.platform && c.taskId === choice.taskId && c.account === choice.account);
      trace.harness ||= original ? "selected" : "invalid";
      if (original) trace.proposed = original.platform + "/" + original.taskId;
      trace.stage = "recheck";
      const fresh = await snapshot();
      const now = clock();
      const offered = new Map(candidates.map(card => [card.key, card]));
      const checked = poolApi.validateSelection(fresh, choice, {}, now);
      // An edited persona invalidates the old ranking, even if the account stayed the same.
      const sameStrategy = fresh.cards.every(card => {
        const previous = offered.get(card.key);
        return !previous || (card.strategy === previous.strategy && card.strategyWeight === previous.strategyWeight);
      });
      const accepted = checked.ok && sameStrategy && offered.has(checked.card.key);
      // Re-read all platforms before filtering the candidate set. A task that
      // just became active on another account still owns the entire slot.
      const remaining = poolApi.eligibleTasks(fresh, {}, now).filter(card => offered.has(card.key));
      trace.remaining = remaining.length;
      if (!accepted && original) trace.harness = sameStrategy ? "changed" : "strategy-changed";
      const card = accepted ? poolApi.preferReply(checked.card, remaining) : poolApi.chooseNext({ cards: remaining }, {}, now);
      if (!card) {
        Object.assign(trace, summarize(fresh, now, poolApi));
        return { ok: true, skipped: "changed" };
      }
      trace.stage = "dispatch";
      trace.selected = card.platform + "/" + card.taskId;
      trace.source = accepted ? (card.key === checked.card.key ? "harness" : "priority") : "fallback";

      // Never try a second executor after a possibly successful dispatch.
      const result = await dispatch(card);
      if (!result?.ok) return result || { ok: false, reason: "执行器未确认" };
      const decision = {
        key: card.key, label: card.label, platform: card.platform,
        strategy: card.strategy, score: card.score, source: trace.source, at: clock()
      };
      trace.stage = "record";
      await record(decision);
      return { ok: true, decision };
    }

    async function cycle() {
      const trace = { at: clock() };
      let result;
      try {
        result = await run(trace);
        return result;
      } finally {
        trace.harness ||= "not-called";
        trace.outcome = result?.skipped || (result?.ok ? "dispatched" : result ? "rejected" : "error");
        if (!result?.ok) trace.failure = reasonCode(result?.reason || result?.error) || trace.stage;
        trace.durationMs = Math.max(0, clock() - trace.at);
        try { await diagnose?.(trace); } catch { /* diagnostics must never retry a dispatch */ }
      }
    }

    function tick() {
      if (!pending) pending = enqueue(cycle).finally(() => { pending = null; });
      return pending;
    }

    function request() {
      // Kicks can originate inside a platform's own serial queue. Never wait
      // for that same queue from the caller that is currently holding it.
      void tick().catch(() => console.warn("统一排班本轮未完成，请查看本机排班诊断"));
    }

    function manual(platform, work) {
      return enqueue(async () => {
        const pool = await snapshot();
        if (pool.cards.some(card => card.active && card.platform !== platform)) {
          return { ok: false, error: "其他平台正在执行，请等本轮结束" };
        }
        return work();
      });
    }

    return Object.freeze({ tick, request, manual });
  }

  root.createProfileCoordinator = create;
  if (typeof module === "object" && module.exports) module.exports = create;
})(typeof globalThis !== "undefined" ? globalThis : this);
