(function (root) {
  "use strict";
  const taxonomy = root.InteractionTaxonomy || (typeof require === "function" ? require("../actionTaxonomy.js") : null);
  const FEED_INTERVAL = 10 * 60000;
  const FEED_LIMIT = 10;
  const FOLLOW_TASK = "follow";
  const FOLLOW_INTERVAL = 30 * 60000;
  const FOLLOW_LIMIT = 5;
  const FEED_TASKS = taxonomy.buildActionTasks("juejin");
  const feedTask = id => FEED_TASKS.find(item => item.id === id);
  const PATHS = {
    ...Object.fromEntries(FEED_TASKS.map(item => [item.id, item.kind === "post" ? "https://juejin.cn/" : "https://juejin.cn/pins"])),
    checkin: "https://juejin.cn/user/center/signin",
    pin: "https://juejin.cn/pins/new",
    article: "https://juejin.cn/editor/drafts/new?v=2"
  };
  const TASKS = [
    { id: "checkin", category: taxonomy.labelOf("juejin", "checkin"), label: "签到补签", ruleId: "juejin-checkin", hasPace: false },
    { id: "pin", category: taxonomy.labelOf("juejin", "pin"), label: "发布沸点", ruleId: "juejin-pin", hasPace: true },
    { id: "article", category: taxonomy.labelOf("juejin", "article"), label: "写文章草稿", ruleId: "juejin-article", hasPace: true },
    ...FEED_TASKS
  ];
  const PROFILES = {
    slow: [50, 70], medium: [25, 35], fast: [12, 18], turbo: [6, 10]
  };
  const STORAGE_KEY = "jjiaSettings";
  const STATE_KEY = "jjiaState";
  function dailyLimit(task) {
    const policy = taxonomy?.taskPolicy?.("juejin", task);
    if (policy && (Number.isFinite(policy.dailyLimit) || policy.dailyLimit === Infinity)) return policy.dailyLimit;
    if (task === "pin") return 2;
    if (task === "article") return 1;
    if (task === FOLLOW_TASK) return FOLLOW_LIMIT;
    return feedTask(task) ? FEED_LIMIT : Infinity;
  }
  function feedInterval(task) {
    const policy = taxonomy?.taskPolicy?.("juejin", task);
    return Number(policy?.intervalMs) > 0 ? policy.intervalMs : (task === FOLLOW_TASK ? FOLLOW_INTERVAL : FEED_INTERVAL);
  }
  const TASK_NAMES = {
    ...Object.fromEntries(FEED_TASKS.map(item => [item.id, item.receipt])),
    checkin: "daily-checkin",
    makeupCheckin: "checkin-makeup",
    pin: "pin-post",
    article: "article-post"
  };
  const MAKEUP_MISS_CLASS_RE = /(miss|unsigned|supp|absent|need.?sign|wait|补签)/i;
  function normalizeSettings(raw) {
    const saved = { ...raw };
    delete saved.mode;
    const schedule = taxonomy.scheduleDefaults(TASKS, saved);
    return {
      ...saved,
      ...schedule, enabled: { ...schedule.enabled, makeupCheckin: schedule.scheduleEnabled },
      pace: { pin: "medium", article: "slow", ...saved.pace }
    };
  }
  function dayKey(now = Date.now()) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  }
  function intervalMs(pace, random = Math.random) {
    const [min, max] = PROFILES[pace] || PROFILES.medium;
    return (min + Math.floor(Math.max(0, Math.min(0.999999, Number(random()) || 0)) * (max - min + 1))) * 60000;
  }
  function taskFromPath(pathname) {
    if (/^\/user\/center\/signin\/?$/.test(pathname)) return "checkin";
    if (/^\/pins\/new\/?$/.test(pathname)) return "pin";
    if (/^\/editor\/drafts\/new\/?$/.test(pathname)) return "article";
    return "";
  }
  function hasApiKey(settings) {
    return /^sk-\S{8,}$/.test(String(settings?.apiKey || "").trim());
  }
  function makeupCheckinEnabled(settings) {
    if (!settings?.enabled?.checkin) return false;
    return settings.enabled.makeupCheckin !== false;
  }
  function shouldRunMakeup(settings, state, now = Date.now()) {
    if (!makeupCheckinEnabled(settings)) return false;
    return state?.makeupSweepDay !== dayKey(now);
  }
  function dailyCount(task, state, now = Date.now()) {
    const daily = state?.[task + "Daily"];
    return daily?.day === dayKey(now) ? Math.max(0, Number(daily.count) || 0) : 0;
  }
  function needsReview(task, state) {
    const pending = state?.[task + "Pending"];
    return Boolean(state?.[task + "NeedsReview"] || (pending && pending.phase !== "claim")
      || (state?.feedRun?.task === task && state.feedRun.phase === "submitted"));
  }
  function reviewKey(task, state) {
    return String(state[task + "Pending"]?.claimId || state[task + "Pending"]?.marker || (state.feedRun?.task === task && state.feedRun.token)
      || state[task + "LastRunAt"] || state[task + "NextAt"] || "legacy");
  }
  // 手动启动只授权这一轮，避免把暂停中的整站改为开启。
  function executionSettings(settings, scheduler) {
    if (!scheduler?.manual || !scheduler.activeTask) return settings;
    return { ...settings, enabled: { ...settings.enabled, [scheduler.activeTask]: true, makeupCheckin: true } };
  }
  function shouldRun(task, settings, state, now = Date.now()) {
    if (!settings?.enabled?.[task] || needsReview(task, state)) return false;
    if (task === "checkin") {
      const inRetry = (state?.checkinRetryAt || 0) > now;
      const todayDone = state?.checkinDay === dayKey(now);
      const todayDue = !todayDone && !inRetry;
      const makeupDue = shouldRunMakeup(settings, state, now) && (!inRetry || todayDone);
      return todayDue || makeupDue;
    }
    if (dailyCount(task, state, now) >= dailyLimit(task)) return false;
    if (feedTask(task)) return now >= (state[task + "NextAt"] || 0);
    const pending = state?.[task + "Pending"];
    const claimExpired = pending?.phase === "claim" && now - pending.createdAt > 15 * 60000;
    return now >= (state?.[task + "NextAt"] || 0) && (!pending || claimExpired);
  }
  function nextDueTask(settings, state, { now = Date.now(), prefer = "" } = {}) {
    const ids = TASKS.map((task) => task.id);
    if (prefer && ids.includes(prefer) && shouldRun(prefer, settings, state, now)) return prefer;
    return ids.find((task) => shouldRun(task, settings, state, now)) || "";
  }
  function pickFeedTarget(task, candidates, state, account, random = Math.random) {
    const other = FEED_TASKS.find(item => item.kind === task.kind && item.action !== task.action);
    const seen = new Set(state.feedSeen?.[account]?.[task.id] || []);
    const previous = state.feedSeen?.[account]?.[other.id]?.at(-1);
    const pool = candidates.filter(row => /^\d+$/.test(row.id) && row.author && row.author !== account
      && !seen.has(row.id) && !row.ad && (task.action !== "like" || !row.liked));
    const different = pool.filter(row => row.id !== previous);
    const choices = different.length && random() < 0.8 ? different : pool;
    return choices[Math.floor(random() * choices.length)];
  }
  function isVisibleElement(element) {
    if (!element || element.disabled) return false;
    const style = element.ownerDocument?.defaultView?.getComputedStyle?.(element);
    if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) return false;
    return element.getClientRects?.().length > 0;
  }
  function elementText(element) {
    return String(element?.textContent || "").replace(/\s+/g, " ").trim();
  }
  function signinDayContainer(doc) {
    const root = doc?.body || doc;
    if (!root?.querySelector) return null;
    return root.querySelector(".day-container") || root.querySelector(".calendar-day.day")?.closest(".day-container") || null;
  }
  function byteModalIsOpen(modal) {
    const wrapper = modal?.querySelector?.(".byte-modal__wrapper");
    if (!wrapper) return isVisibleElement(modal);
    const inline = wrapper.getAttribute("style") || "";
    if (/display:\s*none/i.test(inline)) return false;
    return isVisibleElement(wrapper);
  }
  function listOpenByteModals(doc) {
    const root = doc?.body || doc;
    if (!root?.querySelectorAll) return [];
    return [...root.querySelectorAll(".message-modal.byte-modal, .byte-modal")].filter(byteModalIsOpen);
  }
  function makeupPendingOnPage(doc) {
    return listMakeupDayElements(doc).length > 0;
  }
  function listMakeupDayElements(doc) {
    const container = signinDayContainer(doc);
    if (!container) return [];
    return [...container.querySelectorAll(".calendar-day.day")]
      .filter((day) => isVisibleElement(day) && day.querySelector(".pre-miss"));
  }
  function parseSigninMonth(doc) {
    const root = doc?.body || doc;
    const text = elementText(root?.querySelector?.(".calendar-panel, .check-in-calendar, .sign-page")) || String(root?.innerText || "");
    const match = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月/) || String(root?.innerText || "").match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (!year || month < 1 || month > 12) return null;
    return { year, month };
  }
  function makeupDayKeyFromElement(doc, dayCell) {
    if (!dayCell) return "";
    const figure = dayCell.querySelector?.(".pre-miss .figure.bold, .pre-miss .figure, .figure.bold, .figure");
    const dayNum = Number(String(figure?.textContent || "").replace(/\s+/g, "").trim());
    if (!dayNum || dayNum < 1 || dayNum > 31) return "";
    const monthInfo = parseSigninMonth(doc);
    if (!monthInfo) return "";
    const mm = String(monthInfo.month).padStart(2, "0");
    const dd = String(dayNum).padStart(2, "0");
    return `${monthInfo.year}-${mm}-${dd}`;
  }
  function shanghaiDayUnixSeconds(dayKey) {
    const parts = String(dayKey || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 0;
    const iso = `${parts[0]}-${String(parts[1]).padStart(2, "0")}-${String(parts[2]).padStart(2, "0")}T00:00:00+08:00`;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
  }
  async function requestMakeupSupplement(dayKey) {
    const date = shanghaiDayUnixSeconds(dayKey);
    if (!date || typeof fetch !== "function") return { ok: false, msg: "invalid-date" };
    const response = await fetch("https://api.juejin.cn/growth_api/v1/check_in_supp?aid=2608&spider=0", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ date })
    });
    const payload = await response.json().catch(() => ({}));
    const errNo = Number(payload?.err_no);
    const msg = String(payload?.err_msg || "");
    if (errNo === 0) return { ok: true, payload };
    if (/补签卡|makeup.?card|no.*card|supp.*card/i.test(msg) || /补签卡/.test(msg)) return { ok: false, noCard: true, msg };
    if (/Duplicate|uniq_check_in|already|已签|重复/i.test(msg)) return { ok: false, alreadyDone: true, msg };
    return { ok: false, msg };
  }
  function pickMakeupActivateTargets(dayCell) {
    if (!dayCell) return [];
    const miss = dayCell.matches?.(".pre-miss")
      ? dayCell
      : dayCell.querySelector?.(".pre-miss");
    const resign = miss?.querySelector?.(".re-sign") || dayCell.querySelector?.(".re-sign");
    const day = miss?.closest?.(".calendar-day.day") || dayCell.closest?.(".calendar-day.day") || dayCell;
    return [resign, miss, day].filter((el, index, list) => el && list.indexOf(el) === index);
  }
  function pickMakeupDayElement(doc, skipKeys = new Set()) {
    const days = listMakeupDayElements(doc);
    for (const day of days) {
      const key = makeupDayKeyFromElement(doc, day);
      if (key && skipKeys.has(key)) continue;
      return day;
    }
    if (days.length && !skipKeys.size) return days[0];
    const root = doc?.body || doc;
    if (!root?.querySelectorAll) return null;
    const container = signinDayContainer(doc) || root;
    const labels = [...container.querySelectorAll("span.re-sign, .re-sign.plain-text")].filter((el) => {
      if (!isVisibleElement(el)) return false;
      return /待补签/.test(elementText(el));
    });
    for (const label of labels) {
      const cell = label.closest(".pre-miss") || label.closest(".calendar-day.day");
      if (cell && isVisibleElement(cell)) return cell;
    }
    return null;
  }
  function checkinReward(doc) {
    const root = doc?.body || doc;
    if (!root?.querySelectorAll) return null;
    const dialogs = root.querySelectorAll(".byte-modal, [role='dialog'], .sign-in-modal, .signin-modal, .sign-in-success, .signin-success");
    for (const modal of dialogs) {
      if (!byteModalIsOpen(modal)) continue;
      const title = modal.querySelector("h2.header, h2, h3, .byte-modal__title, .title, .header");
      const text = elementText(modal).replace(/\s/g, "");
      if (elementText(title) !== "签到成功" && !/^[×✕]?签到成功本次签到获得/.test(text)) continue;
      if (!/本次签到获得|已连续签到|去抽奖/.test(text)) continue;
      const closeSelector = ".byte-modal__headerbtn, .byte-modal__close, .close, .close-btn, .close-icon, .icon-close, .byte-icon--close, [aria-label='关闭'], [aria-label='close' i]";
      const controls = modal.querySelectorAll(closeSelector + ", button, [role='button']");
      const close = [...controls].find(el => {
        if (!isVisibleElement(el) || el.closest?.("a[href]")) return false;
        const label = elementText(el);
        return label ? /^(关闭|×|✕|✖|close)$/i.test(label) : el.matches(closeSelector);
      });
      return { modal, close };
    }
    return null;
  }
  function makeupModalVisible(doc) {
    return listOpenByteModals(doc).some((modal) => /使用\s*\d+\s*张补签卡/.test(elementText(modal.querySelector("h2"))));
  }
  function pickMakeupConfirmButton(doc) {
    for (const modal of listOpenByteModals(doc)) {
      const title = elementText(modal.querySelector("h2.header, h2"));
      if (/补签卡不足/.test(title)) return null;
      if (!/使用\s*\d+\s*张补签卡/.test(title)) continue;
      const hit = [...modal.querySelectorAll("button.ui-btn.btn.primary, button.ui-btn.primary, button.btn.primary, button")].find((el) => {
        if (!isVisibleElement(el)) return false;
        return /确定补签|确认补签|立即补签/.test(elementText(el));
      });
      if (hit) return hit;
    }
    return null;
  }
  function pickMakeupSuccessDismiss(doc) {
    for (const modal of listOpenByteModals(doc)) {
      if (!/补签成功/.test(elementText(modal.querySelector("h2.header, h2")))) continue;
      const hit = [...modal.querySelectorAll("button.ui-btn.btn.primary, button.ui-btn.primary, button.btn.primary, button")].find((el) => {
        if (!isVisibleElement(el)) return false;
        const text = elementText(el);
        return text && !/再想|取消|关闭|兑换/.test(text);
      });
      if (hit) return hit;
    }
    return null;
  }
  function makeupStepDelayMs(random = Math.random) {
    const [min, max] = [2800, 5200];
    return min + Math.floor(Math.max(0, Math.min(0.999999, Number(random()) || 0)) * (max - min + 1));
  }
  function activateElement(element) {
    if (!element) return false;
    const doc = element.ownerDocument;
    const view = doc?.defaultView;
    if (!view) return false;
    element.scrollIntoView?.({ block: "center", inline: "center", behavior: "smooth" });
    try { element.focus?.({ preventScroll: true }); } catch { /* optional */ }
    const rect = element.getBoundingClientRect?.();
    const cx = rect ? rect.left + rect.width / 2 : 0;
    const cy = rect ? rect.top + rect.height / 2 : 0;
    const base = {
      bubbles: true,
      cancelable: true,
      view,
      clientX: cx,
      clientY: cy,
      screenX: cx,
      screenY: cy,
      button: 0,
      buttons: 1
    };
    const PointerEventCtor = view.PointerEvent || view.MouseEvent;
    try {
      element.dispatchEvent(new PointerEventCtor("pointerdown", { ...base, pointerId: 1, pointerType: "mouse", isPrimary: true }));
      element.dispatchEvent(new view.MouseEvent("mousedown", base));
      element.dispatchEvent(new PointerEventCtor("pointerup", { ...base, pointerId: 1, pointerType: "mouse", isPrimary: true }));
      element.dispatchEvent(new view.MouseEvent("mouseup", base));
      element.dispatchEvent(new view.MouseEvent("click", base));
    } catch {
      for (const type of ["mousedown", "mouseup", "click"]) {
        element.dispatchEvent(new view.MouseEvent(type, base));
      }
    }
    if (typeof element.click === "function") element.click();
    return true;
  }
  function activateElementInPage(element) {
    if (!element || !element.ownerDocument) return Promise.resolve(false);
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    if (!view) return Promise.resolve(false);
    const token = `jjia-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    element.setAttribute("data-jjia-click-token", token);
    element.scrollIntoView?.({ block: "center", inline: "center", behavior: "smooth" });
    return new Promise((resolve) => {
      const timeout = view.setTimeout(() => {
        view.removeEventListener("message", onMessage);
        element.removeAttribute?.("data-jjia-click-token");
        resolve(activateElement(element));
      }, 2500);
      function onMessage(event) {
        if (event.source !== view || event.data?.type !== "jjia-page-click-result" || event.data.token !== token) return;
        view.clearTimeout(timeout);
        view.removeEventListener("message", onMessage);
        element.removeAttribute?.("data-jjia-click-token");
        resolve(Boolean(event.data.ok));
      }
      view.addEventListener("message", onMessage);
      const script = doc.createElement("script");
      script.textContent = `(function(){
        var el = document.querySelector('[data-jjia-click-token="${token}"]');
        var ok = false;
        try {
          if (el) { el.click(); ok = true; }
        } catch (e) {}
        window.postMessage({ type: "jjia-page-click-result", token: "${token}", ok: ok }, location.origin);
      })();`;
      (doc.head || doc.documentElement).appendChild(script);
      script.remove();
    });
  }
  function pickMakeupDismissButton(doc) {
    const root = doc?.body || doc;
    if (!root?.querySelectorAll) return null;
    return [...root.querySelectorAll("button, [role='button'], [aria-label]")].find((el) => {
      if (!isVisibleElement(el)) return false;
      const text = elementText(el);
      return text === "取消" || text === "关闭" || el.getAttribute("aria-label") === "close";
    }) || null;
  }
  function makeupBlockedText(doc) {
    for (const modal of listOpenByteModals(doc)) {
      const title = elementText(modal.querySelector("h2.header, h2"));
      if (/补签卡不足/.test(title)) return true;
      const desc = elementText(modal.querySelector(".desc, .byte-modal__body"));
      if (/没有补签卡|当前你还没有补签卡/.test(desc)) return true;
    }
    return false;
  }
  // 旧版仅保留最后一次签到日期和最近一天的任务计数。文章没有区分发布与草稿。
  function reportDays(state) {
    if (state.reportDays) return state.reportDays;
    const days = {};
    const seed = (date, metric, count) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number(count) > 0) (days[date] ||= {})[metric] = Number(count);
    };
    seed(state.checkinDay, "checkin", 1);
    seed(state.pinDaily?.day, "pin", state.pinDaily?.count);
    seed(state.articleDaily?.day, "legacy", state.articleDaily?.count);
    return days;
  }

  function recordDay(state, metric, now = Date.now(), target = "", account) {
    const days = reportDays(state);
    const date = dayKey(now);
    const row = { ...days[date] };
    const id = root.PlatformBoard?.accountId(account);
    const prior = row.accounts?.[id];
    if (metric === "makeup" && target) {
      if (prior?.targets?.includes(target) || row.targets?.includes(target)) return days;
      if (id) {
        row.accounts = { ...row.accounts, [id]: { ...prior, targets: [...(prior?.targets || []), target] } };
      } else row.targets = [...(row.targets || []), target];
    }
    if (metric === "checkin" && (prior?.checkin || (row.checkin && !row.accounts))) return days;
    row[metric] = (row[metric] || 0) + 1;
    return { ...days, [date]: id ? root.PlatformBoard.addAccount(row, account, metric) : row };
  }

  function completedState(task, state, pace, now = Date.now(), random = Math.random, account) {
    return {
      ...state,
      reportDays: recordDay(state, task === "pin" ? "pin" : state.articlePending?.mode === "classic" ? "article" : "draft", now, "", account),
      [task + "NextAt"]: now + intervalMs(pace, random),
      [task + "Pending"]: "",
      [task + "Daily"]: { day: dayKey(now), count: dailyCount(task, state, now) + 1 }
    };
  }
  function draftSavedStatus(value) {
    const text = String(value || "").trim();
    return /已保存|保存成功/.test(text) && !/将自动保存|保存中/.test(text);
  }
  function formatPinBody(value) {
    const paragraphs = String(value || "").replace(/\r\n?/g, "\n").split(/\n+/).map((part) => part.trim()).filter(Boolean);
    return paragraphs.join("\n\n");
  }
  const PIN_FILLER_RE = /从标题看|文章标题(?:直白地)?点出主题|内容应涉及|这类(?:问题|[^。！？!?]{0,16}(?:价值|意义|核心|关键))|具体效果如何|哪些环节(?:真正)?省心|仍需(?:看|要)?更多?信息|仍需看原文|目前只能确认|有待观察|值得(?:继续)?观察|后续(?:表现)?值得关注|还需(?:进一步)?(?:验证|观察)|尚需验证|才能真正判断|才能判断|而非停留在|这画[面个]?(?:还)?挺有意思|标题算是把态度摆出来了|整篇是作者对[^。！？!?]{0,24}盘点/u;
  function stripPinFiller(value) {
    return String(value || "").split(/\n+/).map((paragraph) => {
      const sentences = paragraph.match(/[^。！？!?]+[。！？!?]*/g) || [paragraph];
      return sentences.filter((sentence) => !PIN_FILLER_RE.test(sentence)).join("").trim();
    }).filter(Boolean).join("\n\n");
  }
  function cleanGenerated(raw, task) {
    let parsed;
    try { parsed = JSON.parse(String(raw || "").replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { throw new Error("模型没有返回有效 JSON"); }
    const title = String(parsed.title || "").trim().slice(0, 80);
    let body = String(parsed.body || "").trim();
    const sourceUrl = String(parsed.sourceUrl || "").trim();
    if (!/^https:\/\//.test(sourceUrl)) throw new Error("缺少资讯来源链接");
    if (task === "pin") body = stripPinFiller(body);
    if (task === "pin" && (body.length < 8 || body.length > 900)) throw new Error("沸点长度不合适");
    if (task === "pin" && /(?:https?:\/\/|www\.|(?:[a-z0-9-]+\.)+(?:com|cn|org|net|io|ai|dev|app)(?:\/|\b))/i.test(body)) throw new Error("沸点正文不能包含链接");
    if (task === "article" && (!title || body.length < 400)) throw new Error("文章内容不完整");
    return { title, body: task === "pin" ? formatPinBody(body) : `${body}\n\n来源：${sourceUrl}`, sourceUrl };
  }
  const api = {
    FEED_TASKS, FEED_INTERVAL, FEED_LIMIT, FOLLOW_TASK, FOLLOW_INTERVAL, FOLLOW_LIMIT, feedTask, feedInterval, pickFeedTarget,
    PATHS, TASKS, PROFILES, STORAGE_KEY, STATE_KEY, dailyLimit, TASK_NAMES, normalizeSettings, dayKey, intervalMs, taskFromPath,
    hasApiKey, makeupCheckinEnabled, shouldRunMakeup, dailyCount, needsReview, reviewKey, executionSettings, shouldRun, nextDueTask, isVisibleElement, elementText,
    signinDayContainer, parseSigninMonth, makeupDayKeyFromElement, shanghaiDayUnixSeconds, requestMakeupSupplement,
    listMakeupDayElements, makeupPendingOnPage, pickMakeupDayElement, pickMakeupActivateTargets, checkinReward, makeupModalVisible,
    pickMakeupConfirmButton, pickMakeupSuccessDismiss, pickMakeupDismissButton, makeupBlockedText,
    makeupStepDelayMs, activateElement, activateElementInPage,
    reportDays, recordDay, completedState, draftSavedStatus, formatPinBody, stripPinFiller, cleanGenerated
  };
  root.JuejinInteractionCore = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
