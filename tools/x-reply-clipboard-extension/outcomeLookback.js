(function (root) {
  "use strict";
  const KEY = "xrcOutcomeLookback:v1";
  const INTERVAL = 6 * 3600000;
  function allowed(plan, runtime, due, now) {
    return Boolean(plan?.enabled && !plan.current && !due?.length
      && !Object.values(plan.items || {}).some(item => item.blocked || Number(item.resumeAt) > now)
      && !Object.values(runtime?.tasks || {}).some(task => task.running || ["running", "starting", "waiting", "paused", "stopping"].includes(task.phase)));
  }
  function target(account, slot, results, now) {
    if (!/^[a-z0-9_]{1,15}$/.test(account)) return null;
    if (slot % 4 === 0) return `/${account}`;
    if (slot % 4 === 1) return `/${account}/followers`;
    const stage = slot % 4 === 2 ? "day7" : "day1";
    const age = stage === "day7" ? 6 * 86400000 : 86400000;
    const candidates = (results || []).filter(item => /^\d{5,25}$/.test(item.id) && now - item.at >= age && now - item.at <= 7 * 86400000 && !item[stage]);
    candidates.sort((a, b) => a.at - b.at);
    return candidates[0] ? `/${account}/status/${candidates[0].id}` : `/${account}/with_replies`;
  }
  function create({ chrome, facts, results, clock = () => Date.now() }) {
    let running = false;
    async function tick() {
      if (running) return;
      running = true;
      try {
        const state = (await chrome.storage.local.get(KEY))?.[KEY] || { accounts: {} };
        if (state.tabId && clock() < Number(state.closeAt || 0)) return;
        if (state.tabId) {
          const tab = await chrome.tabs.get(state.tabId).catch(() => null);
          // Do not close a tab the user navigated elsewhere.
          if (tab?.url?.includes("xrcOutcomeReadOnly=")) await chrome.tabs.remove(state.tabId);
          delete state.tabId;
          await chrome.storage.local.set({ [KEY]: state });
        }
        const now = clock();
        const f = await facts();
        if (!allowed(f.plan, f.runtime, f.due, now)) return;
        const account = String(f.account || "").toLowerCase();
        const prev = state.accounts?.[account] || {};
        if (now - Number(prev.at || 0) < INTERVAL) return;
        const path = target(account, Number(prev.slot || 0), await results(account), now);
        if (!path) return;
        state.accounts = { ...state.accounts, [account]: { at: now, slot: Number(prev.slot || 0) + 1 } };
        await chrome.storage.local.set({ [KEY]: state });
        const tab = await chrome.tabs.create({ url: `https://x.com${path}?xrcOutcomeReadOnly=${account}`, active: false });
        state.tabId = tab.id;
        state.closeAt = now + 60000;
        await chrome.storage.local.set({ [KEY]: state });
        await chrome.alarms.create("xrc-outcome-lookback-close", { delayInMinutes: 1 });
      } finally { running = false; }
    }
    return { tick };
  }
  const api = { KEY, INTERVAL, allowed, target, create };
  root.XrcOutcomeLookback = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
