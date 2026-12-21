(function () {
  "use strict";

  const taskApi = globalThis.XhsInteractionTasks;
  if (!taskApi) return;

  const PACE_OPTIONS = [["slow", "慢"], ["medium", "中"], ["fast", "快"], ["turbo", "超快"]];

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
    if (!settings?.enabled?.[task.id]) return "未加入排班";
    const nextAt = Number(state?.[task.id]?.nextAt) || 0;
    if (nextAt > Date.now()) return `下次 ${timeLeft(nextAt)}`;
    return "待执行";
  }

  function statusSentence(settings, state) {
    const enabled = taskApi.TASKS.filter((task) => settings?.enabled?.[task.id]);
    if (!enabled.length) return "当前没有加入排班的任务。打开看板勾选后，后台会共用一个执行页签依次运行。";
    return `已加入排班：${enabled.map((task) => `${task.label}（${taskStatus(task, settings, state)}）`).join("、")}。`;
  }

  function mount(panel, options = {}) {
    if (!panel || panel.querySelector("[data-xhsia-studio]")) return null;
    const header = panel.querySelector(".xhsia-header");
    if (!header) return null;
    panel.dataset.xhsiaStudio = "1";

    const tabs = element("nav", "xhsia-bottom-nav");
    tabs.dataset.xhsiaStudio = "1";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "小红书工作区视图");
    for (const [label, view] of [["对话", "chat"], ["看板", "board"], ["我的", "mine"]]) {
      const button = element("button", "xhsia-view-tab", label);
      button.type = "button";
      button.dataset.xhsiaView = view;
      button.setAttribute("role", "tab");
      tabs.append(button);
    }

    const chatView = element("div", "xhsia-chat-view");
    chatView.dataset.xhsiaChatView = "";
    const hint = element("p", "xhsia-chat-hint", "小红书任务由后台排班，共用一个执行页签，一次只跑一个任务。可以先问状态，或打开看板调整排班。");
    const thread = element("div", "xhsia-chat-thread");
    const chips = element("div", "xhsia-chat-chips");
    const composer = element("div", "xhsia-chat-composer");
    const input = element("textarea", "xhsia-chat-input");
    input.rows = 2;
    input.placeholder = options.inputPlaceholder || "例如：现在有哪些任务在跑";
    const send = element("button", "xhsia-chat-send", "发送");
    send.type = "button";
    composer.append(input, send);
    chatView.append(hint, thread, chips, composer);

    const tasksView = element("div", "xhsia-tasks-view xhsia-board-view");
    const tasksHint = element("p", "xhsia-chat-hint", "看板：排班与数据。勾选任务加入队列；后台只复用一个执行页签，完成后按到期顺序切换下一个任务。");
    const boardSummary = element("div", "xhsia-board-summary");
    const cards = element("div", "xhsia-task-cards");
    tasksView.append(tasksHint, boardSummary, cards);

    const mineView = element("div", "xhsia-mine-view");
    const mineTitle = element("div", "xhsia-mine-title");
    mineTitle.append(element("small", "", "MINE"), element("strong", "", "我的"));
    const invite = element("div", "xhsia-invite-row");
    const inviteInput = element("input");
    inviteInput.type = "text";
    inviteInput.placeholder = "社区邀请码 / 回执密钥";
    inviteInput.autocomplete = "off";
    inviteInput.spellcheck = false;
    inviteInput.dataset.xhsiaStudioSecret = "1";
    const inviteSave = element("button", "", "保存邀请码");
    inviteSave.type = "button";
    const inviteState = element("span", "", "");
    invite.append(inviteInput, inviteSave, inviteState);
    mineView.append(mineTitle, element("p", "xhsia-chat-hint", "社区邀请码与模型状态沿用大互动智能体统一设置。"), invite);

    panel.append(chatView, tasksView, mineView, tabs);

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
    }

    function renderBoardSummary() {
      const facts = data.facts || {};
      const enabledCount = taskApi.TASKS.filter((task) => data.settings.enabled?.[task.id]).length;
      const total = Number(facts.total ?? facts.count ?? facts.poster?.total) || 0;
      const errors = Number(facts.errors) || 0;
      const stateLabel = facts.running ? "运行中" : "待命";
      boardSummary.replaceChildren(
        ...[
          ["累计", String(total)],
          ["异常", String(errors)],
          ["已排班", `${enabledCount} 项`],
          ["状态", stateLabel],
        ].map(([label, value]) => {
          const item = element("div", "xhsia-board-stat");
          item.append(element("small", "", label), element("strong", "", value));
          return item;
        }),
      );
    }

    function renderCards() {
      cards.replaceChildren();
      for (const task of taskApi.TASKS) {
        const card = element("article", "xhsia-task-card");
        card.dataset.taskCard = task.id;
        const head = element("div", "xhsia-task-card-head");
        const title = element("div", "xhsia-task-card-title");
        title.append(element("strong", "", task.label), element("small", "", taskStatus(task, data.settings, data.state, data.scheduler)));
        const toggleLabel = element("label", "xhsia-task-switch");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = Boolean(data.settings.enabled?.[task.id]);
        checkbox.setAttribute("aria-label", `${task.label} 加入排班`);
        checkbox.onchange = async () => {
          checkbox.disabled = true;
          const result = await runtimeMessage({ type: "xhsia-task-set", task: task.id, enabled: checkbox.checked });
          appendMessage("assistant", result.ok ? `${task.label}${checkbox.checked ? "已加入排班" : "已移出排班"}。` : (result.error || "任务设置失败"));
          await refresh();
        };
        toggleLabel.append(checkbox, element("span", "", "排班"));
        head.append(title, toggleLabel);
        card.append(head, element("p", "xhsia-task-desc", task.description));
        const controls = element("div", "xhsia-task-card-controls");
        if (task.hasPace) {
          const paceLabel = element("label", "xhsia-task-pace");
          paceLabel.append(element("span", "", "频率"));
          const select = document.createElement("select");
          select.setAttribute("aria-label", `${task.label} 频率`);
          for (const [value, label] of PACE_OPTIONS) {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = label;
            option.selected = (data.settings.pace?.[task.id] || task.defaultPace) === value;
            select.append(option);
          }
          select.onchange = async () => {
            const stored = await chrome.storage.local.get(taskApi.SETTINGS_KEY);
            const next = taskApi.normalizeSettings(stored?.[taskApi.SETTINGS_KEY]);
            next.pace[task.id] = select.value;
            await chrome.storage.local.set({ [taskApi.SETTINGS_KEY]: next });
            if (task.id === "comment") await chrome.storage.local.set({ xhsiaPace: select.value });
            if (task.id === "poster") await chrome.storage.local.set({ xhsiaPosterPace: select.value });
            appendMessage("assistant", `${task.label}频率已改为${PACE_OPTIONS.find(([value]) => value === select.value)?.[1] || select.value}。`);
            await refresh();
          };
          paceLabel.append(select);
          controls.append(paceLabel);
        }
        const run = element("button", "xhsia-task-run", "立即执行");
        run.type = "button";
        run.dataset.taskRun = task.id;
        run.onclick = () => runTask(task.id);
        controls.append(run);
        card.append(controls);
        cards.append(card);
      }
    }

    function renderInvite() {
      globalThis.XhsCommunityReceipt?.readSecret?.().then((secret) => {
        if (document.activeElement !== inviteInput) inviteInput.value = secret || "";
      }).catch(() => {});
      runtimeMessage({ type: "xhsia-model-ready" }).then((result) => {
        inviteState.textContent = result?.ok ? "模型就绪" : "待配置邀请码";
      }).catch(() => { inviteState.textContent = ""; });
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
    }

    async function refresh() {
      const response = await runtimeMessage({ type: "xhsia-task-state" });
      if (response?.ok) {
        data = {
          settings: taskApi.normalizeSettings(response.settings),
          state: taskApi.normalizeState(response.state),
          scheduler: response.scheduler || {},
          facts: data.facts || {}
        };
      }
      const facts = typeof options.getFacts === "function" ? await options.getFacts() : {};
      data.facts = facts || {};
      const active = document.activeElement;
      if (!(active && cards.contains(active))) renderCards();
      renderBoardSummary();
      paintFrame();
      return data;
    }

    async function runTask(taskId) {
      const task = taskApi.taskById(taskId);
      if (!task) return;
      setView("board");
      appendMessage("user", `执行${task.label}`);
      const result = await runtimeMessage({ type: "xhsia-task-run-now", task: taskId });
      appendMessage("assistant", result.ok ? `已把${task.label}交给后台排班，将复用一个执行页签。` : (result.error || "任务启动失败"));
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

    tabs.addEventListener("click", (event) => {
      const view = event.target.closest("[data-xhsia-view]")?.dataset.xhsiaView;
      if (view) setView(view);
    });
    panel.querySelector("[data-xhsia-settings]")?.addEventListener("click", () => {
      setView("mine");
    });
    const submit = async () => {
      const value = input.value;
      input.value = "";
      await handleSubmit(value);
    };
    send.addEventListener("click", submit);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        submit();
      }
    });
    inviteSave.addEventListener("click", async () => {
      const value = inviteInput.value.trim();
      if (!value) {
        appendMessage("assistant", "请先填写社区邀请码。");
        return;
      }
      const saved = await globalThis.XhsCommunityReceipt?.saveSecret(value);
      inviteInput.value = "";
      renderInvite();
      appendMessage("assistant", saved ? "社区邀请码已保存，小红书评论和笔记沿用统一模型。" : "当前环境无法保存邀请码。");
      await refresh();
    });

    setView("chat");
    renderInvite();
    refresh().catch(() => {});
    appendMessage("assistant", "我是小红书侧大互动智能体。主界面可以用对话查看状态；任务在「看板」里按排班一次执行一个。");
    const timer = window.setInterval(() => {
      if (!panel.isConnected) { window.clearInterval(timer); return; }
      refresh().catch(() => {});
    }, 3000);
    return { setView, refresh, runTask };
  }

  globalThis.XhsStudio = { mount };
})();
