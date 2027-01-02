(function () {
  "use strict";

  const core = globalThis.CsdnInteractionCore;
  const receipt = globalThis.CsdnCommunityReceipt;
  if (!core) return;

  const PANEL_ID = "csdnia-panel";
  const TASK_ID = core.TASK_ID;
  const VERSION = (() => {
    try { return chrome.runtime?.getManifest?.().version || "6.4.0"; } catch { return "6.4.0"; }
  })();

  let panel;
  let activity = null;
  let pendingConfirm = null;
  let confirmRevision = 0;
  let preparing = false;
  let running = false;
  let feedRunning = "";
  let feedPreparing = "";
  let activeView = "chat";
  let settings = core.defaultSettings();
  let taskState = core.normalizeState({});
  let scheduler = {};
  let settingsDirty = false;
  let quota = { at: 0, loading: false, counts: null, reminds: null, error: "" };
  const ui = {};

  function element(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function runtimeMessage(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => resolve(response || { ok: false }));
      } catch (error) {
        resolve({ ok: false, error: error?.message || "扩展后台不可用" });
      }
    });
  }

  function readCookie(name) {
    const part = String(document.cookie || "").split(/;\s*/u).find((item) => item.startsWith(`${name}=`));
    if (!part) return "";
    const raw = part.slice(name.length + 1);
    try { return decodeURIComponent(raw); } catch { return raw; }
  }

  function loginName() {
    // 多个不同作用域的 UserName 不一致时不能凭 Cookie 顺序选账号。
    const values = String(document.cookie || "").split(/;\s*/u).filter(value => value.startsWith("UserName="));
    const names = values.map(value => {
      try { return decodeURIComponent(value.slice("UserName=".length)); } catch { return ""; }
    });
    const name = names[0] || "";
    return /^[a-z0-9_-]{1,80}$/i.test(name) && !/^(?:0+|unknown|default|undefined|null)$/i.test(name)
      && names.every(value => value.toLowerCase() === name.toLowerCase()) ? name : "";
  }

  function profileCount(label, root) {
    const item = [...document.querySelectorAll(root)] .map((node) => (node.textContent || "").trim()).find((text) => text.endsWith(" " + label));
    const digits = item ? item.replace(/[^\d]/g, "") : "";
    return digits ? Number(digits) : null;
  }

  function accountProfile() {
    const handle = loginName();
    // 首页列表、他人的博客和文章侧栏展示的是作者资料，不一定是当前登录人。
    if (!handle || location.origin !== "https://blog.csdn.net"
      || location.pathname.replace(/\/$/, "").toLowerCase() !== "/" + handle.toLowerCase()) return null;
    const nameNode = document.querySelector(".user-profile-head-name");
    const displayName = (nameNode?.querySelector("div")?.textContent || nameNode?.textContent || "").split(/\s+/)[0].trim();
    const followers = profileCount("粉丝", ".user-profile-head-info-r-c li");
    const following = profileCount("关注", ".user-profile-head-info-r-c li");
    const avatarUrl = document.querySelector('.user-profile-head img[src*="avatar" i], .user-profile-head-info img, img[alt*="头像"]')?.src || "";
    const bioMatch = (document.body.innerText || "").match(/个人简介[：:]\s*([^\n]+)/);
    const bio = bioMatch ? bioMatch[1].trim().slice(0, 160) : "";
    if (!displayName && followers === null && following === null) return null;
    return { displayName, profileUrl: `https://blog.csdn.net/${encodeURIComponent(handle)}`, avatarUrl, bio, followers, following };
  }

  function formatTime(value) {
    const time = Number(value) || 0;
    if (!time) return "—";
    try {
      return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(time));
    } catch { return new Date(time).toLocaleString(); }
  }

  function timeLeft(value) {
    const seconds = Math.max(0, Math.ceil((Number(value) - Date.now()) / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
  }

  function sessionChanged() {
    return Boolean(settings.username && settings.username.toLowerCase() !== loginName().toLowerCase());
  }

  async function loadState() {
    const stored = await chrome.storage.local.get([core.SETTINGS_KEY, core.STATE_KEY]);
    settings = core.normalizeSettings(stored[core.SETTINGS_KEY], stored[core.STATE_KEY]);
    taskState = core.normalizeState(stored[core.STATE_KEY]);
    if (quota.key !== loginName()) quota = { at: 0 };
  }

  async function pausePreviousSchedule() {
    if (sessionChanged() && (settings.scheduleEnabled
      || core.TASKS.some(({ id }) => taskState[id].needsReview && !taskState[id].reviewAccount))) {
      settings = core.normalizeSettings({ ...settings, scheduleEnabled: false, broadcastNeedsPreparation: true }, taskState);
      if (loginName()) {
        await runtimeMessage({ type: "csdnia-pause-previous", previous: settings.username });
      }
    }
  }

  function appendAgentMessage(role, text) {
    if (!ui.thread) return;
    const node = element("div", role === "user" ? "csdnia-msg csdnia-msg-user" : "csdnia-msg csdnia-msg-bot", String(text || "").trim());
    ui.thread.append(node);
    ui.thread.scrollTop = ui.thread.scrollHeight;
  }

  function setStatus(message) {
    if (!ui.statusLine) return;
    ui.statusLine.textContent = message || "";
    ui.statusLine.hidden = !message;
  }

  function audienceLabel() {
    return core.audienceById(settings.audience).label;
  }

  function taskStatus() {
    if (running || scheduler?.activeTask === TASK_ID && scheduler?.running) return "执行中";
    if (!loginName()) return "请先登录 CSDN";
    if (sessionChanged()) return "登录账号已变化，请保存群发设置后重新排班";
    if (taskState.broadcast.needsReview) return "待核对发送记录";
    if (!settings.username) return "请先在「我的」保存群发设置";
    if (settings.broadcastNeedsPreparation) return "待重新准备群发";
    if (!settings.scheduleEnabled) return "自动排班已暂停";
    const nextAt = Number(taskState.broadcast.nextAt) || 0;
    if (nextAt > Date.now()) return `下次 ${timeLeft(nextAt)}`;
    return "待执行";
  }

  function statusSentence() {
    const last = taskState.broadcast.lastRunAt
      ? `上次 ${formatTime(taskState.broadcast.lastRunAt)}${taskState.broadcast.lastResult === "success" ? "成功" : `：${taskState.broadcast.lastError || taskState.broadcast.lastResult || "未完成"}`}`
      : "还没有群发记录";
    const schedule = taskStatus();
    const feed = core.FEED_TASKS.map((task) => {
      const used = core.dailyCount(task.id, taskState);
      const next = Number(taskState[task.id]?.nextAt) || 0;
      const phase = !settings.enabled?.[task.id] ? "自动排班已暂停" : used >= core.dailyLimit(task.id) ? "今日已达上限"
        : taskState[task.id]?.needsReview ? "待核对" : next > Date.now() ? `下次 ${timeLeft(next)}` : "待执行";
      return `${task.label} ${used}/${core.dailyLimit(task.id)} ${phase}`;
    }).join("；");
    return `群发对象：${audienceLabel()}；${schedule}；${last}。${feed ? ` 文章互动：${feed}。` : ""}`;
  }

  function readApiError(payload, response) {
    const status = response?.status || 0;
    const message = String(payload?.msg || payload?.message || `CSDN 接口失败（${status || "网络"}）`);
    const error = new Error(message);
    error.apiCode = payload?.code ?? status;
    if ([401, 403].includes(status) || [401, 403].includes(Number(payload?.code))) error.code = "auth";
    else if (/登录|token|鉴权|未授权/i.test(message)) error.code = "auth";
    else if (/次数|上限|用完|名额|限制/.test(message)) error.code = "quota";
    else error.code = status >= 500 ? "server" : "api-error";
    error.rejected = status === 401 || status === 403 || status === 429 ||
      (status >= 200 && status < 300 && payload?.code != null && ["auth", "quota"].includes(error.code));
    return error;
  }

  async function csdnApi(path, { method = "GET", body } = {}) {
    const token = readCookie("UserToken");
    const headers = {};
    if (token) headers.Authorization = `token ${token}`;
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(`${core.API_BASE}${path}`, {
      signal: AbortSignal.timeout(20000),
      method,
      credentials: "include",
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw readApiError(payload, response);
    if (Number(payload?.code) !== 200) throw readApiError(payload, response);
    return payload.data;
  }

  function checkAccount(username) {
    const account = loginName();
    if (!account) throw Object.assign(new Error("未识别登录账号，请打开 CSDN 粉丝服务确认登录后刷新"), { code: "auth" });
    if (account.toLowerCase() !== username.toLowerCase()) {
      throw Object.assign(new Error(`当前登录账号「${account}」与群发账号「${username}」不一致，请到「我的」核对并保存后再排班`), { code: "account" });
    }
  }

  async function prepareBroadcast(plan) {
    checkAccount(plan.username);
    let articles = [];
    if (plan.content.includes(core.ARTICLE_SLOT) || /blog\.csdn\.net/i.test(plan.content)) {
      const result = await runtimeMessage({ type: "csdnia-articles", username: plan.username });
      checkAccount(plan.username);
      if (!result.ok) throw new Error(result.error || "无法读取当前账号文章列表");
      articles = result.articles;
    }
    return core.fanBroadcastPayload(plan, articles);
  }

  async function readAudience(username) {
    checkAccount(username);
    const query = `username=${encodeURIComponent(username)}`;
    const get = async (path, label) => {
      try {
        return await csdnApi(`${path}?${query}`);
      } catch (error) {
        const hint = error.code === "auth" || !readCookie("UserToken") ? "，请到 CSDN 粉丝服务确认登录和权限" : "";
        throw Object.assign(new Error(`${label}失败${error.apiCode ? "（" + error.apiCode + "）" : ""}：${error.message}${hint}`), { code: error.code });
      }
    };
    const [reminds, counts] = await Promise.all([
      get("/mp/notify-business/v1/task/reminds", "读取群发额度"),
      get("/mp/notify-business/v1/task/fans/counts", "读取粉丝数")
    ]);
    checkAccount(username);
    return { counts, reminds };
  }

  async function refreshQuota(force = false) {
    const login = loginName();
    const key = login;
    if (!key) { quota = { at: 0 }; return; }
    if (quota.key === key && quota.loading && !force) return quota.loading;
    if (quota.key === key && !force && Date.now() - quota.at < 60000) return;
    const request = { key, loading: readAudience(login), error: "" };
    quota = request;
    try {
      const data = await request.loading;
      if (quota !== request || loginName() !== key) return;
      quota = { key, ...data, at: Date.now(), loading: false, error: "" };
    } catch (error) {
      if (quota !== request || loginName() !== key) return;
      quota = { key, at: Date.now(), loading: false, counts: null, reminds: null, error: error.message };
    }
  }

  function boardStatus() {
    if (running || (scheduler?.activeTask && scheduler?.running)) return "执行中";
    if (core.TASKS.some((task) => settings.enabled?.[task.id] && taskState[task.id]?.needsReview)) return "待核对";
    if (!loginName()) return "未登录";
    if (sessionChanged()) return "已暂停";
    return settings.scheduleEnabled ? "智能排班" : "已暂停";
  }

  function combinedHistory() {
    const combined = { days: {}, recent: [] };
    for (const task of core.TASKS) {
      const history = taskState[task.id]?.history;
      if (!history?.days) continue;
      for (const [date, row] of Object.entries(history.days)) {
        const target = (combined.days[date] ||= {});
        for (const [key, value] of Object.entries(row || {})) {
          if (key === "accounts" && value && typeof value === "object") {
            const accounts = (target.accounts ||= {});
            for (const [account, metrics] of Object.entries(value)) {
              const present = (accounts[account] ||= {});
              for (const [metric, count] of Object.entries(metrics || {})) {
                if (typeof count === "number") present[metric] = (present[metric] || 0) + count;
              }
            }
          } else if (typeof value === "number") target[key] = (target[key] || 0) + value;
        }
      }
      if (Array.isArray(history.recent)) combined.recent.push(...history.recent);
    }
    return combined;
  }

  function renderBoardSummary() {
    if (!ui.boardSummary) return;
    ui.board.update(combinedHistory().days, loginName());
    const total = ui.board.total?.success;
    const selectedFans = core.fansForAudience(quota.counts, settings.audience);
    const remaining = core.remainingForAudience(quota.reminds, settings.audience);
    const remainingText = remaining === null ? "—" : String(remaining);
    const fansText = selectedFans === null ? "—" : String(selectedFans);
    ui.boardSummary.replaceChildren(
      ...[
        ["本账号累计提交", total == null ? "—" : String(total)],
        ["剩余次数", quota.loading ? "…" : remainingText],
        [audienceLabel(), fansText],
        ["状态", boardStatus()]
      ].map(([label, value]) => {
        const item = element("div", "csdnia-board-stat");
        item.append(element("small", "", label), element("strong", "", value));
        return item;
      })
    );
    if (ui.quotaNote) {
      if (quota.error) ui.quotaNote.textContent = quota.error;
      else if (quota.counts) {
        const all = core.fansForAudience(quota.counts, "all");
        const active = core.fansForAudience(quota.counts, "active");
        const paid = core.fansForAudience(quota.counts, "paid");
        const totalRemain = core.totalRemaining(quota.reminds);
        ui.quotaNote.textContent = `粉丝：全部 ${all ?? "—"} · 活跃 ${active ?? "—"} · 已购专栏 ${paid ?? "—"}${totalRemain === null ? "" : `；本周剩余 ${totalRemain} 次`}`;
      } else if (quota.loading) ui.quotaNote.textContent = "正在读取粉丝与群发次数…";
      else ui.quotaNote.textContent = "打开看板时会读取粉丝数与本周剩余群发次数。";
    }
  }

  function confirmTaskReview(task, prepare = false) {
    const login = loginName();
    if (!login || !settings.username || sessionChanged()) {
      showView("mine");
      setStatus("请先核对当前账号并保存群发设置。");
      return;
    }
    const { audience, content } = settings;
    const reviewKey = core.reviewKey(taskState[task.id]);
    showView("chat");
    const confirmation = globalThis.XrcPanelShell?.chatConfirm?.(ui.thread, {
      title: prepare ? "重新准备群发" : "核对上次结果",
      text: prepare
        ? `账号「${login}」将向${audienceLabel()}发送以下文案。请先核对发送记录，避免重复群发。确认后，自动排班开启时可再次发送。\n\n${content}`
        : `请先在 CSDN 核对「${task.label}」上次的提交记录。确认后保留冷却时间和额度。${task.id === TASK_ID ? "再次群发前还需重新准备。" : "自动排班开启时可再次执行。"}`,
      confirmLabel: prepare ? "确认重新准备" : "已核对结果",
      cancelLabel: "先不",
      onConfirm: async () => {
        if (loginName() !== login) return { message: "登录账号已变化，请重新核对。" };
        const result = await runtimeMessage({
          type: "csdnia-review-task", task: task.id, login, reviewKey, prepare,
          ...(prepare ? { audience, content } : {})
        });
        await refreshPanel();
        return { message: result.ok ? (prepare ? "已重新准备群发。" : "已核对上次结果。") : result.error || "核对失败" };
      }
    });
    if (!confirmation) setStatus("当前无法显示确认卡，请刷新页面后再试。");
  }

  function renderTaskCard() {
    if (!ui.taskCards) return;
    PlatformBoard.taskCards(ui.taskCards, core.TASKS, settings.enabled, task => {
      if (task.id === TASK_ID) {
        return {
          status: taskStatus(),
          scheduler,
          running,
          nextAt: taskState.broadcast.nextAt,
          review: taskState.broadcast.needsReview,
          completed: settings.broadcastNeedsPreparation && taskState.broadcast.lastResult === "success",
          failed: !sessionChanged() && taskState.broadcast.lastResult === "failed",
          disabled: running,
          runDisabled: taskState.broadcast.needsReview || settings.broadcastNeedsPreparation || taskState.broadcast.nextAt > Date.now(),
          reviewLabel: taskState.broadcast.needsReview ? "核对结果" : "重新准备群发",
          reviewDisabled: running || Boolean(scheduler?.running || pendingConfirm),
          onReview: taskState.broadcast.needsReview || settings.broadcastNeedsPreparation
            ? () => confirmTaskReview(task, !taskState.broadcast.needsReview) : undefined,
          meta: `群发对象：${audienceLabel()}`,
          note: sessionChanged() ? taskStatus() : running && ui.statusLine?.textContent || (taskState.broadcast.lastRunAt
            ? `上次 ${formatTime(taskState.broadcast.lastRunAt)} · ${taskState.broadcast.lastResult === "success" ? "成功" : (taskState.broadcast.lastError || "未完成")}`
            : "还没有群发记录"),
          runLabel: running ? "群发中…" : "群发粉丝私信",
          onRun: () => runBroadcast({ manual: true }),
        };
      }
      const itemState = taskState[task.id] || {};
      const used = core.dailyCount(task.id, taskState);
      const limit = core.dailyLimit(task.id);
      const nextAt = Number(itemState.nextAt) || 0;
      const active = Boolean((typeof feedRunning !== "undefined" && feedRunning === task.id)
        || (scheduler?.running && scheduler?.activeTask === task.id));
      const atLimit = used >= limit;
      const status = active ? "执行中"
        : !settings.enabled?.[task.id] ? "自动排班已暂停"
        : atLimit ? `今日已达上限 ${used}/${limit}`
        : itemState.needsReview ? "待核对上次结果"
        : nextAt > Date.now() ? `今日 ${used}/${limit} · 下次 ${timeLeft(nextAt)}`
        : `今日 ${used}/${limit} · 待执行`;
      const label = task.label;
      return {
        status,
        scheduler,
        running: active,
        nextAt,
        review: Boolean(itemState.needsReview),
        failed: itemState.lastResult === "failed",
        completed: atLimit,
        disabled: active,
        runDisabled: Boolean(itemState.needsReview) || atLimit || nextAt > Date.now(),
        pace: settings.pace?.[task.id] || "medium",
        meta: `今日 ${used}/${limit}`,
        note: itemState.lastRunAt
          ? `上次 ${formatTime(itemState.lastRunAt)} · ${itemState.lastResult === "success" ? "成功" : (itemState.lastError || itemState.lastResult || "未完成")}`
          : task.id === core.ARTICLE_LIKE_TASK
            ? "从 CSDN 首页文章列表选择一篇，调用点赞接口并核对结果；每天最多 50 次。"
            : task.id === core.FOLLOW_TASK
              ? "从 CSDN 首页文章选择一位未关注的博主，关注后核对已关注列表；每约 30 分钟最多 1 人，每天最多 5 人。"
              : "从 CSDN 首页文章列表选择一篇，结合标题和摘要生成一句自然评论；每天最多 50 次。",
        runLabel: active ? "执行中…" : label,
        async onRun() {
          setStatus(`准备执行：${label}`);
          const result = await runtimeMessage({ type: "csdnia-task-run-now", task: task.id });
          if (!result?.ok) {
            setStatus(result?.error || "任务启动失败");
            appendAgentMessage("assistant", result?.error || "任务启动失败");
          }
          await refreshPanel();
        },
        onReview: itemState.needsReview ? () => confirmTaskReview(task) : undefined,
        reviewLabel: "核对结果",
        reviewDisabled: active || Boolean(scheduler?.running),
        async onPace(value, labelText) {
          await loadState();
          settings.pace = { ...(settings.pace || {}), [task.id]: core.normalizePace(value) };
          await chrome.storage.local.set({ [core.SETTINGS_KEY]: settings });
          setStatus(`${label}频率已改为${labelText}`);
          await refreshPanel();
        }
      };
    }, {
      scheduleEnabled: settings.scheduleEnabled,
      async onSchedule(enabled) {
        const result = await runtimeMessage({ type: "csdnia-schedule-set", enabled, login: loginName() });
        if (!result.ok) showView("mine");
        setStatus(result.ok ? `CSDN 自动排班已${enabled ? "开启" : "暂停"}` : result.error || "排班设置失败");
        await refreshPanel();
      }
    });
  }

  function renderSettingsFields() {
    if (!ui.accountHint) return;
    const focused = document.activeElement;
    const login = loginName();
    ui.accountHint.textContent = login
      ? "当前登录：" + login + (sessionChanged() ? " · 请核对群发对象，保存后重新排班。" : "")
      : "请先登录 CSDN。";
    if (!settingsDirty && focused !== ui.audienceSelect) ui.audienceSelect.value = settings.audience;
  }

  function showView(view) {
    activeView = view === "board" ? "board" : view === "mine" ? "mine" : "chat";
    if (!panel) return;
    panel.dataset.view = activeView;
    ui.chatView.hidden = activeView !== "chat";
    ui.boardView.hidden = activeView !== "board";
    ui.mineView.hidden = activeView !== "mine";
    ui.tabs.querySelectorAll("[data-csdnia-view]").forEach((button) => {
      const on = button.dataset.csdniaView === activeView;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-selected", String(on));
    });
    if (activeView === "board") {
      renderBoardSummary();
      renderTaskCard();
      refreshQuota().then(() => { if (activeView === "board") renderBoardSummary(); }).catch(() => {});
    }
    if (activeView === "mine") {
      settingsDirty = false;
      renderSettingsFields();
      if (typeof ui !== "undefined") ui.profileCard?.refresh?.().catch?.(() => {});
      ui.modelCard?.refresh().catch(() => {});
    }
  }

  // 整框状态边：与 X 共用 statusLight.js 的级别与颜色。
  function paintFrame() {
    const light = globalThis.XrcStatusLight;
    if (!light || !panel) return;
    const snapshot = running && !scheduler?.running
      ? { ...scheduler, activeTask: TASK_ID, running: true, activeAt: Date.now() }
      : scheduler || {};
    const { model, frame } = light.siteFrame(snapshot, {
      scheduleEnabled: core.TASKS.some((task) => settings.enabled?.[task.id]) || running || Boolean(feedRunning),
      labels: Object.fromEntries(core.TASKS.map((task) => [task.id, task.label]))
    });
    light.paintFrame(panel, frame, model.reason);
  }

  function noteCsdnActivity() {
    if (!activity?.note) return;
    const pending = taskState.broadcast;
    const active = Boolean(scheduler?.running && scheduler?.activeTask === TASK_ID);
    const feedActive = scheduler?.running && scheduler?.activeTask && scheduler.activeTask !== TASK_ID
      && core.feedTask(scheduler.activeTask) ? scheduler.activeTask : "";
    const feedReview = core.FEED_TASKS.find((task) => settings.enabled?.[task.id] && taskState[task.id]?.needsReview);
    let entry;
    if (active) {
      entry = { key: "run:broadcast", state: "running", task: "broadcast", text: "正在执行「群发粉丝私信」" };
    } else if (feedActive) {
      entry = { key: `run:${feedActive}`, state: "running", task: feedActive, text: `正在执行「${core.taskLabel(feedActive)}」` };
    } else if (feedReview) {
      entry = { key: `review:${feedReview.id}`, state: "waiting", task: feedReview.id, text: `「${feedReview.label}」上次结果待核对，请先确认` };
    } else if (pending.needsReview) {
      entry = { key: "review:broadcast", state: "waiting", task: "broadcast", text: "上次群发结果还没确认，请先核对 CSDN 发送记录" };
    } else if (!settings.scheduleEnabled) {
      entry = { key: "idle:off", state: "paused", text: "CSDN 自动排班已暂停" };
    } else if (!settings.username || settings.broadcastNeedsPreparation) {
      entry = { key: "prepare:broadcast", state: "waiting", task: "broadcast", text: taskStatus() };
    } else if (pending.lastError) {
      entry = { key: `error:${pending.lastError}`, state: "failed", task: "broadcast", text: `上次群发没有完成：${pending.lastError}` };
    } else if (scheduler?.waiting) {
      entry = { key: `waiting:${scheduler.waiting}`, state: "waiting", text: scheduler.waiting };
    } else if (pending.nextAt > Date.now()) {
      entry = { key: "scheduled", state: "waiting", text: "粉丝群发等待下次检查" };
    } else {
      entry = { key: "idle:on", state: "waiting", text: "等待执行粉丝群发" };
    }
    void activity.note(entry);
  }

  async function refreshPanel() {
    if (!panel) return;
    if (document.body && panel.parentNode !== document.body) document.body.append(panel);
    try { await loadState(); await pausePreviousSchedule(); } catch {
      XrcPanelShell.liveMessage(ui.thread, "我暂时读不到插件状态，请刷新页面。");
      ui.board?.error("本机日报读取失败，请刷新页面。");
      return;
    }
    const stateLabel = boardStatus();
    ui.stateLabel.textContent = stateLabel;
    const pending = taskState.broadcast;
    const feedEnabled = core.FEED_TASKS.filter((task) => settings.enabled?.[task.id]);
    const feedSummary = feedEnabled.map((task) => `${task.label} ${core.dailyCount(task.id, taskState)}/${core.dailyLimit(task.id)}`).join("、");
    const summary = sessionChanged() ? taskStatus() : pending.needsReview ? "上次群发结果还没确认，请先核对 CSDN 发送记录。"
      : !settings.scheduleEnabled || !settings.username || settings.broadcastNeedsPreparation ? taskStatus()
      : pending.lastError ? `上次群发没有完成。原因是${pending.lastError}`
      : pending.nextAt > Date.now() ? `粉丝群发等待中，我会在 ${formatTime(pending.nextAt)} 再检查。`
      : "我在等待粉丝群发任务执行。";
    const withFeed = feedSummary && !sessionChanged() ? `${summary} 文章互动：${feedSummary}。` : summary;
    XrcPanelShell.liveMessage(ui.thread, running ? "我正在核对账号和额度，处理粉丝群发。" :
      XrcPanelShell.taskSentence(scheduler, Object.fromEntries(core.TASKS.map((task) => [task.id, task.label])), settings.enabled.broadcast || feedEnabled.length > 0, withFeed));
    noteCsdnActivity();
    panel.dataset.running = running || Boolean(feedRunning) || core.TASKS.some((task) => settings.enabled?.[task.id]) ? "true" : "false";
    if (ui.boardHint) ui.boardHint.textContent = `看板：排班与数据。当前群发对象：${audienceLabel()}。`;
    renderBoardSummary();
    renderTaskCard();
    renderSettingsFields();
    if (typeof ui !== "undefined" && activeView === "mine") ui.profileCard?.refresh?.().catch?.(() => {});
    paintFrame();
    const waiting = scheduler?.waiting || "";
    ui.footerNote.textContent = waiting || (core.TASKS.some((task) => settings.enabled?.[task.id]) ? "排班开启后，只在已打开的 CSDN 页面执行。" : "群发规则与默认文案见《大互动理论》。");
  }

  function render() {
    if (panel) return;
    panel = element("section");
    panel.id = PANEL_ID;
    panel.dataset.collapsed = "false";
    panel.dataset.expanded = "false";
    panel.dataset.view = activeView;

    const header = element("div", "csdnia-header");
    const brand = element("div", "csdnia-brand");
    brand.append(element("div", "csdnia-mark", "C"));
    const identity = element("div", "csdnia-identity");
    identity.append(element("strong", "csdnia-title", "大互动智能体"), element("small", "csdnia-version", `v${VERSION} · CSDN`));
    brand.append(identity);
    const actions = element("div", "csdnia-header-actions");
    const stateBadge = element("span", "csdnia-state");
    ui.stateLabel = element("span", "", "待命");
    stateBadge.append(element("i", "csdnia-state-dot"), ui.stateLabel);
    const shell = globalThis.XrcPanelShell;
    activity = shell.createActivity ? shell.createActivity(panel, "csdn", { mount: false, buttonClass: "csdnia-icon-button" }) : null;
    const headerButton = (name, label, glyph) => {
      if (shell) return shell.iconButton("csdnia-icon-button", name, label);
      const button = element("button", "csdnia-icon-button", glyph);
      button.type = "button";
      button.title = label;
      button.setAttribute("aria-label", label);
      return button;
    };
    const gear = headerButton("settings", "我的", "⚙");
    gear.onclick = () => showView(activeView === "mine" ? "chat" : "mine");
    ui.expand = shell.sizeButton(panel, "csdnia-icon-button");
    const close = headerButton("close", "关闭（点工具栏图标重新打开）", "×");
    close.onclick = () => {
      if (shell) shell.dismiss(panel); else panel.hidden = true;
    };
    actions.append(stateBadge);
    if (activity) actions.append(activity.button);
    actions.append(gear, ui.expand, close);
    header.append(brand, actions);
    panel.append(header);

    ui.chatView = element("div", "csdnia-view csdnia-chat-view");
    const { thread, chips } = XrcPanelShell.chat(ui.chatView, "例如：现在状态怎么样", handleSubmit);
    ui.thread = thread;
    ui.chips = chips;

    ui.boardView = element("div", "csdnia-view csdnia-board-view");
    ui.boardHint = element("p", "csdnia-hint", "看板：排班与数据。");
    ui.board = PlatformBoard.create({ platform: "csdn", metrics: [["success", "成功提交"], ["failed", "失败或未确认"], ["limited", "额度受限"], ["skipped", "已跳过"]] });
    ui.boardSummary = element("div", "csdnia-board-summary");
    ui.quotaNote = element("p", "csdnia-quota-note", "");
    ui.taskCards = element("div");
    ui.boardView.append(ui.board.element, ui.boardHint, element("strong", "ia-task-group", "实时数据 · 本机累计含旧版"), ui.boardSummary, ui.quotaNote, ui.taskCards);

    ui.mineView = element("div", "csdnia-view csdnia-mine-view");
    const mineTitle = element("div", "csdnia-mine-title");
    mineTitle.append(element("small", "", "MINE"), element("strong", "", "我的"));
    const docs = element("a", "csdnia-doc-link", "群发规则与默认文案 ↗");
    docs.href = "https://x.2aran.com/theory#csdn-broadcast";
    docs.target = "_blank";
    docs.rel = "noopener noreferrer";
    ui.mineView.append(mineTitle, docs);
    ui.accountHint = element("p", "csdnia-hint");
    ui.profileCard = globalThis.XrcPanelShell?.profileCard?.("csdn", {
      getAccount: () => loginName(),
      getDisplayName: () => accountProfile()?.displayName || "",
      getAccountLabel: () => {
        const login = loginName();
        if (!login) return "";
        const profile = accountProfile();
        return profile?.displayName ? `${profile.displayName} · ${login}` : login;
      }
    });
    if (ui.profileCard) ui.mineView.append(ui.profileCard.element);
    const audienceField = element("label", "csdnia-field");
    audienceField.append(element("strong", "", "群发对象"));
    ui.audienceSelect = document.createElement("select");
    for (const audience of core.AUDIENCES) {
      const option = document.createElement("option");
      option.value = audience.id;
      option.textContent = audience.label;
      ui.audienceSelect.append(option);
    }
    ui.audienceSelect.onchange = () => {
      settingsDirty = true;
      renderSettingsFields();
      renderBoardSummary();
    };
    audienceField.append(ui.audienceSelect);
    const save = element("button", "csdnia-save", "保存设置");
    save.type = "button";
    save.onclick = saveSettingsFromForm;
    const link = element("a", "csdnia-official-link", "打开 CSDN 粉丝服务");
    link.href = "https://mp.csdn.net/mp_others/tools/fanService/fanadd";
    link.target = "_blank";
    link.rel = "noreferrer noopener";
    ui.mineView.append(ui.accountHint, audienceField, save, link);
    ui.modelCard = globalThis.XrcPanelShell?.modelCard?.("csdn");
    if (ui.modelCard) ui.mineView.append(ui.modelCard.element);

    ui.footer = element("div", "csdnia-footer");
    ui.statusLine = element("p", "csdnia-status");
    ui.statusLine.hidden = true;
    ui.footerNote = element("small");
    ui.footer.append(ui.statusLine, ui.footerNote);

    ui.tabs = XrcPanelShell.navigation("csdnia", "CSDN ", showView);
    for (const [label, action] of [["今日状态", "status"], ["看板", "board"], ["群发粉丝私信", "run"], ["我的", "mine"]]) {
      const chip = element("button", "csdnia-chip", label);
      chip.type = "button";
      chip.onclick = () => {
        if (action === "status") appendAgentMessage("assistant", statusSentence());
        else if (action === "board") showView("board");
        else if (action === "run") runBroadcast({ manual: true });
        else if (action === "mine") showView("mine");
      };
      ui.chips.append(chip);
    }

    panel.append(ui.chatView, ui.boardView, ui.mineView, ui.footer, ui.tabs);
    if (activity) panel.append(activity.element);
    document.body.append(panel);
    shell.bindFrame(panel, "csdn");
    showView("chat");
  }

  async function saveSettingsFromForm() {
    const username = loginName();
    const content = core.normalizeContent(settings.content);
    if (!username) {
      setStatus("请先登录 CSDN。");
      return;
    }
    if (!content) {
      setStatus("群发文案不可用，请刷新扩展后重试。");
      return;
    }
    const changed = Boolean(settings.username) && settings.username.toLowerCase() !== username.toLowerCase();
    const next = core.normalizeSettings({
      ...settings,
      scheduleEnabled: !changed && settings.scheduleEnabled,
      broadcastNeedsPreparation: changed || !settings.username || settings.broadcastNeedsPreparation
        || ui.audienceSelect.value !== settings.audience,
      username,
      audience: ui.audienceSelect.value,
      content
    }, taskState);
    await chrome.storage.local.set({ [core.SETTINGS_KEY]: next });
    settings = next;
    settingsDirty = false;
    quota = { at: 0, loading: false, counts: null, reminds: null, error: "" };
    const feedback = changed ? "群发设置已保存，请重新排班。" : "CSDN 群发设置已保存。";
    setStatus(feedback);
    appendAgentMessage("assistant", feedback);
    await refreshPanel();
    if (activeView === "board") refreshQuota(true).then(() => renderBoardSummary()).catch(() => {});
  }

  async function handleSubmit(text) {
    const value = String(text || "").trim();
    if (!value) return;
    appendAgentMessage("user", value);
    if (/看板|排班|任务/.test(value)) {
      showView("board");
      appendAgentMessage("assistant", statusSentence());
      return;
    }
    if (/我的|设置|文案|配置/.test(value)) {
      showView("mine");
      appendAgentMessage("assistant", "已打开「我的」，可以核对当前账号和群发对象。");
      return;
    }
    if (/点赞文章|文章点赞/.test(value)) {
      appendAgentMessage("assistant", "准备执行「点赞文章」。");
      const result = await runtimeMessage({ type: "csdnia-task-run-now", task: core.ARTICLE_LIKE_TASK });
      if (!result?.ok) appendAgentMessage("assistant", result?.error || "任务启动失败");
      return;
    }
    if (/评论文章|文章评论/.test(value)) {
      appendAgentMessage("assistant", "准备执行「评论文章」。");
      const result = await runtimeMessage({ type: "csdnia-task-run-now", task: core.ARTICLE_COMMENT_TASK });
      if (!result?.ok) appendAgentMessage("assistant", result?.error || "任务启动失败");
      return;
    }
    if (/关注博主|关注/.test(value)) {
      appendAgentMessage("assistant", "准备执行「关注博主」。");
      const result = await runtimeMessage({ type: "csdnia-task-run-now", task: core.FOLLOW_TASK });
      if (!result?.ok) appendAgentMessage("assistant", result?.error || "任务启动失败");
      return;
    }
    if (/群发|私信|推送|发文章|新文章/.test(value)) {
      appendAgentMessage("assistant", `准备向${audienceLabel()}发送私信。`);
      await runBroadcast({ manual: true });
      return;
    }
    if (/状态|进度|怎么样/.test(value)) {
      appendAgentMessage("assistant", statusSentence());
      return;
    }
    appendAgentMessage("assistant", "可以问「状态」、打开「看板」，或直接说「群发粉丝私信」。群发对象在「我的」调整，规则与默认文案见《大互动理论》。");
  }

  async function runBroadcast({ manual = false } = {}) {
    if (running || preparing || pendingConfirm) return { ok: false, error: "正在执行群发，请稍候" };
    preparing = true;
    try {
      await loadState();
      if (taskState.broadcast.needsReview) {
        setStatus("请在看板核对 CSDN 群发记录。");
        return { ok: false, error: "待核对" };
      }
      if (settings.broadcastNeedsPreparation || taskState.broadcast.nextAt > Date.now()) {
        showView("board");
        setStatus(taskStatus());
        return { ok: false, error: taskStatus() };
      }
      if (!manual && (!settings.username || core.nextDueTask({ settings, state: taskState, prefer: TASK_ID }) !== TASK_ID)) {
        return { ok: false, error: "未到执行时间或平台排班已暂停" };
      }
      const username = settings.username || (manual ? loginName() : "");
      const plan = { ...settings, username, reviewKey: core.reviewKey(taskState.broadcast) };
      if (manual) {
        let payload;
        try { payload = await prepareBroadcast(plan); }
        catch (error) {
          setStatus(error.message);
          showView("mine");
          return { ok: false, error: error.message };
        }
        return requestManualConfirm(plan, payload);
      }
      running = true;
      return await executeBroadcast(plan, false);
    } finally {
      preparing = false;
      if (running) {
        running = false;
        await refreshPanel();
      }
    }
  }

  function requestManualConfirm(plan, payload) {
    const revision = ++confirmRevision;
    pendingConfirm = { revision, plan, payload };
    const card = globalThis.XrcPanelShell?.chatConfirm?.(ui.thread, {
      title: "需要你确认",
      text: `将使用 CSDN 账号「${plan.username || "未识别"}」向${audienceLabel()}发送私信，确认现在群发？\n\n${payload.content}`,
      confirmLabel: "确认群发",
      cancelLabel: "先不",
      onConfirm: async () => {
        if (pendingConfirm?.revision !== revision) return { message: "确认请求已失效。" };
        pendingConfirm = null;
        if (running) {
          await refreshPanel();
          return { message: "正在执行群发，请稍候。" };
        }
        running = true;
        try {
          const result = await executeBroadcast(plan, true, payload);
          return { message: result?.ok ? "已提交群发。" : `未提交：${result?.error || "请核对 CSDN 群发记录"}` };
        } finally {
          running = false;
          await refreshPanel();
        }
      },
      onCancel: async () => {
        if (pendingConfirm?.revision === revision) pendingConfirm = null;
        setStatus("已取消群发");
        await refreshPanel();
      }
    });
    if (!card) {
      pendingConfirm = null;
      return { ok: false, error: "当前无法显示确认卡" };
    }
    showView("chat");
    void activity?.note?.({
      key: `confirm:broadcast:${revision}`, state: "waiting", task: "broadcast",
      text: `等待你确认手动群发 · @${plan.username || "未识别"} 向${audienceLabel()}`
    });
    void refreshPanel();
    return { ok: true, pending: true };
  }

  async function executeBroadcast(plan, manual, prepared = null) {
    const { username, content, audience } = plan;
    let payload = prepared;
    if (manual && !payload) {
      try { payload = await prepareBroadcast(plan); }
      catch (error) {
        setStatus(error.message);
        showView("mine");
        return { ok: false, error: error.message };
      }
    }
    const claim = await runtimeMessage({ type: "csdnia-task-activity", task: TASK_ID, running: true, manual,
      account: loginName(), reviewKey: plan.reviewKey });
    if (!claim.ok) {
      setStatus(claim.error || "无法确认排班状态，未提交");
      return claim;
    }
    let fans = 0;
    let remainAfter = null;
    const eventId = globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
    let submitting = false;
    let completed = false;
    try {
      if (!username || !content) throw new Error("请登录 CSDN，群发文案不可用");
      payload ??= await prepareBroadcast(plan);
      setStatus("正在核对 CSDN 账号、群发额度和粉丝数…");
      const { counts, reminds } = await readAudience(username);
      const remain = core.remainingForAudience(reminds, audience);
      if (remain === null) throw new Error("未读到可用群发次数，请在 CSDN 粉丝服务核对");
      if (remain < 1) throw Object.assign(new Error("本周群发次数已用完"), { code: "quota" });
      fans = core.fansForAudience(counts, audience);
      if (!fans) throw new Error(fans === 0 ? "当前对象没有粉丝" : "未读到当前对象的粉丝数");
      await loadState();
      if (settings.broadcastNeedsPreparation || (!manual && !settings.scheduleEnabled) || (settings.username || (manual ? loginName() : "")) !== username || settings.content !== content || settings.audience !== audience) {
        throw new Error("排班或群发设置已变更，请重新确认");
      }
      checkAccount(username);
      const reserved = await runtimeMessage({ type: "csdnia-reserve", manual, username, content, audience });
      if (!reserved.ok) throw new Error(reserved.error || "未能保存提交状态");
      checkAccount(username);
      submitting = true;
      await csdnApi("/mp/notify-business/v1/task/create", { method: "POST", body: payload });
      remainAfter = Math.max(0, remain - 1);
      receipt?.report?.({ id: eventId, task: core.TASK_NAME, result: "success", targetId: audience, accountHandle: username });
      const saved = await runtimeMessage({
        type: "csdnia-task-cycle-complete", eventId, username, occurredAt: Date.now(),
        task: TASK_ID,
        result: "success",
        nextAt: 0,
        audience,
        fans,
        remain: remainAfter
      });
      completed = saved.ok;
      if (!completed) {
        setStatus("已提交，群发已暂停。本机记录保存失败，请在 CSDN 核对，勿重复发送。");
        return { ok: true, recorded: false };
      }
      quota = { ...quota, at: 0, reminds: { ...(quota.reminds || {}), [core.audienceById(audience).remainKey]: remainAfter } };
      setStatus("CSDN 粉丝群发已提交，请留意私信送达情况");
      appendAgentMessage("assistant", `已向${audienceLabel()}提交群发私信（约 ${fans || "—"} 人）。再次群发前请在看板重新准备。`);
      return { ok: true };
    } catch (error) {
      const code = error?.code || "api-error";
      const result = code === "quota" ? "limited" : "failed";
      const reason = error?.message || "请求失败";
      const needsReview = submitting && !error.rejected;
      const retryMinutes = code === "quota" ? 360 : 15;
      const message = needsReview
        ? `提交未确认：${reason}。请先核对 CSDN 群发记录，避免重复发送`
        : `未提交：${reason}`;
      receipt?.report?.({ id: eventId, task: core.TASK_NAME, result, targetId: audience, accountHandle: username, errorCode: code });
      const saved = await runtimeMessage({
        type: "csdnia-task-cycle-complete", eventId, username, occurredAt: Date.now(),
        task: TASK_ID,
        result,
        error: message,
        errorCode: code,
        needsReview,
        nextAt: needsReview ? 0 : Date.now() + retryMinutes * 60000,
        audience,
        fans,
        remain: remainAfter
      });
      completed = saved.ok;
      const retry = !needsReview && saved.enabled ? `，${code === "quota" ? "6 小时" : "15 分钟"}后重试` : "";
      const feedback = completed ? message + retry : `${message}。排班状态保存失败，请手动检查`;
      setStatus(feedback);
      appendAgentMessage("assistant", feedback);
      return { ok: false, error: message };
    } finally {
      if (!completed) await runtimeMessage({ type: "csdnia-task-activity", task: TASK_ID, running: false });
      if (activeView === "board") refreshQuota(true).then(() => renderBoardSummary()).catch(() => {});
    }
  }

  function formBody(fields) {
    return Object.entries(fields)
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value ?? ""))}`)
      .join("&");
  }

  function csdnResponseError(response, payload) {
    const status = Number(response?.status) || 0;
    const code = Number(payload?.code ?? payload?.status ?? 0);
    const message = String(payload?.msg || payload?.message || payload?.error || `CSDN 接口失败（${status || "网络"}）`);
    const error = new Error(message);
    error.status = status;
    error.apiCode = code || status;
    if (/已点赞|已经点赞|已点过|已经点过|已评论|已经评论|重复提交|重复评论/.test(message) || code === 409) error.code = "already";
    else if ([401, 403].includes(status) || [401, 403].includes(code) || /登录|token|鉴权|未授权/i.test(message)) error.code = "auth";
    else if (status === 429 || code === 429 || /频繁|次数|上限|限制|稍后/.test(message)) error.code = "quota";
    else error.code = status >= 500 ? "server" : "api-error";
    error.rejected = status >= 400 && status < 500 || code >= 400 && code < 500 ||
      (status >= 200 && status < 300 && code && ![0, 200].includes(code));
    return error;
  }

  async function postCsdnAction(path, fields) {
    let response;
    try {
      response = await fetch("https://blog.csdn.net" + path, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: formBody(fields),
        signal: AbortSignal.timeout(20000)
      });
    } catch (error) {
      throw Object.assign(new Error(error?.message || "网络请求失败"), { code: "network", rejected: false });
    }
    const text = await response.text().catch(() => "");
    let payload = {};
    let parsed = false;
    try {
      payload = text ? JSON.parse(text) : {};
      parsed = Boolean(payload) && typeof payload === "object";
    } catch { payload = {}; parsed = false; }
    const status = Number(response.status) || 0;
    const code = Number(payload?.code ?? payload?.status ?? 0);
    const resultValue = Number(payload?.result ?? 0);
    const message = String(payload?.msg || payload?.message || payload?.error || "");
    const explicitFailure = payload?.success === false || code && ![0, 200].includes(code) && resultValue !== 1;
    const success = response.ok && parsed && !explicitFailure && (
      code === 200 || code === 0 || resultValue === 1 || payload?.success === true || /^success$/i.test(message)
    );
    if (!success) throw csdnResponseError(response, payload);
    return payload;
  }

  function waitFor(check, timeout = 8000, interval = 200) {
    return new Promise((resolve) => {
      const end = Date.now() + timeout;
      const tick = () => {
        try { if (check()) return resolve(true); } catch { /* page may still be loading */ }
        if (Date.now() >= end) return resolve(false);
        setTimeout(tick, interval);
      };
      tick();
    });
  }

  // On article page use real DOM clicks (same-origin hidden frame), not direct API POST.
  async function performArticlePageAction(spec, target, comment, username) {
    if (!/^https:\/\/blog\.csdn\.net\/[^/]+\/article\/details\/\d+/.test(target.url)) {
      throw Object.assign(new Error("文章地址无效"), { code: "page-error", rejected: true });
    }
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "display:none";
    try {
      const loaded = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("文章页面加载超时")), 15000);
        frame.addEventListener("load", () => { clearTimeout(timer); resolve(); }, { once: true });
      });
      frame.src = target.url;
      document.body.append(frame);
      await loaded;
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      checkAccount(username);
      if (!doc || !win) throw Object.assign(new Error("无法读取文章页面"), { code: "page-error", rejected: true });

      if (spec.action === "comment") {
        const input = doc.querySelector("#comment_content");
        const submit = doc.querySelector("input.btn-comment, .btn-comment");
        if (!input || !submit) throw Object.assign(new Error("文章页评论框不可用，请先登录 CSDN"), { code: "page-error", rejected: true });
        const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, "value")?.set;
        if (setter) setter.call(input, comment); else input.value = comment;
        input.dispatchEvent(new win.Event("input", { bubbles: true }));
        input.dispatchEvent(new win.Event("change", { bubbles: true }));
        submit.click();
        const confirmed = await waitFor(() => {
          const value = String(input.value || "").trim();
          const body = String(doc.body?.innerText || "");
          return value === "" || body.includes(comment) || /评论成功|发表成功/.test(body);
        }, 10000);
        if (!confirmed) throw Object.assign(new Error("点击评论后页面未确认提交"), { code: "unconfirmed", attempted: true });
        return;
      }

      const like = doc.querySelector("#sidebar-like");
      if (!like) throw Object.assign(new Error("文章页点赞按钮不可用，请先登录 CSDN"), { code: "page-error", rejected: true });
      const activeImg = like.querySelector("img.active");
      const active = Boolean(activeImg && win.getComputedStyle(activeImg).display !== "none");
      if (active || /取消点赞/.test(like.getAttribute("title") || "")) {
        throw Object.assign(new Error("已经点赞过了"), { code: "already", rejected: true });
      }
      const countNode = like.querySelector("#sidebar-likeCount");
      const before = String(countNode?.textContent || "").trim();
      like.click();
      const confirmed = await waitFor(() => {
        const img = like.querySelector("img.active");
        const activeNow = Boolean(img && win.getComputedStyle(img).display !== "none");
        return activeNow || String(countNode?.textContent || "").trim() !== before || /取消点赞/.test(like.getAttribute("title") || "");
      }, 8000);
      if (!confirmed) throw Object.assign(new Error("点击点赞后页面未确认结果"), { code: "unconfirmed", attempted: true });
    } finally {
      frame.remove();
    }
  }

  function articleCandidates() {
    const account = loginName();
    const rows = [];
    const cards = [...document.querySelectorAll(".article-item-box"), ...document.querySelectorAll("article.blog-list-box")];
    const seen = new Set();
    for (const node of cards) {
      if (!node || node.closest?.(".advertisement, .ad-entry, [data-ad-id]")) continue;
      const link = node.querySelector("a.article-title, .article-item-cont a[href*='/article/details/'], h4 a[href*='/article/details/']")
        || node.querySelector("a[href*='/article/details/']");
      const href = link?.href || "";
      const match = href.match(/^https?:\/\/blog\.csdn\.net\/([a-z0-9_-]{1,80})\/article\/details\/(\d+)\/?(?:[?#]|$)/i);
      if (!match || seen.has(match[2])) continue;
      const author = match[1];
      if (account && author.toLowerCase() === account.toLowerCase()) continue;
      const title = String(link?.textContent || node.querySelector(".article-title")?.textContent || "").replace(/\s+/g, " ").trim();
      if (!title) continue;
      seen.add(match[2]);
      const summary = String(node.querySelector(".article-desc")?.textContent || "").replace(/\s+/g, " ").trim();
      rows.push({
        id: match[2],
        author,
        title,
        summary,
        url: `https://blog.csdn.net/${author}/article/details/${match[2]}`
      });
    }
    return rows;
  }

  async function waitForArticleRows(timeout = 8000) {
    const end = Date.now() + timeout;
    do {
      const rows = articleCandidates();
      if (rows.length) return rows;
      await new Promise((resolve) => setTimeout(resolve, 250));
    } while (Date.now() < end);
    return [];
  }

  async function finishArticleCycle(details) {
    const saved = await runtimeMessage({
      type: "csdnia-task-cycle-complete",
      occurredAt: Date.now(),
      ...details
    });
    receipt?.report?.({
      id: details.eventId, task: core.taskName(details.task),
      result: details.result,
      targetId: details.targetId || "",
      accountHandle: details.username || "",
      errorCode: details.errorCode || ""
    });
    return saved;
  }

  async function readFollowing(username) {
    const url = "https://mp-action.csdn.net/interact/wrapper/pc/fans/v1/api/getFollowOffsetList?pageSize=9999&username=" + encodeURIComponent(username);
    const response = await fetch(url, {
      credentials: "include", cache: "no-store", signal: AbortSignal.timeout(12000)
    });
    const payload = await response.json().catch(() => ({}));
    const code = Number(payload?.code ?? 0);
    const list = payload?.data?.list;
    if (!response.ok || code && ![0, 200].includes(code) || !Array.isArray(list)) {
      const message = String(payload?.msg || payload?.message || "读取已关注博主失败");
      throw Object.assign(new Error(message), {
        code: /登录|鉴权|token|未授权/i.test(message) ? "auth" : "api-error",
        rejected: response.status >= 400 && response.status < 500
      });
    }
    return new Set(list.map((item) => String(item?.username || item?.user_name || item?.userName || "").trim().toLowerCase()).filter(Boolean));
  }

  async function postCsdnFollow(username, followUser) {
    let response;
    try {
      response = await fetch("https://mp-action.csdn.net/interact/wrapper/pc/fans/v1/api/follow", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json;charset=UTF-8" },
        body: JSON.stringify({ username, follow: followUser, source: "ME", fromType: "pc", detailSourceName: "个人主页" }),
        signal: AbortSignal.timeout(20000)
      });
    } catch (error) {
      throw Object.assign(new Error(error?.message || "网络请求失败"), { code: "network", rejected: false });
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw csdnResponseError(response, payload);
    const code = Number(payload?.code ?? payload?.status ?? 0);
    const message = String(payload?.msg || payload?.message || payload?.error || "");
    const resultValue = Number(payload?.result ?? 0);
    const explicitFailure = payload?.success === false || (code && ![0, 200].includes(code) && resultValue !== 1);
    if (explicitFailure) throw csdnResponseError(response, payload);
    return payload;
  }

  async function runArticleTask(task, { manual = false } = {}) {
    const spec = core.feedTask(task);
    if (!spec) return { ok: false, error: "未知 CSDN 任务" };
    if (running || preparing || feedRunning || feedPreparing || pendingConfirm) {
      return { ok: false, error: "正在执行任务，请稍候" };
    }
    if (!loginName()) {
      setStatus("请先登录 CSDN。");
      return { ok: false, error: "请先登录 CSDN" };
    }
    if (location.origin !== "https://blog.csdn.net" || (location.pathname || "").replace(/\/$/, "") !== "") {
      location.assign(core.FEED_URL);
      return { ok: true, navigating: true };
    }
    feedPreparing = task;
    let claimed = false;
    let reserved = false;
    let completed = false;
    let target = null;
    let username = loginName();
    const eventId = globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
    try {
      await loadState();
      username = loginName();
      if (!username) throw Object.assign(new Error("请先登录 CSDN"), { code: "auth" });
      const claim = await runtimeMessage({ type: "csdnia-task-activity", task, running: true, account: username });
      if (!claim.ok) return claim;
      claimed = true;
      feedRunning = task;
      setStatus("正在读取 CSDN 首页文章列表…");
      const rows = await waitForArticleRows(8000);
      if (!rows.length) throw new Error("没有读到可互动的文章");
      const seen = new Set((taskState?.feedSeen?.[username]?.[task] || []).map((value) => String(value).toLowerCase()));
      if (spec.action === "follow") {
        setStatus("正在读取 CSDN 首页作者…");
        const authors = [...new Map(rows
          .filter((row) => row.author && row.author.toLowerCase() !== username.toLowerCase())
          .map((row) => [row.author.toLowerCase(), row.author])).values()];
        if (!authors.length) throw new Error("没有可关注的博主");
        const following = await readFollowing(username);
        const pool = authors.filter((author) => !seen.has(author.toLowerCase()) && !following.has(author.toLowerCase()));
        if (!pool.length) throw new Error("没有新的博主可关注");
        const author = pool[Math.floor(Math.random() * pool.length)];
        target = { id: author, author, title: author };
        setStatus(`正在关注博主 ${author}…`);
        checkAccount(username);
        const reservation = await runtimeMessage({ type: "csdnia-feed-reserve", task, account: username, targetId: author });
        if (!reservation.ok) throw new Error(reservation.error || "未能保存提交状态");
        reserved = true;
        checkAccount(username);
        await postCsdnFollow(username, author);
        const updated = await readFollowing(username);
        if (!updated.has(author.toLowerCase())) throw new Error("关注未生效，请核对博主主页");
        const saved = await finishArticleCycle({ task, username, targetId: author, result: "success", eventId });
        if (!saved.ok) {
          setStatus("已提交，但本机记录保存失败，请先核对 CSDN 后再继续。");
          return { ok: true, recorded: false };
        }
        completed = true;
        setStatus("CSDN 已关注博主");
        appendAgentMessage("assistant", `已关注 CSDN 博主 ${author}。`);
        return { ok: true };
      }
      const pool = rows.filter((row) => !seen.has(String(row.id).toLowerCase()) && row.author.toLowerCase() !== username.toLowerCase());
      if (!pool.length) throw new Error("没有新的文章可互动");
      target = pool[Math.floor(Math.random() * pool.length)];
      let path;
      let fields;
      let comment = "";
      if (spec.action === "comment") {
        setStatus(`正在为《${target.title.slice(0, 20)}》生成评论…`);
        const draft = await runtimeMessage({ type: "csdnia-generate-comment", title: target.title, text: target.summary || target.title, account: username, displayName: accountProfile()?.displayName || "" });
        if (!draft?.ok) throw Object.assign(new Error(draft?.error || "评论生成失败"), { code: "model" });
        comment = String(draft.comment || "").trim();
        if (!comment) throw new Error("评论生成结果为空");
        path = "/phoenix/web/v1/comment/submit";
        fields = { articleId: target.id, commentId: "", content: comment };
      } else {
        path = "/phoenix/web/v1/article/like";
        fields = { articleId: target.id };
      }
      checkAccount(username);
      const reservation = await runtimeMessage({ type: "csdnia-feed-reserve", task, account: username, targetId: target.id });
      if (!reservation.ok) throw new Error(reservation.error || "未能保存提交状态");
      reserved = true;
      setStatus(spec.action === "comment" ? `正在页面上评论《${target.title.slice(0, 20)}》…` : `正在页面上点赞《${target.title.slice(0, 20)}》…`);
      if (typeof document.createElement === "function" && document.body && typeof document.body.append === "function") {
        await performArticlePageAction(spec, target, comment, username);
      } else {
        await postCsdnAction(path, fields);
      }
      const saved = await finishArticleCycle({ task, username, targetId: target.id, result: "success", eventId });
      if (!saved.ok) {
        setStatus("已提交，但本机记录保存失败，请先核对 CSDN 后再继续。");
        return { ok: true, recorded: false };
      }
      completed = true;
      setStatus(spec.action === "comment" ? "CSDN 评论已提交" : "CSDN 点赞已提交");
      appendAgentMessage("assistant", spec.action === "comment"
        ? `已评论《${target.title.slice(0, 30)}》：${comment}`
        : `已点赞《${target.title.slice(0, 30)}》。`);
      return { ok: true };
    } catch (error) {
      const code = error?.code || "api-error";
      const result = code === "already" ? "skipped" : (code === "quota" || code === "limited" ? "limited" : "failed");
      const needsReview = reserved && !error?.rejected && code !== "already";
      const reason = error?.message || "请求失败";
      const nextAt = core.retryAt(Date.now(), code === "unconfirmed" ? "network" : code);
      let saved = { ok: false };
      try {
        saved = await finishArticleCycle({
          task, username, targetId: target?.id || "", result, error: reason, errorCode: code, needsReview, nextAt, eventId
        });
        completed = Boolean(saved?.ok);
      } catch { /* Keep the page-local failure if the background is unavailable. */ }
      const targetLabel = spec.action === "follow" ? "博主主页" : "文章";
      const feedback = needsReview
        ? `提交未确认：${reason}。请先核对 CSDN ${targetLabel}，避免重复提交。`
        : result === "skipped" ? `已跳过：${reason}` : `未完成：${reason}`;
      setStatus(feedback);
      appendAgentMessage("assistant", feedback);
      return { ok: result === "skipped", error: feedback };
    } finally {
      if (claimed && !completed) {
        try { await runtimeMessage({ type: "csdnia-task-activity", task, running: false }); } catch { /* background unavailable */ }
      }
      feedPreparing = "";
      feedRunning = "";
      try { await refreshPanel(); } catch { /* page may be navigating */ }
    }
  }

  globalThis.XrcPanelShell?.onReopen(async () => {
    if (!panel) render();
    if (!panel) return { ok: false, error: "panel-not-ready" };
    const shown = globalThis.XrcPanelShell.restore(panel);
    panel.hidden = false;
    await refreshPanel();
    return { ok: true, shown };
  });

  async function start() {
    try { render(); } catch { /* 页面尚未就绪时由下一次刷新重试 */ }
    try { await refreshPanel(); } catch {}
    if (!panel && document.body) {
      try { render(); } catch {}
    }
    runtimeMessage({ type: "csdnia-scheduler-kick" }).catch(() => {});
    runtimeMessage({ type: "csdnia-task-resume" }).then((result) => {
      if (!result?.ok || !result.task) return;
      if (result.task === TASK_ID && !running) runBroadcast({ manual: false }).catch(() => {});
      else if (core.feedTask(result.task) && !feedRunning) runArticleTask(result.task, { manual: false }).catch(() => {});
    }).catch(() => {});
    if (receipt?.heartbeat) {
      const reportLogin = () => {
        const login = loginName();
        if (login && !sessionChanged()) receipt.heartbeat(login, accountProfile());
        else if (settings.username) receipt.heartbeat("", null, "login");
      };
      reportLogin();
      setInterval(reportLogin, 120000);
    }
    setInterval(() => { refreshPanel().catch(() => {}); }, 2000);
    setInterval(() => {
      if (activeView === "board") refreshQuota().then(() => renderBoardSummary()).catch(() => {});
    }, 30000);
    chrome.storage.onChanged?.addListener((_changes, area) => {
      if (area !== "local") return;
      refreshPanel().catch(() => {});
    });
  }

  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "csdnia-activity-probe") {
        sendResponse({ task: message.task, running: message.task === TASK_ID ? running : feedRunning === message.task });
        return false;
      }
      if (message?.type === "xrc-pool-probe" && message.platform === "csdn") {
        sendResponse({ platform: "csdn", account: loginName(), confirming: Boolean(pendingConfirm) });
        return false;
      }
      if (message?.type === "csdnia-pool-quota") {
        if (loginName().toLowerCase() !== message.account.toLowerCase()) return false;
        refreshQuota(message.fresh).then(() => {
          const account = loginName();
          const remaining = quota.key === account ? core.remainingForAudience(quota.reminds, message.audience) : null;
          sendResponse({ account, remaining });
        }).catch(() => sendResponse({ remaining: null }));
        return true;
      }
      if (message?.type === "csdnia-page-articles") {
        const username = loginName();
        const matches = username && username.toLowerCase() === message.username.toLowerCase()
          && (location.origin + location.pathname.replace(/\/$/, "")).toLowerCase() === core.blogUrl(username).toLowerCase();
        const nodes = matches ? document.querySelectorAll(".article-list, article.blog-list-box") : [];
        const html = Array.from(nodes).map((node) => node.outerHTML).join("\n");
        sendResponse({ articles: html ? core.articleList(html, username) : [] });
        return undefined;
      }
      if (message?.type !== "csdnia-run-task") return undefined;
      if (message.task === TASK_ID) {
        if (!running) runBroadcast({ manual: false }).catch(() => {});
        sendResponse?.({ ok: true });
        return undefined;
      }
      if (core.feedTask(message.task)) {
        if (!feedRunning) runArticleTask(message.task, { manual: false }).catch(() => {});
        sendResponse?.({ ok: true });
        return undefined;
      }
      return undefined;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
