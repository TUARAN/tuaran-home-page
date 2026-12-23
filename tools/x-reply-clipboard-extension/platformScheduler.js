// 掘金、小红书、CSDN 共用的站内调度。一个平台同一时间只占一个已打开的页签，只跑一个任务。
// 平台差异由适配器提供：存储键、页签识别、到期判断、目标页面、派发消息。
// 只在用户已打开的站点页签里执行，从不自动开新页签。
(function initPlatformScheduler(root) {
  "use strict";

  const DISPATCH_MS = 120000;
  const RELEASE_MS = 600000;
  const PROBE_MS = 1500;
  const IDLE = Object.freeze({ activeTask: "", running: false, activeAt: 0, dispatchedAt: 0, ownerDocument: "" });
  const record = (value) => value && typeof value === "object" ? value : {};

  /**
   * keys()                     → { settings, state, scheduler } 存储键
   * normalizeSettings / normalizeState
   * tabUrls, isTab(tab)        页签查询范围与识别
   * taskIds(), taskLabel(id)   任务清单
   * nextDue({ settings, state, now, prefer }) → 到期任务 id；prefer 未到期时返回别的任务
   * pageFor(id)                目标页面；空字符串表示任意站内页都能执行
   * samePage(tabUrl, page)     默认按完整地址比较
   * message(id)                派发给页面的消息
   * probeType                  页面活动探测消息；不提供时只按时间释放
   * text: { unknown, openFirst, closed }
   */
  function createPlatformScheduler(adapter) {
    const { tabUrls, isTab, text } = adapter;
    let queue = Promise.resolve();

    function serialize(work) {
      const result = queue.then(work);
      queue = result.catch(() => {});
      return result;
    }

    async function read() {
      const keys = adapter.keys();
      const stored = await chrome.storage.local.get([keys.settings, keys.state, keys.scheduler]);
      return {
        settings: adapter.normalizeSettings(stored[keys.settings], stored[keys.state]),
        state: adapter.normalizeState(stored[keys.state]),
        scheduler: record(stored[keys.scheduler])
      };
    }

    async function write(patch) {
      const key = adapter.keys().scheduler;
      const stored = await chrome.storage.local.get(key);
      const next = { ...record(stored[key]), ...patch };
      await chrome.storage.local.set({ [key]: next });
      return next;
    }

    async function tabById(tabId) {
      if (!Number.isInteger(tabId)) return null;
      try {
        const tab = await chrome.tabs.get(tabId);
        return tab && isTab(tab) ? tab : null;
      } catch { return null; }
    }

    const existingTab = (scheduler) => tabById(scheduler?.tabId);

    async function openTabs() {
      try {
        const tabs = await chrome.tabs.query({ url: tabUrls });
        return Array.isArray(tabs) ? tabs.filter(isTab) : [];
      } catch { return []; }
    }

    async function probe(tabId, task) {
      if (!adapter.probeType) return null;
      let timer;
      try {
        return await Promise.race([
          chrome.tabs.sendMessage(tabId, { type: adapter.probeType, task }),
          new Promise((resolve) => { timer = setTimeout(() => resolve(null), PROBE_MS); })
        ]);
      } catch { return null; /* 页面脚本已卸载或是旧版本，按时间释放 */ }
      finally { if (timer) clearTimeout(timer); }
    }

    // 页面可能在上报结束前就跳走。探测只读页面自己的状态，不会再进本队列。
    async function reconcile(scheduler) {
      if (!scheduler.running && !scheduler.activeTask) return scheduler;
      const tab = await existingTab(scheduler);
      // 执行中但没有记下页签时无从核对，只按时间释放，避免误放行第二个任务。
      const unknownTab = scheduler.running && !Number.isInteger(scheduler.tabId);
      if (!scheduler.activeTask || (!tab && !unknownTab)) return write(IDLE);
      if (!scheduler.running) return scheduler;
      const age = Date.now() - (Number(scheduler.activeAt) || 0);
      if (age >= 0 && age < DISPATCH_MS) return scheduler;
      const reply = tab ? await probe(tab.id, scheduler.activeTask) : null;
      if (reply?.running && reply.task === scheduler.activeTask) return write({ activeAt: Date.now() });
      if (reply?.running === false) return write(IDLE);
      return age >= 0 && age < RELEASE_MS ? scheduler : write(IDLE);
    }

    function dispatchLeft(scheduler, now = Date.now()) {
      return scheduler.activeTask ? Math.max(0, DISPATCH_MS - (now - (Number(scheduler.dispatchedAt) || 0))) : 0;
    }

    /** 立即执行前的占用提示；空字符串表示可以开始。 */
    function busyError(scheduler) {
      const label = adapter.taskLabel(scheduler.activeTask) || "当前任务";
      if (scheduler.running) return `「${label}」正在执行，请稍后再试`;
      const left = dispatchLeft(scheduler);
      return left > 0 ? `「${label}」正在等页面响应，最多还需 ${Math.ceil(left / 1000)} 秒` : "";
    }

    function dispatch(tabId, task) {
      // 不等页面回复：页面的活动上报和回调也走这条队列，等待会互相卡住。
      try { Promise.resolve(chrome.tabs.sendMessage(tabId, adapter.message(task))).catch(() => {}); } catch { /* 页签刚关闭 */ }
    }

    function onPage(tabUrl, page) {
      if (!page) return true;
      try {
        return adapter.samePage ? adapter.samePage(tabUrl, page) : new URL(tabUrl).href === new URL(page).href;
      } catch { return false; }
    }

    async function ensureTab(task, { focus = false, adoptTabId = null } = {}) {
      if (!adapter.taskIds().includes(task)) throw new Error(text.unknown);
      const { scheduler } = await read();
      let tab = await existingTab(scheduler) || await tabById(adoptTabId);
      if (!tab) tab = (await openTabs()).find((item) => Number.isInteger(item?.id) && item.id > 0) || null;
      if (!tab) throw new Error(text.openFirst);
      const url = adapter.pageFor(task);
      const same = onPage(tab.url || "", url);
      const tabId = tab.id;
      if (!same) tab = await chrome.tabs.update(tabId, { url, active: focus }) || { ...tab, url };
      else if (focus) tab = await chrome.tabs.update(tabId, { active: true }) || tab;
      await write({ ...IDLE, tabId, activeTask: task, dispatchedAt: Date.now(), waiting: "" });
      // 换页时等 onUpdated 完成再派发；已在目标页就立刻派发。
      if (same) dispatch(tabId, task);
      return tab;
    }

    async function kick({ prefer = "", adoptTabId = null } = {}) {
      const { settings, state, scheduler: stored } = await read();
      const scheduler = await reconcile(stored);
      if (scheduler.running) return { ok: true, skipped: "running" };
      const now = Date.now();
      if (dispatchLeft(scheduler, now) > 0) return { ok: true, skipped: "dispatched" };
      const due = (id) => adapter.nextDue({ settings, state, now, prefer: id });
      // 页面一直没有回应的任务让到队尾，不挡住后面的任务。
      const ids = adapter.taskIds();
      const last = ids.indexOf(scheduler.activeTask);
      const alternate = last < 0 ? "" : [...ids.slice(last + 1), ...ids.slice(0, last)].find((id) => due(id) === id);
      const task = due(prefer || alternate || "");
      if (!task) {
        await write({ activeTask: "", dispatchedAt: 0, waiting: "" });
        return { ok: true, task: "" };
      }
      const tabs = await openTabs();
      if (!tabs.length) {
        await write({ activeTask: "", dispatchedAt: 0, waiting: text.closed });
        return { ok: true, task: "", waiting: "site-closed" };
      }
      await ensureTab(task, { adoptTabId: adoptTabId || tabs[0]?.id });
      return { ok: true, task, waiting: "" };
    }

    function kickLater(ms) {
      setTimeout(() => serialize(() => kick()).catch(() => {}), ms);
    }

    function install(alarmName) {
      if (typeof chrome === "undefined") return;
      if (chrome.alarms?.create) {
        chrome.alarms.create(alarmName, { periodInMinutes: 1 });
        chrome.alarms.onAlarm.addListener((alarm) => {
          if (alarm?.name === alarmName) serialize(() => kick()).catch(() => {});
        });
      }
      if (!chrome.tabs?.onRemoved) return;
      chrome.tabs.onRemoved.addListener((tabId) => {
        serialize(async () => {
          const { scheduler } = await read();
          if (scheduler.tabId === tabId) await write({ ...IDLE, tabId: null });
        }).catch(() => {});
      });
      chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
        if (changeInfo.status !== "complete") return;
        serialize(async () => {
          const { scheduler } = await read();
          if (scheduler.tabId === tabId && !scheduler.running && dispatchLeft(scheduler) > 0) dispatch(tabId, scheduler.activeTask);
        }).catch(() => {});
      });
    }

    return Object.freeze({
      serialize, read, write, existingTab, openTabs, reconcile, dispatchLeft, busyError, dispatch, ensureTab, kick, kickLater, install
    });
  }

  createPlatformScheduler.IDLE = IDLE;
  root.createPlatformScheduler = createPlatformScheduler;
  if (typeof module === "object" && module.exports) module.exports = createPlatformScheduler;
})(typeof globalThis !== "undefined" ? globalThis : this);
