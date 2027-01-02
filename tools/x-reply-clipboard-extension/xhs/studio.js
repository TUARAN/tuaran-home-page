(function () {
  "use strict";

  const taskApi = globalThis.XhsInteractionTasks;
  if (!taskApi) return;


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

  function timeLeft(value) {
    const seconds = Math.max(0, Math.ceil((Number(value) - Date.now()) / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
  }

  function taskStatus(task, settings, state, scheduler) {
    if (scheduler?.activeTask === task.id && scheduler?.running) return "执行中";
    if (state[task.id]?.needsReview) return "待核对发布结果";
    if (!settings.scheduleEnabled) return "自动排班已暂停";
    const nextAt = Number(state?.[task.id]?.nextAt) || 0;
    if (nextAt > Date.now()) return `下次 ${timeLeft(nextAt)}`;
    return "待执行";
  }

  function cardState(task, data) {
    const { settings, state, scheduler, facts } = data;
    const { nextAt, lastResult, lastRunAt } = state[task.id];
    const local = facts.task === task.id && facts.running;
    const labels = { published: "已发布", ok: "调整完成", empty: "没有需要调整的笔记",
      waiting: "等待下次发布", "ai-error": "生成笔记失败", failed: "调整可见范围失败", stopped: "已停止" };
    const posterFailure = task.id === "poster" && lastResult && !["published", "waiting", "rate-limit"].includes(lastResult);
    const result = labels[lastResult] || (task.id === "poster" && /^[a-z-]+$/.test(lastResult)
      ? XhsInteractionPoster.failureLabel(lastResult) : lastResult);
    const last = lastRunAt && result ? "上次 " + new Date(lastRunAt).toLocaleString("zh-CN", { hour12: false }) + " · " + result : "";
    return {
      scheduler, nextAt,
      running: local,
      review: Boolean(state[task.id].needsReview),
      runDisabled: state[task.id].needsReview || nextAt > Date.now(),
      failed: posterFailure || lastResult === "failed",
      status: taskStatus(task, settings, state, scheduler),
      note: (local && facts.status) || last
    };
  }

  function statusSentence(settings, state) {
    const enabled = taskApi.TASKS.filter((task) => settings?.enabled?.[task.id]);
    if (!enabled.length) return "小红书自动排班已暂停，可在看板恢复。";
    return enabled.map((task) => `${task.label}（${taskStatus(task, settings, state)}）`).join("、") + "。";
  }

  function mount(panel, options = {}) {
    if (!panel || panel.querySelector("[data-xhsia-studio]")) return null;
    const header = panel.querySelector(".xhsia-header");
    if (!header) return null;
    panel.dataset.xhsiaStudio = "1";
    const activity = XrcPanelShell.createActivity ? XrcPanelShell.createActivity(panel, "xhs", { buttonClass: "xhsia-icon" }) : null;
    const closeButton = header.querySelector("[data-xhsia-close]");
    const cacheButton = element("button", "xhsia-cache-plugin", "清理缓存");
    cacheButton.type = "button";
    cacheButton.dataset.xhsiaCachePlugin = "";
    cacheButton.title = "清理小红书站点缓存和登录状态，并停止小红书任务";
    cacheButton.setAttribute("aria-label", "清理缓存");
    const stopButton = element("button", "xhsia-stop-plugin", "停止插件");
    stopButton.type = "button";
    stopButton.dataset.xhsiaStopPlugin = "";
    stopButton.title = "停止小红书任务并暂停自动排班";
    stopButton.setAttribute("aria-label", "停止插件");
    if (activity) closeButton?.before(activity.button);
    closeButton?.before(XrcPanelShell.sizeButton(panel, "xhsia-icon"));
    closeButton?.before(stopButton);
    closeButton?.before(cacheButton);

    const tabs = XrcPanelShell.navigation("xhsia", "小红书", setView);
    tabs.dataset.xhsiaStudio = "1";

    const chatView = element("div", "xhsia-chat-view");
    chatView.dataset.xhsiaChatView = "";
    const { thread, chips } = XrcPanelShell.chat(chatView, options.inputPlaceholder || "例如：现在有哪些任务在跑", handleSubmit);

    const tasksView = element("div", "xhsia-tasks-view xhsia-board-view");
    const tasksHint = element("p", "xhsia-chat-hint", "开启排班后，小红书全部任务进入统一任务池。一次只执行一个任务。");
    const board = PlatformBoard.create({
      platform: "xhs",
      metrics: [["comment", "评论"], ["post", "笔记发布"], ["visibility", "可见性调整"],
        ["failed", "失败回执"], ["limited", "受限回执"], ["skipped", "跳过回执"]]
    });
    const boardSummary = element("div", "xhsia-board-summary");
    const cards = element("div");
    tasksView.append(board.element, tasksHint, element("strong", "ia-task-group", "当前页面 · 本次运行"), boardSummary, cards);

    const mineView = element("div", "xhsia-mine-view");
    const mineTitle = element("div", "xhsia-mine-title");
    mineTitle.append(element("small", "", "MINE"), element("strong", "", "我的"));
    const modelCard = globalThis.XrcPanelShell?.modelCard?.("xhs");
    const profileCard = globalThis.XrcPanelShell?.profileCard?.("xhs", {
      getCopyAccount: options.getCopyAccount,
      getAccount: () => globalThis.XhsInteractionNote?.currentUserId?.(document) || ""
    });
    mineView.append(mineTitle);
    if (profileCard) mineView.append(profileCard.element);
    if (modelCard) mineView.append(modelCard.element);

    panel.append(chatView, tasksView, mineView, tabs);
    XrcPanelShell.bindFrame(panel, "xhs");

    let data = { settings: taskApi.defaultSettings(), state: taskApi.normalizeState({}), scheduler: {}, facts: {} };
    let activeView = "chat";

    function appendMessage(role, text) {
      const node = element("div", role === "user" ? "xhsia-msg xhsia-msg-user" : "xhsia-msg xhsia-msg-bot", String(text || "").trim());
      thread.append(node);
      thread.scrollTop = thread.scrollHeight;
    }

    function setView(view) {
      activeView = view === "board" || view === "tasks" ? "board" : view === "mine" || view === "settings" ? "mine" : "chat";
      panel.dataset.xhsiaView = activeView;
      tabs.querySelectorAll("[data-xhsia-view]").forEach((button) => {
        const on = button.dataset.xhsiaView === activeView;
        button.classList.toggle("is-active", on);
        button.setAttribute("aria-selected", String(on));
      });
      if (activeView === "board" || activeView === "mine") refresh().catch(() => {});
      if (activeView === "mine") modelCard?.refresh().catch(() => {});
    }

    function renderBoardSummary() {
      const facts = data.facts || {};
      const total = Number(facts.total ?? facts.count ?? facts.poster?.total) || 0;
      const errors = Number(facts.errors) || 0;
      const stateLabel = facts.running ? "运行中" : data.settings.scheduleEnabled ? "待命" : "已暂停";
      boardSummary.replaceChildren(
        ...[
          ["累计", String(total)],
          ["异常", String(errors)],
          ["候选任务", `${taskApi.TASKS.length} 项`],
          ["状态", stateLabel],
        ].map(([label, value]) => {
          const item = element("div", "xhsia-board-stat");
          item.append(element("small", "", label), element("strong", "", value));
          return item;
        }),
      );
    }

    function renderCards() {
      PlatformBoard.taskCards(cards, taskApi.TASKS, data.settings.enabled, task => ({
        ...cardState(task, data),
        pace: data.settings.pace?.[task.id] || task.defaultPace,
        async onPace(value, label) {
          const stored = await chrome.storage.local.get(taskApi.SETTINGS_KEY);
          const next = taskApi.normalizeSettings(stored?.[taskApi.SETTINGS_KEY]);
          next.pace[task.id] = value;
          await chrome.storage.local.set({ [taskApi.SETTINGS_KEY]: next });
          if (task.id === "comment") await chrome.storage.local.set({ xhsiaPace: value });
          if (task.id === "poster") await chrome.storage.local.set({ xhsiaPosterPace: value });
          appendMessage("assistant", `${task.label}频率已改为${label}。`);
          await refresh();
        },
        onReview: data.state[task.id].needsReview ? () => {
          const publishId = data.state[task.id].reviewId;
          setView("chat");
          XrcPanelShell.chatConfirm(thread, {
            title: "核对笔记发布结果",
            text: "请先在创作服务平台核对上一次发布记录。解除拦截后，排班可能再次发布笔记。",
            confirmLabel: "已核对，解除拦截", cancelLabel: "先不",
            onConfirm: async () => {
              const account = globalThis.XhsInteractionNote.currentUserId(document);
              const result = await runtimeMessage({ type: "xhsia-poster-review", account, publishId });
              await refresh();
              return { message: result.ok ? "已核对，原有冷却保留。" : result.error || "核对失败" };
            }
          });
        } : null,
        onRun: () => runTask(task.id)
      }), {
        scheduleEnabled: data.settings.scheduleEnabled,
        async onSchedule(enabled) {
          const result = await runtimeMessage({ type: "xhsia-schedule-set", enabled });
          appendMessage("assistant", result.ok ? `小红书自动排班已${enabled ? "开启" : "暂停"}。` : (result.error || "排班设置失败"));
          await refresh();
        }
      });
    }

    // 整框状态边：与 X 共用 statusLight.js 的级别与颜色。
    function paintFrame() {
      const light = globalThis.XrcStatusLight;
      if (!light) return;
      const labels = Object.fromEntries(taskApi.TASKS.map((task) => [task.id, task.label]));
      const enabledCount = taskApi.TASKS.filter((task) => data.settings.enabled?.[task.id]).length;
      const { model, frame } = light.siteFrame(data.scheduler, {
        scheduleEnabled: enabledCount > 0,
        labels
      });
      light.paintFrame(panel, frame, model.reason);
      const local = data.facts.running ? (location.hostname === "creator.xiaohongshu.com" ? "我正在发布笔记。" : "我正在评论推荐页。") : "";
      XrcPanelShell.liveMessage(thread, XrcPanelShell.taskSentence(data.scheduler, labels, enabledCount, local));
    }

    const RESULT_NAMES = { published: "已发布", ok: "调整完成", empty: "没有需要调整的笔记",
      waiting: "等待下次发布", "ai-error": "生成笔记失败", failed: "调整可见范围失败", stopped: "已停止" };
    function noteActivity() {
      if (!activity?.note) return;
      const labels = Object.fromEntries(taskApi.TASKS.map(item => [item.id, item.label]));
      const enabledIds = taskApi.TASKS.filter(item => data.settings.enabled[item.id]).map(item => item.id);
      const active = data.scheduler?.activeTask && data.scheduler?.running ? data.scheduler.activeTask : "";
      let entry;
      if (active) {
        entry = { key: `run:${active}`, state: "running", task: active, text: `正在执行「${labels[active] || active}」` };
      } else if (data.scheduler?.waiting) {
        entry = { key: `waiting:${data.scheduler.waiting}`, state: "waiting", text: data.scheduler.waiting };
      } else {
        const results = taskApi.TASKS.map(item => [item, data.state[item.id]])
          .filter(([, state]) => state.lastResult && state.lastRunAt)
          .sort((left, right) => right[1].lastRunAt - left[1].lastRunAt);
        if (results.length) {
          const [item, state] = results[0];
          const ok = ["published", "ok", "empty"].includes(state.lastResult);
          entry = { key: `result:${item.id}:${state.lastRunAt}:${state.lastResult}`,
            state: ok ? "ok" : (state.lastResult === "waiting" ? "waiting" : "failed"), task: item.id,
            text: `「${item.label}」上次：${RESULT_NAMES[state.lastResult] || state.lastResult}` };
        } else if (!enabledIds.length) {
          entry = { key: "idle:none", state: "paused", text: "小红书自动排班已暂停" };
        } else {
          entry = { key: `idle:${enabledIds.join(",")}`, state: "unknown",
            text: `候选任务有${enabledIds.map(id => labels[id] || id).join("、")}，等待执行` };
        }
      }
      void activity.note(entry);
    }

    let stopBusy = false;
    let cacheBusy = false;
    let cacheConfirming = false;
    function paintStopButton() {
      const enabled = taskApi.TASKS.some((task) => data.settings.enabled?.[task.id]);
      const active = enabled || Boolean(data.scheduler?.running || data.scheduler?.activeTask || data.facts?.running);
      stopButton.disabled = stopBusy || !active;
      stopButton.textContent = stopBusy ? "停止中…" : active ? "停止插件" : "已停止";
      cacheButton.disabled = cacheBusy || cacheConfirming;
      cacheButton.textContent = cacheBusy ? "清理中…" : "清理缓存";
    }

    cacheButton.addEventListener("click", () => {
      if (cacheBusy || cacheConfirming || stopBusy) return;
      cacheConfirming = true;
      paintStopButton();
      XrcPanelShell.chatConfirm(thread, {
        title: "清理小红书缓存？",
        text: "会停止小红书任务，清除小红书的站点缓存、本地存储和登录状态；其他平台不受影响。清理后需要重新打开登录页扫码。",
        confirmLabel: "清理",
        cancelLabel: "取消",
        async onConfirm() {
          cacheConfirming = false;
          cacheBusy = true;
          paintStopButton();
          try {
            const result = await runtimeMessage({ type: "xhsia-clear-cache" });
            if (!result?.ok) return { error: result?.error || "清理缓存失败" };
            appendMessage("assistant", "已清理小红书站点缓存和登录状态，请重新打开登录页扫码。");
            return { message: "已清理小红书缓存。" };
          } finally {
            cacheBusy = false;
            await refresh().catch(() => {});
          }
        },
        onSettled() {
          cacheConfirming = false;
          cacheBusy = false;
          paintStopButton();
        }
      });
    });

    stopButton.addEventListener("click", async () => {
      if (stopBusy) return;
      stopBusy = true;
      paintStopButton();
      try {
        const result = await runtimeMessage({ type: "xhsia-stop-all" });
        appendMessage("assistant", result?.ok ? "已停止小红书插件和自动排班。可在看板恢复排班。" : (result?.error || "停止插件失败"));
      } finally {
        stopBusy = false;
        await refresh().catch(() => {});
      }
    });

    let revision = 0;
    async function refresh() {
      const current = ++revision;
      if (activeView === "mine") profileCard?.refresh().catch(() => {});
      const response = await runtimeMessage({ type: "xhsia-task-state" });
      if (current !== revision) return data;
      if (!response?.ok) {
        XrcPanelShell.liveMessage(thread, "我暂时读不到小红书任务状态，请刷新页面。");
        return data;
      }
      const facts = typeof options.getFacts === "function" ? await options.getFacts() : {};
      if (current !== revision) return data;
      data = {
        settings: taskApi.normalizeSettings(response.settings),
        state: taskApi.normalizeState(response.state),
        scheduler: response.scheduler || {},
        facts: facts || {}
      };
      renderCards();
      renderBoardSummary();
      if (activeView === "board") {
        try {
          const { xhsiaHistory } = await chrome.storage.local.get("xhsiaHistory");
          if (current !== revision) return data;
          board.update(xhsiaHistory?.days || {}, globalThis.XhsInteractionNote?.currentUserId(document));
        } catch {
          if (current !== revision) return data;
          board.error("本机日报读取失败，请刷新页面。");
        }
      }
      paintStopButton();
      paintFrame();
      noteActivity();
      return data;
    }

    async function runTask(taskId) {
      const task = taskApi.taskById(taskId);
      if (!task) return;
      setView("board");
      appendMessage("user", `执行${task.label}`);
      const result = await runtimeMessage({ type: "xhsia-task-run-now", task: taskId });
      appendMessage("assistant", result.ok ? `已启动单次任务「${task.label}」。` : (result.error || "任务启动失败"));
      await refresh();
    }

    async function handleSubmit(text) {
      const value = String(text || "").trim();
      if (!value) return;
      appendMessage("user", value);
      if (/看板|任务卡|任务|排班/.test(value)) {
        setView("board");
        appendMessage("assistant", statusSentence(data.settings, data.state));
        return;
      }
      if (/状态|进度|怎么样/.test(value)) {
        appendMessage("assistant", statusSentence(data.settings, data.state));
        return;
      }
      const direct = [["private", /高质|管理|可见/], ["comment", /评论/], ["poster", /笔记|浇给|发布/]].find(([, pattern]) => pattern.test(value));
      if (direct) {
        await runTask(direct[0]);
        return;
      }
      const facts = typeof options.getFacts === "function" ? await options.getFacts() : {};
      const response = await runtimeMessage({
        type: "xhsia-agent-harness",
        text: value,
        facts: { ...facts, enabled: data.settings.enabled, scheduler: data.scheduler, tasks: data.state }
      });
      const action = response?.action || "";
      if (action === "open_tasks") setView("board");
      else if (action === "run_comment") await runTask("comment");
      else if (action === "run_poster") await runTask("poster");
      else if (action === "run_private") await runTask("private");
      appendMessage("assistant", response?.say || response?.error || "暂时无法规划，请打开看板操作。");
    }

    for (const [label, action] of [["今日状态", "status"], ["看板", "board"], ["评论推荐页", "run_comment"], ["发布笔记", "run_poster"], ["调整笔记可见", "run_private"]]) {
      const chip = element("button", "xhsia-chip", label);
      chip.type = "button";
      chip.onclick = async () => {
        if (action === "status") appendMessage("assistant", statusSentence(data.settings, data.state));
        else if (action === "board") setView("board");
        else if (action === "run_comment") await runTask("comment");
        else if (action === "run_poster") await runTask("poster");
        else if (action === "run_private") await runTask("private");
      };
      chips.append(chip);
    }

    panel.querySelector("[data-xhsia-settings]")?.addEventListener("click", () => {
      setView("mine");
    });
    setView("chat");
    refresh().catch(() => {});

    function onChange(changes, area) {
      if (area === "local" && [taskApi.SETTINGS_KEY, taskApi.STATE_KEY, taskApi.SCHEDULER_KEY].some(key => key in changes)) {
        refresh().catch(() => {});
      }
    }
    chrome.storage.onChanged?.addListener(onChange);
    const timer = window.setInterval(() => {
      if (!panel.isConnected) {
        window.clearInterval(timer);
        chrome.storage.onChanged?.removeListener(onChange);
        return;
      }
      refresh().catch(() => {});
    }, 3000);
    return { setView, refresh, runTask };
  }

  globalThis.XhsStudio = { mount };
})();
