// One service worker per Chrome profile. Platform schedulers persist ownership
// before navigating, so a worker restart can recover the slot from their state.
(function initProfileCoordinator(root) {
  "use strict";

  function create({ poolApi, snapshot, select, dispatch, maintain, whenIdle, pendingManual, record, serialize, clock = Date.now }) {
    let pending;
    let queue = Promise.resolve();
    const enqueue = serialize || (work => {
      const result = queue.then(work);
      queue = result.catch(() => {});
      return result;
    });

    async function cycle() {
      if (await maintain() === false) return { ok: true, skipped: "maintenance" };
      const initial = await snapshot();
      if (initial.cards.some(card => card.active)) return { ok: true, skipped: "occupied" };
      if (await whenIdle?.() === false) return { ok: true, skipped: "maintenance" };
      // Explicit user requests stay outside the model's permissions. The X
      // executor applies its existing manual-start rules within this same slot.
      const manual = await pendingManual?.(initial);
      if (manual) {
        const result = await dispatch(manual, { manual: true });
        if (result?.ok) await record({ key: manual.key, platform: manual.platform, label: manual.label, source: "manual", at: clock() });
        return result;
      }
      const candidates = poolApi.eligibleTasks(initial, {}, clock());
      if (!candidates.length) return { ok: true, skipped: "busy-or-waiting" };

      // A model only chooses from the offered snapshot. In particular it has no
      // access to manual-start, settings, page navigation or confirmation APIs.
      let choice;
      try { choice = await select(candidates); } catch { /* use the local ranking */ }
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
      const card = accepted ? checked.card : poolApi.chooseNext({ cards: remaining }, {}, now);
      if (!card) return { ok: true, skipped: "changed" };

      // Never try a second executor after a possibly successful dispatch.
      const result = await dispatch(card);
      if (!result?.ok) return result || { ok: false, reason: "执行器未确认" };
      const decision = {
        key: card.key, label: card.label, platform: card.platform,
        strategy: card.strategy, score: card.score, source: accepted ? "harness" : "fallback", at: clock()
      };
      await record(decision);
      return { ok: true, decision };
    }

    function tick() {
      if (!pending) pending = enqueue(cycle).finally(() => { pending = null; });
      return pending;
    }

    function request() {
      // Kicks can originate inside a platform's own serial queue. Never wait
      // for that same queue from the caller that is currently holding it.
      void tick().catch(error => console.warn("统一排班本轮未完成", error?.message));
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
