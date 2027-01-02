// 非 X 平台共用的站内调度。一个平台同一时间只占一个已打开的页签，只跑一个任务。
// 平台差异由适配器提供：存储键、页签识别、到期判断、目标页面、派发消息。
// 只在用户已打开的站点页签里执行，从不自动开新页签。
(function initPlatformScheduler(root) {
  "use strict";

  const DISPATCH_MS = 120000;
  const RELEASE_MS = 600000;
  const PROBE_MS = 1500;
  // 掘金登录接口自身超时为 7 秒。身份和额度依赖网络，活动探测仍只读页面状态。
  const NETWORK_PROBE_MS = 8000;
  const DELIVERY_RETRY_MS = [350, 1200, 3000];
  const IDLE = Object.freeze({ activeTask: "", running: false, activeAt: 0, dispatchedAt: 0, ownerDocument: "", poolAccount: "", manual: false });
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
   * poolPlatform / poolCore()  仅统一池中的平台提供；未登记的平台保留原排班
   * probeType                  页面活动探测消息；不提供时只按时间释放
   * text: { unknown, openFirst, closed }
   */
  function createPlatformScheduler(adapter) {
    const { tabUrls, isTab, text } = adapter;
    const coordinator = () => adapter.poolPlatform && root.XrcProfileCoordinator;
    let queue = Promise.resolve();

    function serialize(work) {
      const result = queue.then(work);
      queue = result.catch(() => {});
      return result;
    }

    // 先经过 Profile 队列，再进入站内队列。反过来会与统一池读取本站状态互相等待。
    function manual(work) {
      const profile = coordinator();
      return profile ? profile.manual(adapter.poolPlatform, () => serialize(work)) : serialize(work);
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

    async function setSchedule(enabled, patch = {}) {
      if (typeof enabled !== "boolean") throw new Error("排班开关无效");
      const { settings, state, scheduler } = await read();
      const next = adapter.normalizeSettings({ ...settings, ...patch, scheduleEnabled: enabled }, state);
      await chrome.storage.local.set({ [adapter.keys().settings]: next });
      // 取消尚未开始的自动派发，运行和核对中的任务继续持有执行位。
      if (!enabled && !scheduler.running && scheduler.activeTask && !scheduler.manual
        && state.feedRun?.dispatch !== scheduler.dispatchedAt) await write(IDLE);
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

    async function probe(tabId, message) {
      const network = message.type === "csdnia-pool-quota"
        || message.type === "xrc-pool-probe" && message.platform === "juejin";
      let timer;
      try {
        return await Promise.race([
          chrome.tabs.sendMessage(tabId, message),
          new Promise((resolve) => { timer = setTimeout(() => resolve(null), network ? NETWORK_PROBE_MS : PROBE_MS); })
        ]);
      } catch { return null; /* 页面脚本已卸载或是旧版本，按时间释放 */ }
      finally { if (timer) clearTimeout(timer); }
    }

    // 页面可能在上报结束前就跳走。探测只读页面自己的状态，不会再进本队列。
    async function reconcile(scheduler, { persist = true } = {}) {
      const update = patch => persist ? write(patch) : { ...scheduler, ...patch };
      if (!scheduler.running && !scheduler.activeTask) return scheduler;
      const tab = await existingTab(scheduler);
      // 执行中但没有记下页签时无从核对，只按时间释放，避免误放行第二个任务。
      const unknownTab = scheduler.running && !Number.isInteger(scheduler.tabId);
      if (!scheduler.activeTask || (!tab && !unknownTab)) return update(IDLE);
      if (!scheduler.running) return scheduler;
      const age = Date.now() - (Number(scheduler.activeAt) || 0);
      if (age >= 0 && age < DISPATCH_MS) return scheduler;
      const reply = tab && adapter.probeType ? await probe(tab.id, { type: adapter.probeType, task: scheduler.activeTask }) : null;
      if (reply?.running && reply.task === scheduler.activeTask) return update({ activeAt: Date.now() });
      if (reply?.running === false) return update(IDLE);
      return age >= 0 && age < RELEASE_MS ? scheduler : update(IDLE);
    }

    function dispatchLeft(scheduler, now = Date.now()) {
      const age = now - (Number(scheduler.dispatchedAt) || 0);
      return scheduler.activeTask && age >= 0 ? Math.max(0, DISPATCH_MS - age) : 0;
    }

    /** 立即执行前的占用提示；空字符串表示可以开始。 */
    function busyError(scheduler) {
      const label = adapter.taskLabel(scheduler.activeTask) || "当前任务";
      if (scheduler.running) return `「${label}」正在执行，请稍后再试`;
      const left = dispatchLeft(scheduler);
      return left > 0 ? `「${label}」正在等页面响应，最多还需 ${Math.ceil(left / 1000)} 秒` : "";
    }

    function unclaimed(scheduler, state) {
      // 只让从未开始的自动派发暂时让位。已经认领的信息流由站内预占和核对逻辑处理。
      if (!scheduler.poolAccount || scheduler.manual || state.feedRun?.dispatch === scheduler.dispatchedAt) return IDLE;
      return {
        ...IDLE, waiting: "执行页未响应",
        retryAt: { ...scheduler.retryAt, [scheduler.activeTask]: Date.now() + 60000 }
      };
    }

    function dispatch(tabId, task, manual = false, dispatchedAt = 0, attempt = 0) {
      // 不等页面回复：页面的活动上报和回调也走这条队列，等待会互相卡住。
      const message = adapter.message(task);
      if (manual) message.manual = true;
      const failed = error => {
        // document_idle 的内容脚本可能晚于 complete。只有明确未送达才能重试；
        // 断开回信、执行超时等结果不明确的情况保留原锁，不能再发一次。
        if (!dispatchedAt || !/Receiving end does not exist/i.test(error?.message || "")) return;
        const delay = DELIVERY_RETRY_MS[attempt];
        setTimeout(() => serialize(async () => {
          const { scheduler, state } = await read();
          if (scheduler.running || scheduler.tabId !== tabId || scheduler.activeTask !== task
            || scheduler.dispatchedAt !== dispatchedAt || !dispatchLeft(scheduler)
            || state.feedRun?.dispatch === dispatchedAt) return;
          if (!delay) {
            await write(unclaimed(scheduler, state));
            return;
          }
          const tab = await existingTab(scheduler);
          if (tab && !tab.pendingUrl && !tab.discarded && !tab.frozen && onPage(tab.url, adapter.pageFor(task))) {
            dispatch(tabId, task, manual, dispatchedAt, attempt + 1);
          }
        }).catch(() => {}), delay || 0);
      };
      try { Promise.resolve(chrome.tabs.sendMessage(tabId, message)).catch(failed); } catch (error) { failed(error); }
    }

    function onPage(tabUrl, page) {
      if (!page) return true;
      try {
        return adapter.samePage ? adapter.samePage(tabUrl, page) : new URL(tabUrl).href === new URL(page).href;
      } catch { return false; }
    }

    async function keepWorkingTab(scheduler, { afterUpdate = false } = {}) {
      // 只在协调器巡检已派发过的同一执行页时保活，不操作用户打开的其他同站页面。
      if (!Number.isInteger(scheduler.tabId)) return;
      const tab = await existingTab(scheduler);
      if (!tab || tab.pendingUrl || tab.status === "loading") return;
      // 旧版只保留 tabId，升级后仍须命中一个明确的站内执行地址。
      const ids = adapter.taskIds();
      const tasks = scheduler.workingTask === undefined ? ids : ids.filter(task => task === scheduler.workingTask);
      if (!tasks.some(task => {
        const page = adapter.pageFor(task);
        return page && onPage(tab.url, page);
      })) return;
      try {
        if (tab.autoDiscardable === true) await chrome.tabs.update(tab.id, { autoDiscardable: false });
        if (scheduler.activeTask || scheduler.running) return;
        if (tab.discarded) await chrome.tabs.reload(tab.id);
        else if (afterUpdate && !tab.active && !tab.frozen) {
          // An extension update disconnects old content scripts. Reattach only
          // on a registered idle feed, never on an editor, login or review page.
          const path = new URL(tab.url).pathname;
          if (/^\/(?:recommended|explore|hot|follow)?\/?$/.test(path)) {
            await chrome.tabs.reload(tab.id);
          }
        }
      } catch { /* 页面可能已关闭。下轮仍须重新核对登录态。 */ }
    }

    function owns(scheduler, task, sender) {
      return scheduler.activeTask === task && scheduler.tabId === sender?.tab?.id
        && (!scheduler.ownerDocument || scheduler.ownerDocument === sender.documentId);
    }

    // 换页后原标签页可能换了账号、改了排班或跳到了登录页。副作用开始前由页面再次认领。
    function canStart({ settings, state, scheduler }, message, sender) {
      if (!coordinator()) return true;
      const task = message.task;
      if (scheduler.activeTask !== task || scheduler.tabId !== sender?.tab?.id || !adapter.taskIds().includes(task)) return false;
      const resume = scheduler.running && message.resume && scheduler.ownerDocument !== sender.documentId;
      if (scheduler.running ? !resume : message.resume || !dispatchLeft(scheduler)) return false;
      if (!scheduler.poolAccount) return true;
      const url = sender.url || sender.tab.url;
      // 仅手动派发可单次越过平台暂停，仍走同一账号、限额、待核对与冷却判断。
      const effective = scheduler.manual ? { ...settings, scheduleEnabled: true, enabled: { ...settings.enabled, [task]: true } } : settings;
      return adapter.isTab({ url }) && (resume || onPage(url, adapter.pageFor(task)))
        && root.XrcPoolPlatforms.matches(adapter.poolPlatform, scheduler.poolAccount, message.account)
        && root.XrcPoolPlatforms.matches(adapter.poolPlatform, root.XrcPoolPlatforms.boundAccount(adapter.poolPlatform, settings), message.account)
        && adapter.nextDue({ settings: effective, state, now: Date.now(), prefer: task }) === task;
    }

    async function ensureTab(task, { focus = false, adoptTabId = null, verifiedTab = null, poolAccount = "", manual = false } = {}) {
      if (!adapter.taskIds().includes(task)) throw new Error(text.unknown);
      if (manual && !verifiedTab && adapter.poolPlatform && root.XrcTaskPool) {
        if (!coordinator() || !root.XrcPoolPlatforms) throw new Error("统一排班未就绪");
        const page = await root.XrcPoolPlatforms.verifyManualPage(adapter.poolPlatform, task, adoptTabId);
        verifiedTab = page.tab;
        poolAccount = page.account;
      }
      let tab;
      if (verifiedTab) {
        // 统一池已对这个页签做过账号探测，不能退回另一个未核对的页签。
        tab = await tabById(verifiedTab.id);
        if (!tab || tab.url !== verifiedTab.url || tab.pendingUrl || tab.discarded || tab.frozen || tab.status === "loading") throw new Error(text.openFirst);
      } else {
        const { scheduler } = await read();
        tab = await existingTab(scheduler) || await tabById(adoptTabId);
        if (!tab) tab = (await openTabs()).find((item) => Number.isInteger(item?.id) && item.id > 0) || null;
      }
      if (!tab) throw new Error(text.openFirst);
      const url = adapter.pageFor(task);
      const same = onPage(tab.url || "", url);
      const tabId = tab.id;
      const dispatchedAt = Date.now();
      await write({ ...IDLE, tabId, activeTask: task, dispatchedAt, waiting: "", poolAccount, manual,
        workingTask: verifiedTab && poolAccount ? task : "" });
      try {
        const preventDiscard = verifiedTab && poolAccount && tab.autoDiscardable === true;
        if (!same) tab = await chrome.tabs.update(tabId, { url, active: focus, ...(preventDiscard ? { autoDiscardable: false } : {}) }) || { ...tab, url };
        else if (focus || preventDiscard) tab = await chrome.tabs.update(tabId, {
          ...(focus ? { active: true } : {}), ...(preventDiscard ? { autoDiscardable: false } : {})
        }) || tab;
      } catch (error) {
        await write(IDLE);
        throw error;
      }
      // 换页时等 onUpdated 完成再派发；已在目标页就立刻派发。
      if (same) dispatch(tabId, task, manual, poolAccount ? dispatchedAt : 0);
      return tab;
    }

    async function kick({ prefer = "", adoptTabId = null } = {}) {
      const profile = coordinator();
      if (profile || (adapter.poolPlatform && root.XrcTaskPool)) {
        // 此处已持有站内队列，不能等待统一调度再次读取本站。
        profile?.request();
        return { ok: true, skipped: "profile" };
      }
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
      if (adapter.poolPlatform && root.XrcTaskPool) {
        // 统一 worker 只保留 Profile 分钟闹钟。升级后浏览器可能还持有老站点闹钟。
        chrome.alarms?.clear?.(alarmName);
      } else if (chrome.alarms?.create) {
        chrome.alarms.create(alarmName, { periodInMinutes: 1 });
        chrome.alarms.onAlarm.addListener((alarm) => {
          if (alarm?.name === alarmName) serialize(() => kick()).catch(() => {});
        });
      }
      if (!chrome.tabs?.onRemoved) return;
      chrome.tabs.onRemoved.addListener((tabId) => {
        serialize(async () => {
          const { scheduler } = await read();
          if (scheduler.tabId === tabId) await write({ ...IDLE, tabId: null, workingTask: "" });
        }).catch(() => {});
      });
      chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
        if (changeInfo.status !== "complete") return;
        serialize(async () => {
          const { scheduler } = await read();
          if (scheduler.tabId !== tabId || scheduler.running || !dispatchLeft(scheduler)) return;
          if (scheduler.poolAccount) {
            const tab = await existingTab(scheduler);
            if (!tab || !onPage(tab.url, adapter.pageFor(scheduler.activeTask))) return;
          }
          dispatch(tabId, scheduler.activeTask, scheduler.manual, scheduler.poolAccount ? scheduler.dispatchedAt : 0);
        }).catch(() => {});
      });
    }

    const api = Object.freeze({
      serialize, manual, read, write, setSchedule, existingTab, openTabs, probe, reconcile, dispatchLeft, busyError, owns, canStart,
      dispatch, ensureTab, keepWorkingTab, unclaimed, kick, kickLater, install
    });
    if (adapter.poolPlatform) createPlatformScheduler.platforms.set(adapter.poolPlatform, { adapter, scheduler: api });
    return api;
  }

  createPlatformScheduler.platforms = new Map();
  createPlatformScheduler.IDLE = IDLE;
  root.createPlatformScheduler = createPlatformScheduler;
  if (typeof module === "object" && module.exports) module.exports = createPlatformScheduler;
})(typeof globalThis !== "undefined" ? globalThis : this);
