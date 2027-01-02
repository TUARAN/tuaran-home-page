(() => {
  "use strict";
  const core = globalThis.JuejinInteractionCore;
  const receipt = globalThis.JuejinCommunityReceipt;
  const task = core.taskFromPath(location.pathname);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const q = (selector) => document.querySelector(selector);
  let running = false;
  let panel;
  let activity = null;
  let statusNode;
  let activeTab = task || "checkin";
  let settingsOpen = false;
  let modelReady = false;
  let activeView = "chat";
  const TASK_LABELS = Object.fromEntries(core.TASKS.map(item => [item.id, item.label]));
  const ui = { tabs: {} };

  let activityGranted = false;
  let activityAccount = "";
  async function notifyActivity(running, manual = false) {
    if (!task) return;
    activityGranted = false;
    activityAccount = "";
    try {
      const account = running ? await globalThis.JuejinFeed.currentUser() : accountHandle();
      if (running) sessionUser = account;
      const result = await chrome.runtime.sendMessage({ type: "jjia-task-activity", task, running, manual, account });
      if (result?.error) status(result.error);
      activityGranted = running && result?.ok === true;
      activityAccount = activityGranted ? account : "";
      return result?.ok === true;
    } catch { return false; }
  }
  async function kickScheduler(prefer = "") {
    try {
      await chrome.runtime.sendMessage({ type: "jjia-scheduler-kick", prefer });
    } catch (error) {}
  }

  async function load() {
    const stored = await chrome.storage.local.get([core.STORAGE_KEY, core.STATE_KEY, "jjiaScheduler"]);
    return {
      settings: core.normalizeSettings(stored[core.STORAGE_KEY]),
      scheduler: stored.jjiaScheduler || {},
      state: stored[core.STATE_KEY] || {}
    };
  }
  async function saveSettings(settings) { await chrome.storage.local.set({ [core.STORAGE_KEY]: settings }); }
  async function updateBackground(message) {
    const result = await chrome.runtime.sendMessage({ ...message, account: activityAccount || accountHandle() });
    if (!result?.ok) throw new Error(result?.error || "本地任务状态保存失败");
    return result;
  }
  function status(message) {
    if (!statusNode) return;
    statusNode.textContent = message;
    statusNode.hidden = !message;
  }
  function commentConfirm({ body = "", comment = "", wait = 10000 } = {}) {
    return new Promise(resolve => {
      let settled = false, timer = 0;
      const finish = value => {
        if (settled) return;
        settled = true;
        if (timer) clearInterval(timer);
        resolve(Boolean(value));
      };
      if (!ui.agentThread || typeof globalThis.XrcPanelShell?.chatConfirm !== "function") { resolve(false); return; }
      showView("chat");
      const card = globalThis.XrcPanelShell.chatConfirm(ui.agentThread, {
        title: "需要你确认",
        text: `确认掘金评论\n${String(body).slice(0, 110)}\n\n${comment}`,
        confirmLabel: "确认发送",
        cancelLabel: "跳过",
        onConfirm: async () => { finish(true); return { message: "已确认发送评论。" }; },
        onCancel: async () => { finish(false); return { message: "已跳过本轮评论。" }; }
      });
      if (!card) { resolve(false); return; }
      const countdown = element("p", "ia-chat-confirm-timer", "");
      card.element.append(countdown);
      const deadline = Date.now() + Math.max(0, Number(wait) || 0);
      const paint = () => {
        countdown.textContent = Math.ceil(Math.max(0, deadline - Date.now()) / 1000) + " 秒后自动发送";
      };
      paint();
      const tick = () => {
        if (settled) return;
        if (card.element.isConnected === false) { finish(false); return; }
        if (Date.now() >= deadline) { void card.auto(); return; }
        paint();
      };
      timer = setInterval(tick, 250);
    });
  }
  function report(name, result, targetId = "", errorCode = "") {
    receipt.report({ task: core.TASK_NAMES[name], result, targetId, errorCode, accountHandle: activityAccount || accountHandle() });
  }
  let sessionUser = "";
  function accountHandle() {
    return sessionUser;
  }
  function setInput(element, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }
  async function generate(name) {
    const result = await chrome.runtime.sendMessage({ type: "jjia-generate", task: name, account: activityAccount || accountHandle(), displayName: globalThis.JuejinFeed?.currentUserProfile?.()?.displayName || "" });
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
  async function dismissCheckinReward(reward) {
    const close = reward?.close;
    if (!close) return false;
    if (typeof close.click === "function") close.click();
    else close.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    for (let n = 0; n < 10 && core.checkinReward(document); n++) await wait(100);
    return !core.checkinReward(document);
  }

  async function checkinToday() {
    const { state } = await load();
    const recorded = state.checkinDay === core.dayKey();
    const button = q("button.signin.btn") || q(".code-calender button.btn");
    const signed = () => Boolean(q("button.signedin.btn")) || /今日已签|已签到/.test((q(".code-calender button.btn") || button)?.textContent || "");
    let reward = core.checkinReward(document);
    const submitted = !recorded && !reward && !signed() && !button?.disabled && /立即签到/.test(button?.textContent || "");
    if (submitted) {
      status("我正在签到，等待掘金确认。");
      button.click();
      for (let n = 0; n < 40 && !reward; n++) {
        await wait(200);
        reward = core.checkinReward(document);
        if (signed() && n >= 10) break;
      }
    }
    if (recorded || reward || signed()) {
      // 先关站点弹窗，避免扩展更新导致后台通信失效时遮住日历。
      const cleared = !reward || await dismissCheckinReward(reward);
      if (!recorded) {
        await updateBackground({ type: "jjia-checkin-state", result: "done" });
        if (submitted) report("checkin", "success", core.dayKey());
      }
      const message = !cleared ? "签到已成功，奖励弹窗还在，暂缓补签。"
        : reward ? "签到成功，我已关闭奖励弹窗。" : "今天已经签到。";
      status(message);
      if (submitted || reward) appendAgentMessage("assistant", message);
      return cleared;
    }
    await updateBackground({ type: "jjia-checkin-state", result: "retry" });
    if (submitted) report("checkin", "failed", core.dayKey(), "unconfirmed");
    const message = submitted ? "还没确认签到结果，15 分钟后我会重试。" : "没找到签到按钮，请确认已登录。15 分钟后我会重试。";
    status(message);
    appendAgentMessage("assistant", message);
    return false;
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
    if (!await notifyActivity(true, force)) { running = false; return; }
    try {
      if (force) await clearMakeupSweepIfPending();
      status("我正在核对今天的签到和补签记录。");
      await checkin({ forceMakeup: force });
    } catch (error) {
      const message = /extension context invalidated/i.test(error.message)
        ? "插件已更新，请刷新当前页。我会先核对今日签到状态。" : error.message || "签到失败";
      status(message);
      appendAgentMessage("assistant", message);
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
        ...Object.fromEntries(core.FEED_TASKS.map(item => [item.id, Boolean(settings.enabled[item.id])])),
        checkin: Boolean(settings.enabled?.checkin),
        pin: Boolean(settings.enabled?.pin),
        article: Boolean(settings.enabled?.article)
      },
      articleDraftOnly: true
    };
  }
  async function handleAgentChip(action) {
    if (action === "checkin") {
      appendAgentMessage("user", "签到补签");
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
    if (action === "pin" || action === "article" || action === core.FOLLOW_TASK) {
      appendAgentMessage("user", action === "pin" ? "发布沸点" : action === "article" ? "写文章草稿" : "关注作者");
      await scheduleWritingTask(action);
    }
  }
  async function scheduleWritingTask(name) {
    const { settings, state } = await load();
    if (!settings.scheduleEnabled) {
      showView("board");
      appendAgentMessage("assistant", "掘金自动排班已暂停。可在看板恢复，或单次执行这项任务。");
      return;
    }
    if (name !== core.FOLLOW_TASK && !modelReady) {
      showSettings(true);
      status("模型未就绪，请在「我的」查看模型状态");
      return;
    }
    await kickScheduler(name);
    appendAgentMessage("assistant", `「${TASK_LABELS[name]}」已在统一任务池中。${taskStatusText(name, settings, state)}`);
  }
  async function handleAgentSubmit(text) {
    const value = String(text || "").trim();
    if (!value) return;
    appendAgentMessage("user", value);
    if (/看板|任务卡|任务|排班|点赞|评论/.test(value)) {
      showView("board");
      appendAgentMessage("assistant", "已打开看板，可查看数据、调整排班或单次执行任务。");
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
    if (/关注/.test(value)) {
      await handleAgentChip("follow");
      return;
    }
    try {
      const result = await chrome.runtime.sendMessage({ type: "jjia-agent-harness", text: value, facts: await buildAgentFacts(), account: accountHandle(), displayName: globalThis.JuejinFeed?.currentUserProfile?.()?.displayName || "" });
      if (result?.action === "run_checkin") await handleAgentChip("checkin");
      else if (result?.action === "start_pin") return await scheduleWritingTask("pin");
      else if (result?.action === "start_article") return await scheduleWritingTask("article");
      else if (result?.action === "start_follow") return await scheduleWritingTask(core.FOLLOW_TASK);
      else if (result?.action === "open_settings") showSettings(true);
      appendAgentMessage("assistant", result?.say || result?.error || "暂时无法规划，请点下方「签到补签」。");
    } catch (error) {
      appendAgentMessage("assistant", error.message || "规划失败，请直接点「签到补签」。");
    }
  }
  async function makeupCheckins({ force = false } = {}) {
    const { settings: saved, state, scheduler } = await load();
    const settings = core.executionSettings(saved, scheduler);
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
    if (!await checkinToday()) return;
    await makeupCheckins({ force: forceMakeup });
  }
  async function autoCheckinIfNeeded() {
    if (task !== "checkin" || running || !document.body) return;
    const { settings, state } = await load();
    const reward = settings.enabled.checkin && core.checkinReward(document);
    if (reward && state.checkinDay === core.dayKey()) {
      if (await dismissCheckinReward(reward)) appendAgentMessage("assistant", "签到成功，我已关闭奖励弹窗。");
      else status("签到已成功，奖励弹窗还在，暂缓补签。");
      return;
    }
    if (!reward && (state.checkinRetryAt || 0) > Date.now()) return;
    const pending = core.makeupPendingOnPage(document);
    const needToday = state.checkinDay !== core.dayKey();
    if (!pending && !needToday && !(settings.enabled.checkin && core.shouldRunMakeup(settings, state))) return;
    if (!settings.enabled.checkin) return;
    if (pending && state.makeupBlockedDay !== core.dayKey()) await clearMakeupSweepIfPending();
    await kickScheduler("checkin");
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
  async function pinPost(claimId, account) {
    const findEditor = () => q(".pin-editor .rich-editor[contenteditable='true']") || q(".rich-editor[contenteditable='true']");
    let editor = findEditor();
    for (let attempt = 0; !editor && attempt < 24; attempt++) {
      await wait(300);
      editor = findEditor();
    }
    if (!editor) throw new Error("没有找到沸点编辑器");
    if (editor.textContent.trim()) throw new Error("沸点编辑器已有内容，已暂停避免覆盖");
    const draft = await generate("pin");
    const current = await load();
    if (!core.executionSettings(current.settings, current.scheduler).enabled.pin) return;
    if (!await isSiteActive()) return;
    if (findEditor() !== editor || editor.textContent.trim()) throw new Error("沸点编辑器已变化，已暂停避免覆盖");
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
    if (account && account !== await globalThis.JuejinFeed.currentUser()) throw new Error("登录账号已变化，未发布沸点");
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
  function escapeArticleHtml(value) {
    return String(value || "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  }
  function articleInlineMarkdown(value) {
    return escapeArticleHtml(value)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
  }
  function markdownToHtml(markdown) {
    const lines = String(markdown || "").replace(/\r\n?/g, "\n").split("\n");
    const blocks = [];
    let paragraph = [], quote = [], list = null, code = null;
    const flushParagraph = () => {
      if (!paragraph.length) return;
      blocks.push("<p>" + paragraph.map(articleInlineMarkdown).join("<br>") + "</p>");
      paragraph = [];
    };
    const flushQuote = () => {
      if (!quote.length) return;
      blocks.push("<blockquote><p>" + quote.map(articleInlineMarkdown).join("<br>") + "</p></blockquote>");
      quote = [];
    };
    const flushList = () => {
      if (!list) return;
      blocks.push("<" + list.tag + ">" + list.items.map(item => "<li>" + articleInlineMarkdown(item) + "</li>").join("") + "</" + list.tag + ">");
      list = null;
    };
    for (const line of lines) {
      if (code) {
        if (/^```/.test(line.trim())) {
          blocks.push("<pre><code>" + escapeArticleHtml(code.join("\n")) + "</code></pre>");
          code = null;
        } else code.push(line);
        continue;
      }
      if (/^```/.test(line.trim())) { flushParagraph(); flushQuote(); flushList(); code = []; continue; }
      if (!line.trim()) { flushParagraph(); flushQuote(); flushList(); continue; }
      const heading = /^(#{1,6})\s+(.*)$/.exec(line.trim());
      if (heading) {
        flushParagraph(); flushQuote(); flushList();
        const level = heading[1].length;
        blocks.push(`<h${level}>${articleInlineMarkdown(heading[2])}</h${level}>`);
        continue;
      }
      const quoted = /^>\s?(.*)$/.exec(line.trim());
      if (quoted) { flushParagraph(); flushList(); quote.push(quoted[1]); continue; }
      const unordered = /^\s*[-*+]\s+(.*)$/.exec(line);
      const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (unordered || ordered) {
        flushParagraph(); flushQuote();
        const tag = unordered ? "ul" : "ol";
        if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
        list.items.push((unordered || ordered)[1]);
        continue;
      }
      flushQuote(); flushList();
      paragraph.push(line.trim());
    }
    if (code) blocks.push("<pre><code>" + escapeArticleHtml(code.join("\n")) + "</code></pre>");
    flushParagraph(); flushQuote(); flushList();
    return blocks.join("\n");
  }
  function articleEditorSnapshot() {
    const title = q("input.title-input[placeholder='输入文章标题...']");
    if (!title) return null;
    const markdown = q(".CodeMirror");
    if (markdown) return { title, markdown: true, rich: null };
    const rich = q(".rich-text-editor-content");
    if (rich && (rich.isContentEditable || rich.getAttribute?.("data-medium-editor-element") !== null)) return { title, markdown: null, rich };
    return null;
  }
  function articleEditorText(editor) {
    if (editor?.markdown) {
      const root = q(".CodeMirror");
      if (!root) return "";
      if (typeof root.querySelectorAll === "function") {
        return Array.from(root.querySelectorAll(".CodeMirror-code .CodeMirror-line"))
          .map((line) => String(line.textContent || "").replace(/[\u200b\ufeff]/g, ""))
          .join("\n")
          .trim();
      }
      return typeof root.CodeMirror?.getValue === "function" ? String(root.CodeMirror.getValue() || "").trim() : "";
    }
    return String(editor?.rich?.textContent || "").trim();
  }
  async function waitArticleEditor() {
    for (let index = 0; index < 80; index += 1) {
      const editor = articleEditorSnapshot();
      if (editor) return editor;
      await wait(250);
    }
    return null;
  }
  async function setRichText(markdown) {
    const root = q(".rich-text-editor-content");
    if (!root || !(root.isContentEditable || root.getAttribute?.("data-medium-editor-element") !== null)) return false;
    if ((root.textContent || "").trim()) return false;
    const html = markdownToHtml(markdown);
    if (!html) return false;
    root.innerHTML = html;
    try {
      root.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: markdown }));
    } catch {
      root.dispatchEvent(new Event("input", { bubbles: true }));
    }
    root.dispatchEvent(new Event("keyup", { bubbles: true }));
    await wait(450);
    return Boolean((root.textContent || "").trim());
  }
  async function articlePost(claimId, account) {
    const editor = await waitArticleEditor();
    if (!editor) throw new Error("文章编辑器尚未就绪，已暂停");
    if (editor.title.value.trim() || articleEditorText(editor)) throw new Error("文章编辑器已有内容，已暂停避免覆盖");
    const draft = await generate("article");
    const current = await load();
    if (!core.executionSettings(current.settings, current.scheduler).enabled.article) return;
    if (!await isSiteActive()) return;
    const active = await waitArticleEditor();
    if (!active) throw new Error("文章编辑器已关闭，已暂停");
    if (active.title.value.trim() || articleEditorText(active)) throw new Error("文章编辑器已有内容，已暂停避免覆盖");
    if (account && account !== await globalThis.JuejinFeed.currentUser()) throw new Error("登录账号已变化，未写入草稿");
    const written = active.markdown ? await setMarkdown(draft.body) : await setRichText(draft.body);
    if (!written || !articleEditorText(active)) throw new Error(active.markdown ? "Markdown 编辑器未写入，已暂停" : "富文本编辑器未写入，已暂停");
    await updateBackground({ type: "jjia-mark-pending", task: "article", claimId, sourceId: draft.sourceId, marker: draft.title });
    setInput(active.title, draft.title);
    status("文章已写入，等待掘金自动保存草稿");
    await wait(3000);
    for (let index = 0; index < 54; index += 1) {
      const saveText = q(".editor-header .status-text")?.textContent?.trim() || "";
      if (active.title.value.trim() === draft.title && articleEditorText(active) && core.draftSavedStatus(saveText)) {
        await finishTask("article", "saved-draft");
        status("文章已保存至草稿箱，未发布");
        location.assign("https://juejin.cn/editor/drafts?v=2");
        return;
      }
      await wait(500);
    }
    status("草稿保存未确认，请在草稿箱核对；已暂停自动重试");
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
    const { settings, state, scheduler } = await load();
    if (!core.shouldRun(task, core.executionSettings(settings, scheduler), state)) return;
    running = true;
    let claimId = "";
    let activitySent = false;
    try {
      if (task !== "checkin" && !await isSiteActive()) return;
      if (task !== "checkin") {
        activitySent = await notifyActivity(true);
        if (!activitySent) return;
        const claim = await chrome.runtime.sendMessage({ type: "jjia-claim-task", task });
        if (!claim?.ok) return;
        claimId = claim.claimId;
      }
      if (task === "checkin") await checkin();
      else if (task === "pin") await pinPost(claimId, activityAccount);
      else await articlePost(claimId, activityAccount);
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
      status(result?.ok ? "" : result?.error || "打开任务页失败");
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
      renderBoardData().catch(() => ui.board.error("本机日报读取失败，请刷新页面。"));
    }
    if (next === "mine") {
      void reportLogin({ heartbeat: false });
      refreshModelReady().then(() => refreshPanel()).catch(() => {});
    }
  }
  function showSettings(open) {
    if (open && panel) panel.dataset.collapsed = "false";
    showView(open ? "mine" : "chat");
    if (open) {
      if (typeof ui !== "undefined") ui.profileCard?.refresh?.().catch?.(() => {});
      ui.modelCard?.refresh().catch(() => {});
    }
  }
  function taskStatusText(name, settings, state) {
    if (core.feedTask(name)) {
      const used = core.dailyCount(name, state);
      const limit = core.dailyLimit(name);
      const next = state[name + "NextAt"] || 0;
      const phase = !settings.enabled[name] ? "自动排班已暂停" : used >= limit ? "今日已达上限"
        : next > Date.now() ? "下次 " + timeLeft(next) : "待执行";
      return (name === core.FOLLOW_TASK ? "今日已关注 " : "今日已提交 ") + used + "/" + limit + " · " + phase;
    }
    if (!settings.enabled?.[name]) return "自动排班已暂停";
    if (name === "checkin") {
      if (state.checkinDay === core.dayKey()) {
        if (state.makeupBlockedDay === core.dayKey()) return "今日已签到 · 补签受阻";
        return core.shouldRunMakeup(settings, state) ? "已签到 · 待检查补签" : "今日已完成";
      }
      return state.checkinRetryAt > Date.now() ? "签到重试 " + timeLeft(state.checkinRetryAt) : "待执行";
    }
    const used = core.dailyCount(name, state);
    const limit = core.dailyLimit(name);
    const progress = (name === "pin" ? "今日已发布 " : "今日已存草稿 ") + used + "/" + limit + " · ";
    if (used >= limit) return progress + "今日已达上限";
    if (state[name + "Pending"] && !core.shouldRun(name, settings, state)) return progress + "等待确认上次结果";
    const nextAt = Number(state[name + "NextAt"]) || 0;
    return progress + (nextAt > Date.now() ? `下次 ${timeLeft(nextAt)}` : "待执行");
  }
  async function renderBoardData(snapshot) {
    if (!ui.board) return;
    const { settings, state, scheduler } = snapshot || await load();
    if (ui.taskCards) renderTaskCards({ settings, state, scheduler });
    const days = core.reportDays(state);
    ui.board.update(days, accountHandle());
    const pending = task === "checkin" ? ` · 待补签 ${core.listMakeupDayElements(document).length} 天` : "";
    ui.boardHint.textContent = `${settings.scheduleEnabled ? "智能排班" : "排班已暂停"} · ${core.TASKS.length} 项候选 · 文章只存草稿 · ${modelReady ? "模型就绪" : "模型未就绪"}${pending}`;
  }
  function renderTaskCards({ settings, state, scheduler }) {
    PlatformBoard.taskCards(ui.taskCards, core.TASKS, settings.enabled, item => {
      const feed = core.feedTask(item.id);
      const feedActive = feed && state.feedRun?.task === item.id;
      const expired = feedActive && Date.now() - state.feedRun.dispatch >= 120000;
      const checkin = item.id === "checkin";
      const atLimit = core.dailyCount(item.id, state) >= core.dailyLimit(item.id);
      const signed = checkin && state.checkinDay === core.dayKey();
      const local = running && task === item.id;
      const review = core.needsReview(item.id, state);
      const nextAt = checkin ? state.checkinRetryAt : state[item.id + "NextAt"];
      return {
        status: taskStatusText(item.id, settings, state),
        scheduler, nextAt,
        running: local || (feedActive && !expired),
        review,
        onReview: review ? () => confirmReview(item, state) : undefined,
        reviewLabel: "核对结果",
        reviewDisabled: Boolean(scheduler?.running || local || (feedActive && !expired)),
        failed: state[item.id + "Failed"] || (signed && state.makeupBlockedDay === core.dayKey()),
        completed: checkin ? signed && !core.shouldRunMakeup(settings, state)
          : atLimit,
        pace: settings.pace?.[item.id] || (item.id === "article" ? "slow" : "medium"),
        runDisabled: review || atLimit || (!checkin && !core.shouldRun(item.id, { enabled: { [item.id]: true } }, state)),
        note: expired ? "上次执行中断，请核对结果"
          : review ? "请先核对上次结果" : (local && !feed && statusNode?.textContent) || state[item.id + "Note"],
        async onPace(value, label) {
          const current = (await load()).settings;
          current.pace = { ...(current.pace || {}), [item.id]: value };
          await saveSettings(current);
          status(`${item.label}频率已改为${label}`);
        },
        onRun() {
          status(`准备执行：${item.label}`);
          return openTask(item.id);
        }
      };
    }, {
      scheduleEnabled: settings.scheduleEnabled,
      async onSchedule(enabled) {
        const result = await chrome.runtime.sendMessage({ type: "jjia-schedule-set", enabled });
        status(result?.ok ? `掘金自动排班已${enabled ? "开启" : "暂停"}` : result?.error || "排班设置失败");
        await refreshPanel();
      }
    });
  }
  // 整框状态边：与 X 共用 statusLight.js 的级别与颜色。
  function paintFrame(enabledCount, scheduler) {
    const light = globalThis.XrcStatusLight;
    if (!light || !panel) return;
    const { model, frame } = light.siteFrame(scheduler, { scheduleEnabled: enabledCount > 0, labels: TASK_LABELS });
    light.paintFrame(panel, frame, model.reason);
  }
  function noteJuejinActivity(snapshot, enabledCount) {
    if (!activity?.note) return;
    const { settings, state, scheduler } = snapshot;
    const enabledIds = core.TASKS.filter(item => settings.enabled[item.id]).map(item => item.id);
    const active = scheduler?.activeTask && scheduler?.running ? scheduler.activeTask : "";
    const review = core.TASKS.find(item => core.needsReview(item.id, state));
    const failed = core.TASKS.find(item => state[item.id + "Failed"]);
    let entry;
    if (active) {
      entry = { key: `run:${active}`, state: "running", task: active,
        text: `正在执行「${TASK_LABELS[active] || active}」` };
    } else if (review) {
      entry = { key: `review:${review.id}`, state: "waiting", task: review.id,
        text: `「${review.label}」待核对上次结果，请确认后再继续` };
    } else if (scheduler?.waiting) {
      entry = { key: `waiting:${scheduler.waiting}`, state: "waiting", text: scheduler.waiting };
    } else if (failed) {
      entry = { key: `failed:${failed.id}`, state: "failed", task: failed.id,
        text: `「${failed.label}」上次未完成${state[failed.id + "Note"] ? " · " + state[failed.id + "Note"] : ""}` };
    } else if (!enabledCount) {
      entry = { key: "idle:none", state: "unknown", text: "掘金自动排班已暂停" };
    } else {
      const notes = enabledIds.map(id => [id, state[id + "Note"]]).filter(([, text]) => text);
      entry = { key: `idle:${enabledIds.join(",")}`, state: "unknown",
        text: `候选任务有${enabledIds.map(id => TASK_LABELS[id] || id).join("、")}${notes.length ? " · 上次：" + notes.map(([id, text]) => `${TASK_LABELS[id] || id}${text}`).join("；") : ""}` };
    }
    void activity.note(entry);
  }

  async function refreshPanel() {
    if (!panel) return;
    // 掘金首页会在加载后重绘页面；面板被页面重绘移出 body 时重新挂回。
    if (document.body && panel.parentNode !== document.body) document.body.append(panel);
    const snapshot = await load().catch(() => null);
    if (!snapshot) {
      ui.stateLabel.textContent = "待刷新";
      panel.dataset.running = "false";
      XrcPanelShell.liveMessage(ui.agentThread, "我暂时连不上插件后台，请刷新当前页面。");
      return;
    }
    const { settings, state, scheduler } = snapshot;
    const makeupCount = task === "checkin" ? core.listMakeupDayElements(document).length : 0;
    const enabledCount = core.TASKS.filter(item => settings.enabled[item.id]).length;
    ui.stateLabel.textContent = running ? "执行中" : enabledCount ? "智能体待命" : "未启动";
    panel.dataset.running = running || enabledCount ? "true" : "false";
    panel.dataset.needsApi = modelReady ? "false" : "true";
    paintFrame(enabledCount, scheduler);
    if (ui.agentHint) {
      ui.agentHint.textContent = task === "checkin"
        ? `签到页 · 待补签 ${makeupCount} 天 · ${modelReady ? "模型就绪" : "发文需社区邀请码"}`
        : `文章只存草稿 · ${modelReady ? "模型就绪" : "模型未就绪"}`;
    }
    if (activeView === "board") renderBoardData({ settings, state, scheduler }).catch(() => {});
    const statusLine = statusNode?.textContent?.trim();
    const signed = state.checkinDay === core.dayKey();
    const summary = state.checkinRetryAt > Date.now() && !signed && settings.enabled.checkin
      ? "这次签到没有确认，我会在重试时间到后再次检查。"
      : signed && !makeupCount ? (enabledCount ? "今天已经签到，我在等待下一项排班任务。" : "今天已经签到，我在待命。") : "";
    XrcPanelShell.liveMessage(ui.agentThread, running
      ? (task === "checkin" && statusLine || `我正在执行「${TASK_LABELS[task] || "掘金任务"}」。`)
      : XrcPanelShell.taskSentence(scheduler, TASK_LABELS, enabledCount, summary));
    if (typeof ui !== "undefined" && activeView === "mine") ui.profileCard?.refresh?.().catch?.(() => {});
    noteJuejinActivity(snapshot, enabledCount);
    if (ui.footerNote) {
      ui.footerNote.hidden = Boolean(statusLine);
      ui.footerNote.textContent = state.checkinDay === core.dayKey() && !makeupCount ? "今日签到补签已完成" : "对话里可直接说「签到补签」";
    }
  }
  function confirmReview(item, state) {
    const reviewKey = core.reviewKey(item.id, state);
    const expected = accountHandle();
    showView("chat");
    const confirmed = globalThis.XrcPanelShell?.chatConfirm?.(ui.agentThread, {
      title: "核对上次结果",
      text: `请先在掘金核对「${item.label}」的提交记录。确认后解除本项拦截，自动排班开启时可能再次执行。`,
      confirmLabel: "已核对，解除拦截",
      cancelLabel: "先不",
      onConfirm: async () => {
        const account = await globalThis.JuejinFeed.currentUser();
        if (expected !== account) return { message: "登录账号已变化，请重新核对。" };
        const result = await chrome.runtime.sendMessage({ type: "jjia-review-task", task: item.id, reviewKey, account });
        await refreshPanel();
        return { message: result?.ok ? "已核对，原有冷却和额度保留。" : result?.error || "核对失败" };
      }
    });
    if (!confirmed) status("当前无法显示确认卡，请刷新页面后再试");
  }
  async function render() {
    if (panel) return;
    panel = element("section");
    panel.id = "jjia-panel";
    panel.dataset.collapsed = "false";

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
    activity = shell.createActivity ? shell.createActivity(panel, "juejin", { mount: false, buttonClass: "jjia-icon-button" }) : null;
    const headerButton = (name, label, glyph) => {
      if (shell) return shell.iconButton("jjia-icon-button", name, label);
      const button = element("button", "jjia-icon-button", glyph); button.type = "button"; button.title = label; button.setAttribute("aria-label", label);
      return button;
    };
    ui.gear = headerButton("settings", "我的", "⚙");
    ui.gear.onclick = () => showSettings(!settingsOpen);
    ui.expand = shell.sizeButton(panel, "jjia-icon-button");
    ui.close = headerButton("close", "关闭（点工具栏图标重新打开）", "×");
    ui.close.onclick = () => {
      if (settingsOpen) showSettings(false);
      if (shell) shell.dismiss(panel); else panel.hidden = true;
    };
    actions.append(stateBadge);
    if (activity) actions.append(activity.button);
    actions.append(ui.gear, ui.expand, ui.close);
    header.append(brand, actions); panel.append(header);

    ui.viewTabs = XrcPanelShell.navigation("jjia", "掘金", showView);

    ui.workspace = element("div", "jjia-workspace jjia-agent-shell");
    ui.agentHint = element("p", "jjia-agent-hint");
    const chat = XrcPanelShell.chat(ui.workspace, "例如：帮我签到补签", handleAgentSubmit, ui.agentHint);
    ui.agentThread = chat.thread;
    ui.chips = chat.chips;
    globalThis.JuejinAgentConfirmComment = commentConfirm;
    for (const [label, action] of [["签到补签", "checkin"], ["今日状态", "status"], ["发布沸点", "pin"], ["写文章草稿", "article"], ["关注作者", "follow"], ["看板", "board"]]) {
      const chip = element("button", "jjia-chip", label);
      chip.type = "button";
      if (action === "board") chip.onclick = () => showView("board");
      else chip.onclick = () => handleAgentChip(action);
      ui.chips.append(chip);
    }
    panel.append(ui.workspace);
    ui.tasksView = element("div", "jjia-tasks-view jjia-board-view");
    ui.boardHint = element("p", "jjia-agent-hint", "看板：排班与数据。任务由后台排班，共用一个执行页签，一次只跑一个任务。");
    ui.taskCards = element("div");
    ui.board = PlatformBoard.create({
      platform: "juejin",
      summaryClass: "jjia-board-summary", statClass: "jjia-board-stat",
      metrics: [["checkin", "签到"], ["makeup", "补签"], ["pin", "沸点"], ["article", "文章发布"], ["draft", "草稿保存"], ...core.FEED_TASKS.map(item => [item.id, item.label]), ["legacy", "旧版文章任务"]]
    });
    ui.tasksView.append(ui.board.element, ui.boardHint, ui.taskCards);
    panel.append(ui.tasksView);

    ui.settingsPane = element("div", "jjia-settings"); ui.settingsPane.hidden = true;
    const settingsHeader = element("div", "jjia-settings-head");
    const settingsTitle = element("div"); settingsTitle.append(element("small", "", "MINE"), element("strong", "", "我的"));
    const back = element("button", "jjia-icon-button", "×"); back.type = "button"; back.setAttribute("aria-label", "返回对话"); back.onclick = () => showView("chat");
    settingsHeader.append(settingsTitle, back); ui.settingsPane.append(settingsHeader);
    ui.profileCard = globalThis.XrcPanelShell?.profileCard?.("juejin", {
      getAccount: () => accountHandle(),
      getCopyAccount: () => checkingLogin ? "" : accountHandle(),
      verifyCopyAccount: () => reportLogin({ heartbeat: false, fromCopy: true }),
      getDisplayName: () => globalThis.JuejinFeed?.currentUserProfile?.()?.displayName || "",
      getAccountLabel: () => {
        const id = accountHandle();
        if (!id) return "";
        const profile = globalThis.JuejinFeed?.currentUserProfile?.();
        return profile?.displayName ? `${profile.displayName} · ${id}` : id;
      }
    });
    if (ui.profileCard) ui.settingsPane.append(ui.profileCard.element);
    ui.modelCard = globalThis.XrcPanelShell?.modelCard?.("juejin", {
      onStatus: (result) => {
        modelReady = result?.ready === true;
        refreshPanel().catch(() => {});
      }
    });
    if (ui.modelCard) ui.settingsPane.append(ui.modelCard.element);
    const save = element("button", "jjia-save", "保存设置"); save.type = "button";
    save.onclick = async () => {
      const current = (await load()).settings;
      // 邀请码只存在统一设置（或掘金单独设置）里，掘金设置不再留副本。
      delete current.secret;
      await saveSettings(current);
      await refreshModelReady();
      await refreshPanel(); status("设置已保存"); showSettings(false);
    };
    ui.settingsPane.append(save);
    panel.append(ui.settingsPane);

    const footer = element("div", "jjia-footer");
    statusNode = element("p", "jjia-status"); statusNode.hidden = true;
    ui.footerNote = element("small");
    footer.append(statusNode, ui.footerNote);
    panel.append(footer, ui.viewTabs);
    if (activity) panel.append(activity.element);
    document.body.append(panel);
    shell.bindFrame(panel, "juejin");
    showView("chat");
    await refreshPanel();
  }
  let loginRevision = 0;
  let loginCheckedAt = 0;
  let checkingLogin = false;
  async function reportLogin({ heartbeat = true, fromCopy = false } = {}) {
    const revision = ++loginRevision;
    checkingLogin = !fromCopy;
    if (heartbeat) sessionUser = "";
    if (!heartbeat && checkingLogin && activeView === "mine") ui.profileCard?.refresh?.().catch?.(() => {});
    try {
      const account = await globalThis.JuejinFeed?.currentUser?.();
      if (revision !== loginRevision) return false;
      sessionUser = account || "";
      loginCheckedAt = Date.now();
    } catch {
      if (revision !== loginRevision) return false;
      sessionUser = "";
    }
    checkingLogin = false;
    ui.profileCard?.refresh?.().catch?.(() => {});
    if (sessionUser && heartbeat) receipt?.heartbeat?.(sessionUser, globalThis.JuejinFeed?.currentUserProfile?.());
    return Boolean(sessionUser);
  }
  async function start() {
    // 先挂面板，再读后台状态；后台模型探测慢或失败也不影响面板出现。
    const loginReady = reportLogin();
    try { await render(); } catch (error) { /* 下一次启动或刷新会重试 */ }
    await loginReady;
    try { await verifyPending(); } catch (error) { /* 待确认任务稍后随刷新核对 */ }
    try {
      await refreshModelReady();
    } catch (error) { /* 状态读取失败时保留默认面板 */ }
    if (!panel && document.body) {
      try { panel = null; await render(); } catch (error) { /* 页面还未就绪 */ }
    }
    window.addEventListener("focus", reportLogin);
    setInterval(reportLogin, 120000);
    setInterval(() => refreshPanel().catch(() => {}), 1000);
    setInterval(() => refreshModelReady().then(() => refreshPanel()).catch(() => {}), 30000);
    chrome.storage.onChanged?.addListener((_changes, area) => {
      if (area !== "local") return;
      refreshPanel().catch(() => {});
      if (activeView === "board") {
        renderBoardData().catch(() => {});
      }
    });
    if (task === "checkin") {
      await wait(600);
      autoCheckinIfNeeded().catch(() => {});
      setInterval(() => autoCheckinIfNeeded().catch(() => {}), 15000);
    }
    await kickScheduler(task || "");
    globalThis.JuejinFeed?.resume();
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
      if (message?.type === "xrc-pool-probe" && message.platform === "juejin") {
        const cached = !message.fresh && accountHandle() && Date.now() - loginCheckedAt < 30000;
        // 和心跳共用登录检查的版本号，晚到的旧响应不能覆盖新账号或退出状态。
        const checked = cached ? Promise.resolve(true) : reportLogin({ heartbeat: false, fromCopy: true });
        checked.then(ok => sendResponse({ platform: "juejin", account: ok ? accountHandle() : "" }))
          .catch(() => sendResponse({ platform: "juejin", account: "" }));
        return true;
      }
      if (message?.type === "jjia-activity-probe") {
        sendResponse({ task, running: activityGranted });
        return false;
      }
      if (message?.type !== "jjia-run-now" || message.task !== task) return undefined;
      const work = task === "checkin" ? runCheckinNow({ force: false }) : runDue();
      Promise.resolve(work).then(() => sendResponse({ ok: true })).catch((error) => sendResponse({ ok: false, error: error.message }));
      return true;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
