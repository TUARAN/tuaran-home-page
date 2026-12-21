(() => {
  "use strict";
  const core = globalThis.JuejinInteractionCore;
  const receipt = globalThis.JuejinCommunityReceipt;
  const task = core.taskFromPath(location.pathname);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const q = (selector) => document.querySelector(selector);
  let running = false;
  let panel;
  let statusNode;
  let activeTab = task || "checkin";
  let settingsOpen = false;
  let pendingStart = "";
  let modelReady = false;
  let activeView = "chat";
  const PACE_OPTIONS = [["slow", "慢"], ["medium", "中"], ["fast", "快"], ["turbo", "超快"]];
  const TASK_LABELS = { checkin: "签到补签", pin: "发布沸点", article: "写文章" };
  const ui = { tabs: {} };

  async function notifyActivity(running) {
    if (!task) return;
    try {
      await chrome.runtime.sendMessage({ type: "jjia-task-activity", task, running });
    } catch (error) {}
  }
  async function kickScheduler(prefer = "") {
    try {
      await chrome.runtime.sendMessage({ type: "jjia-scheduler-kick", prefer });
    } catch (error) {}
  }

  async function load() {
    const stored = await chrome.storage.local.get([core.STORAGE_KEY, core.STATE_KEY]);
    const saved = stored[core.STORAGE_KEY] || {};
    return {
      settings: {
        ...saved,
        mode: core.mode(saved),
        enabled: { checkin: false, pin: false, article: false, makeupCheckin: true, ...(saved.enabled || {}) },
        pace: { pin: "medium", article: "slow", ...(saved.pace || {}) }
      },
      state: stored[core.STATE_KEY] || {}
    };
  }
  async function saveSettings(settings) { await chrome.storage.local.set({ [core.STORAGE_KEY]: settings }); }
  async function updateBackground(message) {
    const result = await chrome.runtime.sendMessage(message);
    if (!result?.ok) throw new Error(result?.error || "本地任务状态保存失败");
    return result;
  }
  function status(message) {
    if (!statusNode) return;
    statusNode.textContent = message;
    statusNode.hidden = !message;
  }
  function report(name, result, targetId = "", errorCode = "") {
    receipt.report({ task: core.TASK_NAMES[name], result, targetId, errorCode, accountHandle: accountHandle() });
  }
  function accountHandle() {
    return q(".user-info a[href^='/user/']")?.getAttribute("href")?.split("/").pop() || "";
  }
  function setInput(element, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function setTextArea(element, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function clickText(selector, value) {
    const element = [...document.querySelectorAll(selector)].find((item) => item.textContent.trim() === value);
    if (element) element.click();
    return Boolean(element);
  }
  async function generate(name) {
    const result = await chrome.runtime.sendMessage({ type: "jjia-generate", task: name });
    if (!result?.ok) throw new Error(result?.error || "内容生成失败");
    return result.draft;
  }
  async function isSiteActive() {
    return location.hostname === "juejin.cn" || location.hostname.endsWith(".juejin.cn");
  }
  async function setMarkdown(markdown) {
    const nonce = crypto.randomUUID();
    return new Promise((resolve) => {
      const timeout = setTimeout(() => { window.removeEventListener("message", listener); resolve(false); }, 5000);
      function listener(event) {
        if (event.source !== window || event.data?.type !== "jjia-markdown-result" || event.data.nonce !== nonce) return;
        clearTimeout(timeout);
        window.removeEventListener("message", listener);
        resolve(Boolean(event.data.ok));
      }
      window.addEventListener("message", listener);
      window.postMessage({ type: "jjia-set-markdown", nonce, markdown }, location.origin);
    });
  }
  async function checkinToday() {
    const { state } = await load();
    if (state.checkinDay === core.dayKey()) return;
    const button = q("button.signin.btn") || q(".code-calender button.btn");
    if (!button || !/立即签到/.test(button.textContent || "")) {
      if (/已签到|今日已签/.test(document.body.innerText) || q("button.signedin.btn")) {
        await updateBackground({ type: "jjia-checkin-state", result: "done" });
        status("今日已经签到");
      } else status("签到按钮未出现，请确认已登录");
      return;
    }
    await core.activateElementInPage(button);
    await wait(1200);
    button.click();
    await wait(2200);
    if (/已签到|签到成功|今日已签/.test(document.body.innerText) || !q("button.signin.btn")) {
      await updateBackground({ type: "jjia-checkin-state", result: "done" });
      report("checkin", "success", core.dayKey());
      status("今日签到成功");
    } else {
      await updateBackground({ type: "jjia-checkin-state", result: "retry" });
      report("checkin", "failed", core.dayKey(), "unconfirmed");
      status("签到未确认，15 分钟后重试");
    }
  }
  async function clearMakeupSweepIfPending() {
    const { state } = await load();
    if (!core.makeupPendingOnPage(document) || state.makeupSweepDay !== core.dayKey()) return;
    await updateBackground({ type: "jjia-reopen-makeup" });
  }
  async function runCheckinNow({ force = false } = {}) {
    if (running) return;
    if (task !== "checkin") {
      appendAgentMessage("assistant", "正在切换到掘金签到页并执行签到补签…");
      await openTask("checkin");
      return;
    }
    running = true;
    await notifyActivity(true);
    try {
      if (force) await clearMakeupSweepIfPending();
      appendAgentMessage("assistant", "开始执行今日签到补签…");
      await checkin({ forceMakeup: force });
    } catch (error) {
      status(error.message || "签到失败");
      appendAgentMessage("assistant", error.message || "签到失败");
    } finally {
      running = false;
      await notifyActivity(false);
      await refreshPanel();
    }
  }
  function appendAgentMessage(role, text) {
    if (!ui.agentThread) return;
    const node = element("div", role === "user" ? "jjia-msg jjia-msg-user" : "jjia-msg jjia-msg-bot", String(text || "").trim());
    ui.agentThread.append(node);
    ui.agentThread.scrollTop = ui.agentThread.scrollHeight;
  }
  async function buildAgentFacts() {
    const { settings, state } = await load();
    return {
      page: location.pathname,
      onSigninPage: task === "checkin",
      modelReady,
      makeupPending: core.makeupPendingOnPage(document),
      makeupCount: core.listMakeupDayElements(document).length,
      checkinDay: state.checkinDay || "",
      today: core.dayKey(),
      tasks: {
        checkin: Boolean(settings.enabled?.checkin),
        pin: Boolean(settings.enabled?.pin),
        article: Boolean(settings.enabled?.article)
      },
      mode: core.mode(settings)
    };
  }
  async function handleAgentChip(action) {
    if (action === "checkin") {
      appendAgentMessage("user", "签到补签");
      const { settings } = await load();
      settings.enabled.checkin = true;
      await saveSettings(settings);
      if (task === "checkin") {
        await runCheckinNow({ force: true });
      } else {
        appendAgentMessage("assistant", "正在复用已打开的掘金页签切换到签到页…");
        await openTask("checkin");
      }
      return;
    }
    if (action === "status") {
      appendAgentMessage("user", "今日状态");
      const facts = await buildAgentFacts();
      appendAgentMessage("assistant", `签到页：${facts.onSigninPage ? "是" : "否"}；待补签：${facts.makeupCount} 天；今日已签：${facts.checkinDay === facts.today ? "是" : "否"}；模型：${facts.modelReady ? "就绪" : "模型未就绪"}。`);
      return;
    }
    if (action === "pin" || action === "article") {
      appendAgentMessage("user", action === "pin" ? "发布沸点" : "写文章");
      await setTaskEnabled(action, true);
      appendAgentMessage("assistant", `已尝试启动${action === "pin" ? "沸点" : "草稿"}任务，请在对应编辑页查看进度。`);
    }
  }
  async function handleAgentSubmit(text) {
    const value = String(text || "").trim();
    if (!value) return;
    appendAgentMessage("user", value);
    if (/看板|任务卡|任务|排班/.test(value)) {
      showView("board");
      appendAgentMessage("assistant", "已打开看板，可以看数据、勾选或立即执行单个掘金任务。");
      return;
    }
    if (/签到|补签/.test(value)) {
      await handleAgentChip("checkin");
      return;
    }
    if (/状态|进度|怎么样/.test(value)) {
      await handleAgentChip("status");
      return;
    }
    try {
      const result = await chrome.runtime.sendMessage({ type: "jjia-agent-harness", text: value, facts: await buildAgentFacts() });
      if (result?.action === "run_checkin") await handleAgentChip("checkin");
      else if (result?.action === "start_pin") await setTaskEnabled("pin", true);
      else if (result?.action === "start_article") await setTaskEnabled("article", true);
      else if (result?.action === "open_settings") showSettings(true);
      appendAgentMessage("assistant", result?.say || result?.error || "暂时无法规划，请点下方「签到补签」。");
    } catch (error) {
      appendAgentMessage("assistant", error.message || "规划失败，请直接点「签到补签」。");
    }
  }
  async function makeupCheckins({ force = false } = {}) {
    const { settings, state } = await load();
    if (!core.makeupCheckinEnabled(settings)) return;
    if (!force && !core.shouldRunMakeup(settings, state)) return;
    if (force) await clearMakeupSweepIfPending();
    if (!core.makeupPendingOnPage(document)) {
      await updateBackground({ type: "jjia-makeup-sweep", applied: 0, blocked: false, finalize: true });
      return;
    }
    let applied = 0;
    let missedClick = 0;
    const doneKeys = new Set();
    const maxRounds = 31;
    status("正在处理待补签…");
    for (let index = 0; index < maxRounds; index += 1) {
      if (index > 0) {
        status("稍候，准备下一个待补签…");
        await wait(core.makeupStepDelayMs());
      }
      if (core.makeupBlockedText(document)) {
        report("makeupCheckin", applied ? "success" : "limited", String(applied), "no-makeup-card");
        await updateBackground({ type: "jjia-makeup-sweep", applied, blocked: true, finalize: true });
        status(applied ? `已补签 ${applied} 天；补签卡已用完` : "没有可用补签卡");
        return;
      }
      const target = core.pickMakeupDayElement(document, doneKeys);
      if (!target) break;
      const dayKey = core.makeupDayKeyFromElement(document, target) || "待补签日";
      status(`点击日历：${dayKey}…`);
      appendAgentMessage("assistant", `正在点击 ${dayKey}，等待确认弹窗…`);
      let openedModal = false;
      for (const clickTarget of core.pickMakeupActivateTargets(target)) {
        await core.activateElementInPage(clickTarget);
        await wait(900);
        if (core.makeupModalVisible(document) || core.makeupBlockedText(document)) {
          openedModal = true;
          break;
        }
        core.activateElement(clickTarget);
        await wait(700);
        if (core.makeupModalVisible(document) || core.makeupBlockedText(document)) {
          openedModal = true;
          break;
        }
      }
      await wait(openedModal ? 600 : 1200);
      if (core.makeupBlockedText(document)) {
        const dismiss = core.pickMakeupDismissButton(document);
        if (dismiss) core.activateElement(dismiss);
        report("makeupCheckin", applied ? "success" : "limited", String(applied), "no-makeup-card");
        await updateBackground({ type: "jjia-makeup-sweep", applied, blocked: true, finalize: true });
        status(applied ? `已补签 ${applied} 天；补签卡已用完` : "没有可用补签卡");
        return;
      }
      let confirm = core.pickMakeupConfirmButton(document);
      if (!confirm) {
        for (let retry = 0; retry < 4 && !confirm; retry += 1) {
          await wait(500);
          confirm = core.pickMakeupConfirmButton(document);
        }
      }
      if (!confirm) {
        missedClick += 1;
        appendAgentMessage("assistant", `未能打开 ${dayKey} 的补签弹窗，将稍后重试。`);
        if (missedClick >= 3) break;
        continue;
      }
      status("点击「确定补签」…");
      await core.activateElementInPage(confirm);
      await wait(1600);
      core.activateElement(confirm);
      await wait(2800);
      const successDismiss = core.pickMakeupSuccessDismiss(document);
      if (successDismiss) {
        await core.activateElementInPage(successDismiss);
        await wait(1200);
      }
      const cellDone = !target.querySelector?.(".pre-miss");
      if (!cellDone && !successDismiss) {
        missedClick += 1;
        continue;
      }
      applied += 1;
      missedClick = 0;
      if (dayKey) doneKeys.add(dayKey);
      await updateBackground({ type: "jjia-makeup-success", day: dayKey === "待补签日" ? "" : dayKey });
      report("makeupCheckin", "success", dayKey || String(applied));
      appendAgentMessage("assistant", `${dayKey} 补签完成。`);
      await wait(core.makeupStepDelayMs());
      if (!core.makeupPendingOnPage(document)) break;
    }
    const pendingLeft = core.makeupPendingOnPage(document);
    await updateBackground({ type: "jjia-makeup-sweep", applied, blocked: false, finalize: !pendingLeft });
    if (applied && !pendingLeft) status(`补签完成，共处理 ${applied} 天`);
    else if (applied) status(`已补签 ${applied} 天，仍有待补签；稍后会继续`);
    else if (pendingLeft) status("仍有待补签，几秒后自动重试…");
    else status("");
  }
  async function checkin({ forceMakeup = false } = {}) {
    await checkinToday();
    await makeupCheckins({ force: forceMakeup });
  }
  async function autoCheckinIfNeeded() {
    if (task !== "checkin" || running || !document.body) return;
    const { settings, state } = await load();
    if ((state.checkinRetryAt || 0) > Date.now()) return;
    const pending = core.makeupPendingOnPage(document);
    const needToday = state.checkinDay !== core.dayKey();
    if (!pending && !needToday) return;
    if (!settings.enabled.checkin) {
      settings.enabled.checkin = true;
      await saveSettings(settings);
    }
    await runCheckinNow({ force: true });
  }
  async function refreshModelReady() {
    try {
      const result = await chrome.runtime.sendMessage({ type: "jjia-model-ready" });
      modelReady = result?.ok === true;
    } catch {
      modelReady = false;
    }
    return modelReady;
  }
  async function pinPost(claimId) {
    const editor = q(".pin-editor .rich-editor[contenteditable='true']") || q(".rich-editor[contenteditable='true']");
    if (!editor) throw new Error("没有找到沸点编辑器");
    if (editor.textContent.trim()) throw new Error("沸点编辑器已有内容，已暂停避免覆盖");
    const draft = await generate("pin");
    if (!(await load()).settings.enabled.pin) return;
    if (!await isSiteActive()) return;
    editor.focus();
    const paragraphs = draft.body.split(/\n\n+/).map((part) => part.trim()).filter(Boolean);
    const nodes = [];
    paragraphs.forEach((part, index) => {
      if (index) {
        const spacer = document.createElement("div");
        spacer.append(document.createElement("br"));
        nodes.push(spacer);
      }
      const paragraph = document.createElement("div");
      paragraph.textContent = part;
      nodes.push(paragraph);
    });
    editor.replaceChildren(...nodes);
    editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: draft.body }));
    await wait(300);
    const marker = paragraphs[0].slice(0, 30);
    if (!editor.textContent.includes(marker)) throw new Error("沸点没有填入成功");
    await updateBackground({ type: "jjia-mark-pending", task: "pin", claimId, sourceId: draft.sourceId, marker });
    const publish = q(".pin-toolbar .submit button");
    if (!publish || publish.disabled) throw new Error("沸点发布按钮不可用，草稿已保留");
    publish.click();
    status("沸点已提交，等待掘金确认");
    for (let index = 0; index < 20; index += 1) {
      await wait(500);
      const success = [...document.querySelectorAll("[class*='message'], [class*='toast'], [role='alert']")]
        .some((item) => /发布成功/.test(item.textContent || ""));
      if (success && !editor.textContent.trim()) {
        await finishTask("pin", "confirmed-on-page");
        break;
      }
    }
  }
  async function articlePost(claimId) {
    const title = q("input.title-input[placeholder='输入文章标题...']");
    if (!title) throw new Error("没有找到文章标题框");
    if (title.value.trim() || q(".CodeMirror")?.CodeMirror?.getValue?.().trim()) throw new Error("文章编辑器已有内容，已暂停避免覆盖");
    const draft = await generate("article");
    const currentSettings = (await load()).settings;
    if (!currentSettings.enabled.article) return;
    if (!await isSiteActive()) return;
    const mode = core.mode(currentSettings);
    setInput(title, draft.title);
    if (!await setMarkdown(draft.body)) throw new Error("Markdown 编辑器未写入，已暂停");
    await updateBackground({ type: "jjia-mark-pending", task: "article", claimId, sourceId: draft.sourceId, marker: draft.title, mode });
    if (mode === "classic") {
      await publishArticle(draft);
      return;
    }
    status("文章已写入，等待掘金自动保存草稿");
    await wait(3000);
    for (let index = 0; index < 54; index += 1) {
      const saveText = q(".editor-header .status-text")?.textContent?.trim() || "";
      if (title.value.trim() === draft.title && core.draftSavedStatus(saveText)) {
        await finishTask("article", "saved-draft");
        status("文章已保存至草稿箱，未发布");
        location.assign("https://juejin.cn/editor/drafts?v=2");
        return;
      }
      await wait(500);
    }
    status("草稿保存未确认，请在草稿箱核对；已暂停自动重试");
  }
  async function publishArticle(draft) {
    if (core.mode((await load()).settings) !== "classic") { status("模式已切换，文章保留在草稿中待确认"); return; }
    if (!clickText(".editor-header button", "发布")) throw new Error("发布按钮未出现，文章草稿已保留");
    for (let index = 0; index < 20 && !q(".publish-popup .category-list"); index += 1) await wait(250);
    if (!clickText(".category-list .item", "人工智能")) throw new Error("分类选项未出现，文章草稿已保留");
    const summary = q(".summary-box textarea");
    if (summary) setTextArea(summary, draft.body.replace(/[#*`\n]/g, " ").slice(0, 90));
    const tagInput = q(".tag-input input.byte-select__input");
    if (!tagInput) throw new Error("标签输入框未出现，文章草稿已保留");
    setInput(tagInput, "人工智能");
    await wait(500);
    const tag = [...document.querySelectorAll(".byte-select__option, .byte-select__dropdown-item, .byte-select__menu-item, .byte-select__item, [role='option']")]
      .find((item) => item.textContent.trim() === "人工智能" && item.getClientRects().length);
    if (!tag) throw new Error("没有匹配到‘人工智能’标签，文章草稿已保留");
    tag.click();
    const confirm = [...document.querySelectorAll(".publish-popup button")].find((button) => button.textContent.trim() === "确定并发布");
    const latest = (await load()).settings;
    if (core.mode(latest) !== "classic" || !latest.enabled.article) { status("模式或任务已切换，文章保留在草稿中待确认"); return; }
    if (!confirm || confirm.disabled) throw new Error("文章发布条件未满足，草稿已保留");
    confirm.click();
    status("文章已提交，等待掘金确认");
  }
  async function finishTask(name, targetId) {
    const { state } = await load();
    const pending = state[name + "Pending"];
    if (!pending?.sourceId || !pending.claimId) return;
    await updateBackground({ type: "jjia-complete-task", task: name, claimId: pending.claimId });
    report(name, "success", targetId);
    status(name === "pin" ? "沸点发布成功" : pending.mode === "classic" ? "文章发布成功" : "文章草稿保存成功，未发布");
  }
  async function verifyPending() {
    const { state } = await load();
    const path = location.pathname;
    const postedArticle = /^\/post\/\d+/.test(path) && state.articlePending?.mode === "classic";
    const postedPin = /^\/pin(?:s)?\/\d+/.test(path);
    const name = postedArticle ? "article" : postedPin ? "pin" : "";
    if (!name || !state[name + "Pending"]) return;
    const pending = state[name + "Pending"];
    if (!pending || typeof pending !== "object" || !pending.marker) return;
    for (let index = 0; index < 20 && !document.body.innerText.includes(pending.marker); index += 1) await wait(250);
    if (!document.body.innerText.includes(pending.marker)) return;
    await finishTask(name, path.split("/").pop());
  }
  async function runDue() {
    if (running || !task || !document.body) return;
    if (task === "checkin") {
      await autoCheckinIfNeeded();
      return;
    }
    const { settings, state } = await load();
    if (!core.shouldRun(task, settings, state)) return;
    running = true;
    let claimId = "";
    let activitySent = false;
    try {
      if (task !== "checkin" && !await isSiteActive()) return;
      if (task !== "checkin") {
        const claim = await chrome.runtime.sendMessage({ type: "jjia-claim-task", task });
        if (!claim?.ok) return;
        claimId = claim.claimId;
        await notifyActivity(true);
        activitySent = true;
      }
      if (task === "checkin") await checkin();
      else if (task === "pin") await pinPost(claimId);
      else await articlePost(claimId);
    } catch (error) {
      status(error.message || "任务失败");
      if (!String(error.message).includes("草稿已保留")) report(task, "failed", "", "task-error");
      if (claimId) await chrome.runtime.sendMessage({ type: "jjia-release-task", task, claimId });
      if (task !== "checkin") await chrome.runtime.sendMessage({ type: "jjia-defer-task", task });
    } finally {
      if (claimId) await chrome.runtime.sendMessage({ type: "jjia-release-task", task, claimId }).catch(() => {});
      running = false;
      if (activitySent) await notifyActivity(false);
    }
  }
  function element(tag, className = "", label = "") {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = label;
    return node;
  }
  function timeLeft(value) {
    const seconds = Math.max(0, Math.ceil((value - Date.now()) / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分 ${seconds % 60} 秒`;
    return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`;
  }
  async function openTask(name) {
    try {
      const result = await chrome.runtime.sendMessage({ type: "jjia-open-task", task: name });
      if (!result?.ok) status(result?.error || "打开任务页失败");
      else if (name === task) {
        if (name === "checkin") await runCheckinNow({ force: false });
        else runDue();
      }
    } catch (error) { status(error.message || "打开任务页失败"); }
  }
  function showView(view) {
    const next = view === "board" || view === "tasks" ? "board" : view === "mine" || view === "settings" ? "mine" : "chat";
    activeView = next;
    settingsOpen = next === "mine";
    if (ui.workspace) ui.workspace.hidden = next !== "chat";
    if (ui.tasksView) ui.tasksView.hidden = next !== "board";
    if (ui.settingsPane) ui.settingsPane.hidden = next !== "mine";
    ui.viewTabs?.querySelectorAll("[data-jjia-view]").forEach((button) => {
      const on = button.dataset.jjiaView === next;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-selected", String(on));
    });
    if (ui.gear) ui.gear.setAttribute("aria-expanded", String(settingsOpen));
    if (next === "board") {
      renderTaskCards();
      renderBoardData();
    }
    if (next === "mine") refreshModelReady().then(() => refreshPanel()).catch(() => {});
  }
  function showSettings(open) {
    if (!open) pendingStart = "";
    if (open && panel) panel.dataset.collapsed = "false";
    showView(open ? "mine" : "chat");
    if (open) ui.modelCard?.refresh().catch(() => {});
  }
  function taskStatusText(name, settings, state) {
    if (!settings.enabled?.[name]) return "未加入排班";
    if (name === "checkin") return state.checkinDay === core.dayKey() ? "今日已完成" : "待执行";
    const nextAt = Number(state[name + "NextAt"]) || 0;
    if (nextAt > Date.now()) return `下次 ${timeLeft(nextAt)}`;
    return "待执行";
  }
  function paintMetrics(container, row) {
    const metrics = [["签到", "checkin"], ["补签", "makeup"], ["沸点", "pin"], ["文章发布", "article"], ["草稿保存", "draft"]];
    if (row?.legacy) metrics.push(["旧版文章任务", "legacy"]);
    container.replaceChildren(...metrics.map(([label, key]) => {
      const item = element("div", "jjia-board-stat");
      const value = !row || (row.legacy && ["article", "draft"].includes(key) && !row[key]) ? "—" : String(row[key] || 0);
      item.append(element("small", "", label), element("strong", "", value));
      return item;
    }));
  }
  async function renderBoardData(snapshot) {
    if (!ui.boardSummary) return;
    const { settings, state } = snapshot || await load();
    const today = core.dayKey();
    ui.date.max = today;
    const date = ui.date.value || today;
    const { day, total, coverage } = core.boardReport(state, date);
    const signature = JSON.stringify([date, today, day, total, coverage]);
    if (ui.reportSignature !== signature) {
      ui.reportSignature = signature;
      ui.today.disabled = date === today;
      paintMetrics(ui.boardSummary, day);
      paintMetrics(ui.totals, coverage ? total : null);
      ui.coverage.textContent = `累计统计 · 本机 ${coverage} 天有记录`;
      ui.reportNote.textContent = (day ? "本机已确认记录 · 北京时间" : "当日暂无本机记录")
        + (total.legacy ? "。旧版文章任务未区分发布和草稿，单独列出。" : "");
    }
    const count = core.TASKS.filter(item => settings.enabled[item.id]).length;
    const pending = task === "checkin" ? ` · 待补签 ${core.listMakeupDayElements(document).length} 天` : "";
    ui.boardHint.textContent = `已排班 ${count}/${core.TASKS.length} · ${core.mode(settings) === "classic" ? "自动发布" : "每日草稿"} · ${modelReady ? "模型就绪" : "模型未就绪"}${pending}`;
  }
  async function renderTaskCards() {
    if (!ui.taskCards) return;
    const { settings, state } = await load();
    ui.taskCards.replaceChildren();
    const ordered = [...core.TASKS].sort((a, b) => Number(settings.enabled[b.id]) - Number(settings.enabled[a.id]));
    let group;
    for (const item of ordered) {
      const enabled = Boolean(settings.enabled[item.id]);
      if (group !== enabled) {
        group = enabled;
        ui.taskCards.append(element("strong", "jjia-group", enabled ? "已排班" : "未排班"));
      }
      const card = element("article", "jjia-task-card");
      card.dataset.taskCard = item.id;
      const head = element("div", "jjia-task-card-head");
      const titleWrap = element("div", "jjia-task-card-title");
      titleWrap.append(element("strong", "", item.label), element("small", "", taskStatusText(item.id, settings, state)));
      const toggle = document.createElement("label");
      toggle.className = "jjia-task-switch";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(settings.enabled?.[item.id]);
      checkbox.setAttribute("aria-label", `${item.label} 加入排班`);
      checkbox.onchange = async () => {
        await setTaskEnabled(item.id, checkbox.checked);
        renderTaskCards();
      };
      toggle.append(checkbox, element("span", "", "排班"));
      head.append(titleWrap, toggle);
      card.append(head, element("p", "jjia-task-desc", item.description));
      const controls = element("div", "jjia-task-card-controls");
      if (item.hasPace) {
        const paceLabel = document.createElement("label");
        paceLabel.className = "jjia-task-pace";
        paceLabel.append(element("span", "", "频率"));
        const select = document.createElement("select");
        select.setAttribute("aria-label", `${item.label} 频率`);
        for (const [value, label] of PACE_OPTIONS) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = label;
          option.selected = (settings.pace?.[item.id] || (item.id === "article" ? "slow" : "medium")) === value;
          select.append(option);
        }
        select.onchange = async () => {
          const current = (await load()).settings;
          current.pace = { ...(current.pace || {}), [item.id]: select.value };
          await saveSettings(current);
          status(`${item.label}频率已改为${PACE_OPTIONS.find(([value]) => value === select.value)?.[1] || select.value}`);
        };
        paceLabel.append(select);
        controls.append(paceLabel);
      }
      const run = element("button", "jjia-task-run", "立即执行");
      run.type = "button";
      run.dataset.taskRun = item.id;
      run.onclick = async () => {
        status(`准备执行：${item.label}`);
        await openTask(item.id);
      };
      controls.append(run);
      card.append(controls);
      ui.taskCards.append(card);
    }
  }
  // 整框状态边：与 X 共用 statusLight.js 的级别与颜色。
  async function paintFrame(enabledCount) {
    const light = globalThis.XrcStatusLight;
    if (!light || !panel) return;
    const stored = await chrome.storage.local.get("jjiaScheduler").catch(() => ({}));
    const scheduler = stored?.jjiaScheduler || {};
    const { model, frame } = light.siteFrame(scheduler, { scheduleEnabled: enabledCount > 0, labels: TASK_LABELS });
    light.paintFrame(panel, frame, model.reason);
  }
  async function refreshPanel() {
    if (!panel) return;
    // 掘金首页会在加载后重绘页面；面板被页面重绘移出 body 时重新挂回。
    if (document.body && panel.parentNode !== document.body) document.body.append(panel);
    const { settings, state } = await load();
    const classic = core.mode(settings) === "classic";
    const makeupCount = task === "checkin" ? core.listMakeupDayElements(document).length : 0;
    const enabledCount = ["checkin", "pin", "article"].filter((name) => settings.enabled[name]).length;
    ui.stateLabel.textContent = running ? "执行中" : enabledCount ? "智能体待命" : "未启动";
    panel.dataset.running = running || enabledCount ? "true" : "false";
    panel.dataset.needsApi = modelReady ? "false" : "true";
    paintFrame(enabledCount).catch(() => {});
    if (ui.agentHint) {
      ui.agentHint.textContent = task === "checkin"
        ? `签到页 · 待补签 ${makeupCount} 天 · ${modelReady ? "模型就绪" : "发文需社区邀请码"}`
        : `${classic ? "高频发文" : "每日上限草稿"} · ${modelReady ? "模型就绪" : "模型未就绪"}`;
    }
    if (activeView === "board") renderBoardData({ settings, state }).catch(() => {});
    if (ui.modeButtons?.daily) {
      ui.modeButtons.daily.dataset.active = classic ? "false" : "true";
      ui.modeButtons.classic.dataset.active = classic ? "true" : "false";
    }
    panel.dataset.collapsed = settings.panelCollapsed && !settingsOpen ? "true" : "false";
    panel.dataset.expanded = settings.panelExpanded ? "true" : "false";
    ui.collapse.setAttribute("aria-label", settings.panelCollapsed ? "展开面板" : "折叠面板");
    ui.expand.setAttribute("aria-label", settings.panelExpanded ? "恢复面板大小" : "放大面板");
    const statusLine = statusNode?.textContent?.trim();
    if (ui.footerNote) ui.footerNote.textContent = statusLine || (state.checkinDay === core.dayKey() && !makeupCount ? "今日签到补签已完成" : "对话里可直接说「签到补签」");
  }
  async function setTaskEnabled(name, enabled) {
    const { settings } = await load();
    if (enabled && name !== "checkin" && !modelReady) {
      pendingStart = name;
      showSettings(true);
      status("模型未就绪，请在「我的」展开模型状态查看原因");
      return false;
    }
    settings.enabled[name] = enabled;
    await saveSettings(settings);
    await refreshPanel();
    status(enabled ? `${TASK_LABELS[name] || name}已加入排班，按到期顺序一次执行一个` : `${TASK_LABELS[name] || name}已移出排班`);
    if (enabled) await kickScheduler(name);
    return true;
  }
  async function render() {
    if (panel) return;
    const { settings } = await load();
    panel = element("section");
    panel.id = "jjia-panel";
    panel.dataset.collapsed = settings.panelCollapsed ? "true" : "false";

    const header = element("div", "jjia-header");
    const brand = element("div", "jjia-brand");
    brand.append(element("div", "jjia-mark", "掘"));
    const identity = element("div", "jjia-identity");
    identity.append(element("strong", "jjia-title", "大互动智能体"), element("small", "jjia-version", `v${chrome.runtime.getManifest().version} · 掘金`));
    brand.append(identity);
    const actions = element("div", "jjia-header-actions");
    const stateBadge = element("span", "jjia-state");
    ui.stateLabel = element("span", "", "待命");
    stateBadge.append(element("i", "jjia-state-dot"), ui.stateLabel);
    const shell = globalThis.XrcPanelShell;
    const headerButton = (name, label, glyph) => {
      if (shell) return shell.iconButton("jjia-icon-button", name, label);
      const button = element("button", "jjia-icon-button", glyph); button.type = "button"; button.title = label; button.setAttribute("aria-label", label);
      return button;
    };
    ui.gear = headerButton("settings", "我的", "⚙");
    ui.gear.onclick = () => showSettings(!settingsOpen);
    ui.collapse = headerButton("collapse", "折叠或展开", "−");
    ui.collapse.onclick = async () => {
      if (settingsOpen) showSettings(false);
      const current = (await load()).settings;
      current.panelCollapsed = !current.panelCollapsed;
      await saveSettings(current);
      await refreshPanel();
    };
    ui.expand = headerButton("expand", "放大或恢复", "⤢");
    ui.expand.onclick = async () => {
      const current = (await load()).settings;
      current.panelExpanded = !current.panelExpanded;
      await saveSettings(current);
      await refreshPanel();
    };
    ui.close = headerButton("close", "关闭（点工具栏图标重新打开）", "×");
    ui.close.onclick = () => {
      if (settingsOpen) showSettings(false);
      if (shell) shell.dismiss(panel); else panel.hidden = true;
    };
    actions.append(stateBadge, ui.gear, ui.collapse, ui.expand, ui.close);
    header.append(brand, actions); panel.append(header);

    ui.viewTabs = element("nav", "jjia-bottom-nav");
    ui.viewTabs.setAttribute("role", "tablist");
    ui.viewTabs.setAttribute("aria-label", "掘金工作区视图");
    for (const [label, view] of [["对话", "chat"], ["看板", "board"], ["我的", "mine"]]) {
      const button = element("button", "jjia-view-tab", label);
      button.type = "button";
      button.dataset.jjiaView = view;
      button.setAttribute("role", "tab");
      button.onclick = () => showView(view);
      ui.viewTabs.append(button);
    }

    ui.workspace = element("div", "jjia-workspace jjia-agent-shell");
    ui.agentHint = element("p", "jjia-agent-hint");
    ui.agentThread = element("div", "jjia-agent-thread");
    ui.chips = element("div", "jjia-agent-chips");
    for (const [label, action] of [["签到补签", "checkin"], ["今日状态", "status"], ["发布沸点", "pin"], ["写文章", "article"], ["看板", "board"]]) {
      const chip = element("button", "jjia-chip", label);
      chip.type = "button";
      if (action === "board") chip.onclick = () => showView("board");
      else chip.onclick = () => handleAgentChip(action);
      ui.chips.append(chip);
    }
    const composer = element("div", "jjia-agent-composer");
    ui.agentInput = element("textarea", "jjia-agent-input");
    ui.agentInput.rows = 2;
    ui.agentInput.placeholder = "例如：帮我签到补签";
    ui.agentSend = element("button", "jjia-agent-send", "发送");
    ui.agentSend.type = "button";
    const submitAgent = async () => {
      const value = ui.agentInput.value;
      ui.agentInput.value = "";
      await handleAgentSubmit(value);
    };
    ui.agentSend.onclick = submitAgent;
    ui.agentInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submitAgent(); }
    });
    composer.append(ui.agentInput, ui.agentSend);
    ui.workspace.append(ui.agentHint, ui.agentThread, ui.chips, composer);
    panel.append(ui.workspace);
    ui.tasksView = element("div", "jjia-tasks-view jjia-board-view");
    ui.boardHint = element("p", "jjia-agent-hint", "看板：排班与数据。任务由后台排班，共用一个执行页签，一次只跑一个任务。");
    ui.boardSummary = element("div", "jjia-board-summary");
    ui.taskCards = element("div", "jjia-task-cards");
    const data = element("section", "jjia-report");
    const head = element("div", "jjia-report-head");
    ui.date = element("input", "jjia-date");
    ui.date.type = "date";
    ui.date.setAttribute("aria-label", "选择统计日期");
    ui.date.onchange = () => { if (ui.date.value >= core.dayKey()) ui.date.value = ""; void renderBoardData(); };
    ui.today = element("button", "jjia-chip", "今日");
    ui.today.type = "button";
    ui.today.onclick = () => { ui.date.value = ""; renderBoardData(); };
    head.append(element("strong", "", "数据"), ui.today, ui.date);
    ui.reportNote = element("small", "jjia-agent-hint");
    const totals = element("details", "jjia-cumulative");
    ui.coverage = element("summary");
    ui.totals = element("div", "jjia-board-summary");
    totals.append(ui.coverage, ui.totals);
    data.append(head, ui.boardSummary, ui.reportNote, totals);
    ui.tasksView.append(data, ui.boardHint, ui.taskCards);
    panel.append(ui.tasksView);
    appendAgentMessage("assistant", "我是掘金侧大互动智能体。在掘金任意页面都会按看板排班自动执行；也可在下面说「签到补签」或打开看板。模型与 X 共用。");

    ui.settingsPane = element("div", "jjia-settings"); ui.settingsPane.hidden = true;
    const settingsHeader = element("div", "jjia-settings-head");
    const settingsTitle = element("div"); settingsTitle.append(element("small", "", "MINE"), element("strong", "", "我的"));
    const back = element("button", "jjia-icon-button", "×"); back.type = "button"; back.setAttribute("aria-label", "返回对话"); back.onclick = () => showView("chat");
    settingsHeader.append(settingsTitle, back); ui.settingsPane.append(settingsHeader);
    const modeSection = element("div", "jjia-mode-section");
    modeSection.append(element("strong", "", "运行模式"));
    const modeChoices = element("div", "jjia-mode-choices");
    ui.modeButtons = {};
    for (const [name, label] of [["daily", "每日上限 · 草稿"], ["classic", "高频 · 自动发布"]]) {
      const button = element("button", "jjia-mode-choice", label);
      button.type = "button"; button.dataset.mode = name;
      button.onclick = async () => {
        const current = (await load()).settings;
        current.mode = name;
        await saveSettings(current);
        await refreshPanel();
        status(name === "classic" ? "已切换高频模式；后续文章将自动发布" : "已切换每日上限模式；后续文章只保存草稿");
      };
      ui.modeButtons[name] = button;
      modeChoices.append(button);
    }
    modeSection.append(modeChoices, element("small", "", "模式切换影响下一次任务；待确认内容仍需先核对。"));
    ui.settingsPane.append(modeSection);
    ui.modelCard = globalThis.XrcPanelShell?.modelCard?.("juejin", {
      onStatus: (result) => {
        modelReady = result?.ready === true;
        const resume = pendingStart;
        if (modelReady && resume) {
          pendingStart = "";
          setTaskEnabled(resume, true).catch(() => {});
        }
        else refreshPanel().catch(() => {});
      }
    });
    if (ui.modelCard) ui.settingsPane.append(ui.modelCard.element);
    const save = element("button", "jjia-save", "保存设置"); save.type = "button";
    save.onclick = async () => {
      const current = (await load()).settings;
      // 邀请码只存在统一设置（或掘金单独设置）里，掘金设置不再留副本。
      delete current.secret;
      await saveSettings(current);
      const resume = pendingStart;
      await refreshModelReady();
      if (resume && !modelReady) { status("模型未就绪，请展开模型状态查看原因"); return; }
      await refreshPanel(); status("设置已保存"); showSettings(false);
      if (resume && modelReady) await setTaskEnabled(resume, true);
    };
    ui.settingsPane.append(save);
    const reset = element("button", "jjia-reset", "清除待确认任务"); reset.type = "button";
    reset.onclick = async () => {
    if (!window.confirm("请先核对沸点是否发布、文章是否保存为草稿；清除后可能重复生成。")) return;
      await updateBackground({ type: "jjia-clear-pending" });
      await refreshPanel(); status("待确认任务已清除");
    };
    ui.settingsPane.append(reset); panel.append(ui.settingsPane);

    const footer = element("div", "jjia-footer");
    statusNode = element("p", "jjia-status"); statusNode.hidden = true;
    ui.footerNote = element("small");
    footer.append(statusNode, ui.footerNote);
    panel.append(footer, ui.viewTabs);
    document.body.append(panel);
    showView("chat");
    await refreshPanel();
  }
  async function start() {
    // 先挂面板，再读后台状态；后台模型探测慢或失败也不影响面板出现。
    try { await render(); } catch (error) { /* 下一次启动或刷新会重试 */ }
    try { await verifyPending(); } catch (error) { /* 待确认任务稍后随刷新核对 */ }
    try {
      const current = (await load()).settings;
      await refreshModelReady();
      if (!modelReady && (current.enabled.pin || current.enabled.article)) {
        current.enabled.pin = false;
        current.enabled.article = false;
        await saveSettings(current);
      }
    } catch (error) { /* 状态读取失败时保留默认面板 */ }
    if (!panel && document.body) {
      try { panel = null; await render(); } catch (error) { /* 页面还未就绪 */ }
    }
    receipt?.heartbeat?.(accountHandle());
    setInterval(() => receipt?.heartbeat?.(accountHandle()), 120000);
    setInterval(() => refreshPanel().catch(() => {}), 1000);
    setInterval(() => refreshModelReady().then(() => refreshPanel()).catch(() => {}), 30000);
    chrome.storage.onChanged?.addListener((_changes, area) => {
      if (area !== "local") return;
      refreshPanel().catch(() => {});
      if (activeView === "board") {
        renderTaskCards().catch(() => {});
        renderBoardData().catch(() => {});
      }
    });
    if (task === "checkin") {
      await wait(600);
      autoCheckinIfNeeded().catch(() => {});
      setInterval(() => autoCheckinIfNeeded().catch(() => {}), 15000);
    } else if (task) {
      await wait(800);
      runDue();
      setInterval(runDue, 30000);
    }
    await kickScheduler(task || "");
  }
  globalThis.XrcPanelShell?.onReopen(async () => {
    if (!panel) await render();
    if (!panel) return { ok: false, error: "panel-not-ready" };
    const shown = globalThis.XrcPanelShell.restore(panel);
    panel.hidden = false;
    await refreshPanel();
    return { ok: true, shown };
  });
  if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type !== "jjia-run-now" || message.task !== task) return undefined;
      const work = task === "checkin" ? runCheckinNow({ force: false }) : runDue();
      Promise.resolve(work).then(() => sendResponse({ ok: true })).catch((error) => sendResponse({ ok: false, error: error.message }));
      return true;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
