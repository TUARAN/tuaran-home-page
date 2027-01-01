// 多平台面板共用外壳：头部图标、关闭与工具栏重新打开。
// 看板与任务卡由 PlatformBoard 提供。
(function initPanelShell(root) {
  "use strict";

  const REOPEN_TYPE = "xrc-panel-reopen";
  const SVG_ATTRS = 'viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  const ICONS = {
    settings: `<svg ${SVG_ATTRS}><path d="M6.5 1.7h3l.4 1.6c.3.1.7.3 1 .5l1.5-.6 1.5 1.5-.6 1.5c.2.3.4.7.5 1l1.6.4v3l-1.6.4c-.1.3-.3.7-.5 1l.6 1.5-1.5 1.5-1.5-.6c-.3.2-.7.4-1 .5l-.4 1.6h-3l-.4-1.6a4 4 0 0 1-1-.5l-1.5.6-1.5-1.5.6-1.5a4 4 0 0 1-.5-1l-1.6-.4v-3l1.6-.4c.1-.3.3-.7.5-1l-.6-1.5 1.5-1.5 1.5.6c.3-.2.7-.4 1-.5z"/><circle cx="8" cy="8" r="1.7"/></svg>`,
    minimize: `<svg ${SVG_ATTRS}><path d="M3 12h10"/></svg>`,
    expand: `<svg ${SVG_ATTRS}><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/></svg>`,
    close: `<svg ${SVG_ATTRS}><path d="m4 4 8 8M12 4l-8 8"/></svg>`,
    bell: `<svg ${SVG_ATTRS}><path d="M8 2a4 4 0 0 0-4 4v2.3c0 .8-.3 1.6-.9 2.2L2.5 11h11l-.6-.5A3.2 3.2 0 0 1 12 8.3V6a4 4 0 0 0-4-4Z"/><path d="M6.3 13a1.8 1.8 0 0 0 3.4 0"/></svg>`
  };

  const FRAME_KEY = "xrcAgentFrameV1";
  const FRAME_DEFAULT = { width: 320, height: 400 };
  const FRAME_MIN = { width: 280, height: 300 };

  // CSS limits the visible box. A short window must not
  // overwrite the preferred floating height stored by a different tab.
  function clampFrame(frame, viewport) {
    const size = (axis) => {
      const max = Math.max(1, (Number(viewport?.[axis]) || Infinity) - 24);
      const value = Number(frame?.[axis]);
      const preferred = Number.isFinite(value) && value > 0 ? value : FRAME_DEFAULT[axis];
      return Math.round(Math.min(max, Math.max(FRAME_MIN[axis], preferred)));
    };
    return { width: size("width"), height: size("height") };
  }

  function applyFrame(panel, frame) {
    const next = clampFrame(frame);
    if (!panel?.dataset) return next;
    panel.dataset.xrcAgentWidth = String(next.width);
    panel.dataset.xrcAgentHeight = String(next.height);
    panel.style?.setProperty("--ia-frame-width", next.width + "px");
    panel.style?.setProperty("--ia-frame-height", next.height + "px");
    return next;
  }

  function bindFrame(panel, platform, storage = root.chrome?.storage?.local) {
    if (!panel || panel.dataset.xrcAgentResizeReady === "1") return;
    if (!platform) throw new Error("bindFrame requires a platform");
    const frameKey = FRAME_KEY + ":" + platform;
    panel.dataset.xrcAgentResizeReady = "1";
    panel.dataset.xrcAgentFrame = "rail";
    panel.dataset.xrcAgentRail = "icons";
    let drag = null, revision = 0;
    const restore = record => {
      const legacy = record?.size === "large" || (record?.rail === "full" && record.width >= 720);
      applyFrame(panel, legacy ? FRAME_DEFAULT : record);
    };
    restore();
    // 旧共享值仅用于首次恢复。拖拽只改当前面板，其他已打开的标签页不跟随。
    storage?.get?.([frameKey, FRAME_KEY])?.then(saved => {
      if (!revision) restore(saved?.[frameKey] ?? saved?.[FRAME_KEY]);
    }).catch(() => {});

    for (const edge of ["left", "top", "corner"]) {
      const handle = document.createElement("div");
      handle.className = "xrc-agent-resize is-" + edge;
      handle.setAttribute("data-xrc-agent-resize", edge);
      handle.setAttribute("aria-hidden", "true");
      handle.addEventListener("pointerdown", event => {
        if (panel.dataset.iaMinimized === "true" || drag || event.button !== 0 || event.isPrimary === false) return;
        event.preventDefault();
        event.stopPropagation();
        handle.setPointerCapture(event.pointerId);
        const rect = panel.getBoundingClientRect();
        drag = {
          id: event.pointerId, x: event.clientX, y: event.clientY, width: rect.width, height: rect.height,
          original: { width: Number(panel.dataset.xrcAgentWidth), height: Number(panel.dataset.xrcAgentHeight) }
        };
        revision++;
      });
      handle.addEventListener("pointermove", event => {
        if (!drag || drag.id !== event.pointerId) return;
        const dx = drag.x - event.clientX, dy = drag.y - event.clientY;
        if (!drag.next && !(edge !== "top" && dx) && !(edge !== "left" && dy)) return;
        const size = clampFrame({
          width: Math.max(1, drag.width + dx), height: Math.max(1, drag.height + dy)
        }, { width: root.innerWidth, height: root.innerHeight });
        if (edge === "left") size.height = drag.original.height;
        if (edge === "top") size.width = drag.original.width;
        drag.next = applyFrame(panel, size);
      });
      const finish = event => {
        if (!drag || drag.id !== event.pointerId) return;
        const { next, original } = drag;
        drag = null;
        if (!next || event.type !== "pointerup") {
          restore(original);
          return;
        }
        storage?.set?.({ [frameKey]: next })?.catch(() => {});
      };
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) handle.addEventListener(type, finish);
      panel.append(handle);
    }
  }

  function iconButton(className, name, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `${className} iaf-icon-button`;
    button.dataset.iafIcon = name;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = ICONS[name] || "";
    return button;
  }

  // Minimize only this tab. Never replace the user's saved size or remount a task.
  function sizeButton(panel, className) {
    const button = iconButton(className, "minimize", "缩小面板");
    button.onclick = () => {
      let launcher = panel.querySelector(":scope > .ia-frame-launcher");
      if (!launcher) {
        launcher = iconButton("ia-frame-launcher", "expand", "展开大互动智能体");
        panel.append(launcher);
      }
      launcher.onclick = () => {
        restore(panel);
        button.focus({ preventScroll: true });
      };
      panel.dataset.iaMinimized = "true";
      launcher.focus({ preventScroll: true });
    };
    return button;
  }

  // 状态只占一个气泡，不写入历史对话或模型上下文。
  function liveMessage(thread, text, create) {
    if (!thread || !text) return;
    let row = thread.querySelector("[data-ia-live]");
    const previous = row?.querySelector?.("[data-ia-live-text]") || row;
    if (previous?.textContent === text) return;
    const follow = thread.scrollHeight - thread.clientHeight - thread.scrollTop < 32;
    if (!row) {
      row = create ? create() : document.createElement("div");
      row.setAttribute("data-ia-live", "");
    }
    (row.querySelector?.("[data-ia-live-text]") || row).textContent = text;
    if (thread.lastElementChild !== row) thread.append(row);
    if (follow) thread.scrollTop = thread.scrollHeight;
  }

  function taskSentence(scheduler, labels, enabled, fallback = "") {
    const label = labels[scheduler?.activeTask];
    if (scheduler?.running && label) return `我正在执行「${label}」。`;
    if (enabled && scheduler?.waiting) return `我在等待。 ${scheduler.waiting}`;
    if (enabled && label && scheduler.dispatchedAt) return `我正在打开「${label}」的执行页。`;
    if (fallback) return fallback;
    return enabled ? "我在等下一项排班任务，目前没有任务在执行。" : "我在待命。当前没有开启排班的任务。";
  }

  function isDismissed(panel) {
    return panel?.dataset?.dismissed === "true";
  }

  function dismiss(panel) {
    if (panel) panel.dataset.dismissed = "true";
  }

  function restore(panel) {
    if (!panel) return false;
    const wasHidden = isDismissed(panel) || panel.dataset.iaMinimized === "true";
    delete panel.dataset.iaMinimized;
    delete panel.dataset.dismissed;
    return wasHidden;
  }

  // reopen 返回当前面板元素（可在里面重新创建）；没有面板时视为未就绪。
  function onReopen(reopen) {
    const runtime = root.chrome?.runtime;
    if (!runtime?.onMessage?.addListener) return false;
    runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type !== REOPEN_TYPE) return undefined;
      Promise.resolve()
        .then(() => reopen())
        .then((result) => sendResponse(result && typeof result === "object" && "ok" in result ? result : { ok: Boolean(result), shown: Boolean(result) }))
        .catch((error) => sendResponse({ ok: false, error: String(error?.message || error || "panel-not-ready") }));
      return true;
    });
    return true;
  }

  function docsLink(anchor, label, className = "iaf-doc-link", doc = root.document) {
    const link = doc.createElement("a");
    if (className) link.className = className;
    link.textContent = label;
    link.href = "https://x.2aran.com/theory#" + anchor;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  // 本机配置可独立读取，后台重启时无需等待消息回调。
  function modelCard(platform, options = {}) {
    const access = root.XrcModelAccess;
    const make = (tag, name, text = "") => {
      const node = root.document.createElement(tag);
      node.className = name;
      node.textContent = text;
      return node;
    };
    const card = make("section", "iaf-model-card");
    const label = make("strong", "iaf-model-label", "平台共用 Key");
    const row = make("div", "iaf-model-row");
    const field = make("input", "iaf-model-key");
    field.type = "text";
    field.readOnly = true;
    field.autocomplete = "off";
    field.spellcheck = false;
    field.placeholder = "读取中…";
    field.setAttribute("data-1p-ignore", "true");
    field.setAttribute("data-lpignore", "true");
    const action = make("button", "iaf-model-save", "修改");
    action.type = "button";
    action.disabled = true;
    const message = make("small", "iaf-model-message");
    message.setAttribute("role", "status");
    row.append(field, action);
    card.append(label, row, message, docsLink("model-invite", "模型与邀请码说明 ↗", "iaf-model-doc"));

    let current = null;
    let editing = false;
    let saving = false;
    let revision = 0;
    async function readStatus() {
      const local = await access.status(platform);
      if (local.hasSecret || (platform !== "x" && local.mode === "custom")) return local;
      // 首次安装时唤醒后台加载内置邀请码。界面不等待消息回调，
      // 写入完成后由 storage.onChanged 刷新，避免空回复卡住设置页。
      try {
        root.chrome?.runtime?.sendMessage?.({ type: access.STATUS_MESSAGE, platform })?.catch?.(() => {});
      } catch {}
      return local;
    }
    async function refresh() {
      if (editing || saving) return current;
      const id = ++revision;
      let timer;
      try {
        const state = await Promise.race([
          readStatus(),
          new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), 3000); })
        ]);
        if (id !== revision) return current;
        current = state;
        const name = platform === "x" ? "邀请码" : state.mode === "custom" ? "自定义模型 Key" : "内置模型 Key";
        label.textContent = name + (state.keyScope === "platform" ? "（本平台）" : "（平台共用）");
        field.setAttribute("aria-label", label.textContent);
        field.value = platform === "x" ? state.maskedSecret : state.maskedKey;
        field.placeholder = state.ready && state.mode === "custom" && platform !== "x" ? "无需 Key" : "未设置";
        message.textContent = platform === "x" || state.ready ? "" : state.reason;
        action.textContent = "修改";
      } catch {
        if (id !== revision) return current;
        current = null;
        field.value = "";
        field.placeholder = "读取失败";
        message.textContent = "请重试，或重新加载扩展后刷新页面。";
        action.textContent = "重试";
      } finally {
        clearTimeout(timer);
        if (id === revision) action.disabled = false;
      }
      options.onStatus?.(current);
      return current;
    }
    function lock() {
      editing = false;
      field.value = "";
      field.readOnly = true;
      field.type = "text";
      action.disabled = true;
      return refresh();
    }
    action.onclick = async () => {
      if (saving) return;
      if (!current) return refresh();
      if (!editing) {
        ++revision;
        editing = true;
        field.value = "";
        field.type = "password";
        field.readOnly = false;
        field.placeholder = "输入新 Key，留空保留原值";
        message.textContent = "";
        action.textContent = "保存";
        field.focus();
        return;
      }
      const value = field.value.trim();
      if (!value) return lock();
      saving = true;
      action.disabled = true;
      field.readOnly = true;
      try {
        await access.saveModelKey(platform, value, current);
      } catch (error) {
        field.readOnly = false;
        action.disabled = false;
        message.textContent = error.message || "保存失败，请重试";
        return;
      } finally {
        saving = false;
      }
      await lock();
    };
    field.onkeydown = (event) => {
      if (!editing || saving || event.isComposing) return;
      if (event.key === "Escape") { event.preventDefault(); void lock(); }
      if (event.key === "Enter") { event.preventDefault(); action.click(); }
    };
    const changes = root.chrome?.storage?.onChanged;
    const update = (patch, area) => {
      if (!card.isConnected) { changes.removeListener?.(update); return; }
      if (area !== "local") return;
      const shared = patch[access.SHARED_KEY];
      if (shared?.oldValue?.secret !== shared?.newValue?.secret || patch[access.AI_SETTINGS_KEY] || patch[access.OVERRIDES_KEY]) void refresh();
    };
    changes?.addListener?.(update);
    void refresh();
    return { element: card, refresh };
  }

  // 只读站长公开文案，按实际登录 ID 匹配。与可编辑的人格和上报资料分开。
  function paintAccountCopy(node, platform, getAccount, doc = root.document, verifyAccount) {
    if (!node || !doc) return;
    let account;
    try { account = typeof getAccount === "function" ? getAccount() : getAccount; } catch { account = ""; }
    const row = root.XrcInteractionAgentPool?.accountIdentity?.(platform, account);
    const key = row ? row.platform + ":" + row.handle : "";
    if (node.dataset.copyAccount === key) return;
    node.dataset.copyAccount = key;
    node.hidden = !row;
    node.replaceChildren();
    if (!row) return;
    const title = doc.createElement("strong");
    title.textContent = row.name;
    const bio = doc.createElement("p");
    bio.textContent = row.bio;
    const actions = doc.createElement("div");
    const status = doc.createElement("small");
    status.setAttribute("role", "status");
    status.textContent = row.keepName ? "沿用原名 · 仅供复制" : "仅供复制，不会修改平台资料";
    for (const [label, text] of [["昵称", row.name], ["简介", row.bio]]) {
      const button = doc.createElement("button");
      button.type = "button";
      button.textContent = "复制" + label;
      button.onclick = async () => {
        if (node.dataset.copyAccount !== key) return;
        // 账号可能已在两次面板刷新之间改变，旧按钮不能写入剪贴板。
        if (verifyAccount) {
          try { if (!await verifyAccount()) return; } catch { return; }
          if (node.dataset.copyAccount !== key) return;
        }
        paintAccountCopy(node, platform, getAccount, doc, verifyAccount);
        if (node.dataset.copyAccount !== key) return;
        try {
          await root.navigator.clipboard.writeText(text);
          status.textContent = label + "已复制";
        } catch {
          status.textContent = "请选中上方文字手动复制";
        }
      };
      actions.append(button);
    }
    node.append(title, bio, actions, status);
  }

  function profileCard(platform, options = {}) {
    const profile = root.XrcPlatformProfile;
    const doc = options.document || root.document || (typeof document !== "undefined" ? document : null);
    if (!profile || !doc) return null;
    const make = (tag, name = "", text = "") => {
      const node = doc.createElement(tag);
      if (name) node.className = name;
      if (text) node.textContent = text;
      return node;
    };
    const card = make("section", "iaf-profile-card");
    card.setAttribute("aria-label", "角色、人格与记忆");
    const head = make("div", "iaf-profile-head");
    head.append(make("strong", "iaf-profile-title", "角色、人格与记忆"));
    const accountLabel = make("small", "iaf-profile-account", "未登录");
    head.append(accountLabel);
    card.append(head, docsLink("agent-persona-memory", "角色、人格与记忆说明 ↗", "iaf-profile-doc", doc));

    const copy = make("div", "iaf-account-copy");
    copy.hidden = true;
    card.append(copy);
    const fold = make("details", "iaf-profile-fold");
    const summary = make("summary", "iaf-profile-summary");
    summary.append(make("span", "", "编辑人格"));
    const statePill = make("span", "iaf-profile-state", "未设置");
    summary.append(statePill);
    fold.append(summary);
    const fieldsWrap = make("div", "iaf-profile-fields");
    const fields = {};
    for (const [field, label] of [
      ["role", "角色 / 账号定位"],
      ["goal", "当前目标"],
      ["tone", "说话方式"]
    ]) {
      const labelNode = make("label");
      labelNode.append(make("span", "", label));
      const input = make("textarea", "iaf-profile-input");
      input.rows = 2;
      input.maxLength = profile.PERSONA_LIMITS[field];
      input.oninput = () => {
        dirty = true;
        paintState();
      };
      fields[field] = input;
      labelNode.append(input);
      fieldsWrap.append(labelNode);
    }
    const actions = make("div", "iaf-profile-actions");
    const note = make("small", "iaf-profile-note", "");
    note.setAttribute("role", "status");
    const save = make("button", "iaf-profile-save", "保存人格");
    save.type = "button";
    actions.append(note, save);
    fold.append(fieldsWrap, actions);
    card.append(fold);

    const memory = make("div", "iaf-profile-memory");
    const memoryHead = make("div", "iaf-profile-memory-head");
    memoryHead.append(make("strong", "", "记忆"));
    const memoryCount = make("small", "iaf-profile-memory-count", "0/" + profile.MAX_MEMORY);
    memoryHead.append(memoryCount);
    const memoryList = make("ul", "iaf-profile-memory-list");
    const add = make("div", "iaf-profile-memory-add");
    const typeSelect = make("select", "iaf-profile-memory-type");
    typeSelect.setAttribute("aria-label", "记忆类型");
    for (const [value, label] of Object.entries(profile.MEMORY_TYPES)) {
      const option = make("option", "", label);
      option.value = value;
      typeSelect.append(option);
    }
    const memoryInput = make("input", "iaf-profile-memory-input");
    memoryInput.type = "text";
    memoryInput.maxLength = profile.MEMORY_TEXT;
    memoryInput.placeholder = "例如：这个号主要写技术实践";
    memoryInput.setAttribute("aria-label", "记住的内容");
    const addButton = make("button", "iaf-profile-add", "记住");
    addButton.type = "button";
    add.append(typeSelect, memoryInput, addButton);
    memory.append(memoryHead, memoryList, add);
    card.append(memory);

    let account = "";
    let current = null;
    let dirty = false;
    let saving = false;
    let revision = 0;

    const setNote = (text, error = false) => {
      note.textContent = text || "";
      note.dataset.error = error ? "true" : "false";
    };
    const fieldValues = () => ({
      role: fields.role.value,
      goal: fields.goal.value,
      tone: fields.tone.value
    });
    const paintState = () => {
      const filled = ["role", "goal", "tone"].filter((field) => fields[field].value.trim()).length;
      statePill.textContent = filled ? `已填 ${filled}/3` : "未设置";
      const memorySize = current?.memory?.length || 0;
      memoryCount.textContent = `${memorySize}/${profile.MAX_MEMORY}`;
      const disabled = !account || saving;
      for (const input of Object.values(fields)) input.disabled = disabled;
      save.disabled = disabled;
      typeSelect.disabled = disabled || memorySize >= profile.MAX_MEMORY;
      memoryInput.disabled = disabled || memorySize >= profile.MAX_MEMORY;
      addButton.disabled = disabled || memorySize >= profile.MAX_MEMORY;
    };
    const paintMemory = () => {
      const items = [];
      if (!account) {
        items.push(make("li", "iaf-profile-empty", "登录后按当前账号保存。"));
      } else if (!current?.memory?.length) {
        items.push(make("li", "iaf-profile-empty", "还没有记忆。写一句想让它长期记住的事。"));
      } else {
        for (const item of current.memory) {
          const row = make("li", "iaf-profile-memory-item");
          row.append(make("span", "iaf-profile-memory-tag", profile.MEMORY_TYPES[item.type] || profile.MEMORY_TYPES.account));
          row.append(make("span", "iaf-profile-memory-text", item.text));
          const remove = make("button", "iaf-profile-forget", "忘掉");
          remove.type = "button";
          remove.dataset.profileMemory = item.id;
          remove.onclick = () => removeMemory(item.id);
          row.append(remove);
          items.push(row);
        }
      }
      memoryList.replaceChildren(...items);
    };
    const paintFields = () => {
      const persona = current?.persona || { role: "", goal: "", tone: "" };
      for (const [field, input] of Object.entries(fields)) input.value = persona[field] || "";
      dirty = false;
    };
    const paintAccount = () => {
      const label = account ? (options.getAccountLabel?.() || `@${account}`) : "未登录";
      accountLabel.textContent = label;
      paintState();
      paintMemory();
    };

    async function loadInto(forceFields = false) {
      if (!card.isConnected) return current;
      paintAccountCopy(copy, platform, options.getCopyAccount || options.getAccount, doc, options.verifyCopyAccount);
      if (saving) return current;
      const nextAccount = profile.accountKey(options.getAccount?.());
      const id = ++revision;
      if (nextAccount !== account) {
        account = nextAccount;
        dirty = false;
        setNote("");
      }
      if (!account) {
        current = null;
        paintFields();
        paintAccount();
        return current;
      }
      try {
        const store = await profile.loadProfiles();
        if (id !== revision || saving) return current;
        const displayName = options.getDisplayName?.() || options.getAccountLabel?.() || "";
        const seeded = profile.seedDefault?.(store, platform, account, displayName);
        if (seeded) await profile.saveProfiles(store);
        if (id !== revision || saving) return current;
        current = profile.profileOf(store, platform, account, displayName);
        if (forceFields || !dirty) paintFields();
        paintAccount();
        if (seeded) setNote("已填入默认人格，可按当前账号修改。");
      } catch {
        if (id !== revision) return current;
        paintAccount();
        setNote("读取人格与记忆失败，请稍后重试。", true);
      }
      return current;
    }

    save.onclick = async () => {
      if (saving || !account) return;
      saving = true;
      paintState();
      try {
        const store = await profile.loadProfiles();
        const result = profile.savePersona(store, platform, account, fieldValues());
        if (!result.ok) { setNote(result.error || "保存失败", true); return; }
        await profile.saveProfiles(store);
        current = profile.profileOf(store, platform, account);
        dirty = false;
        paintFields();
        setNote(`已保存，只用于当前${profile.PLATFORM_LABELS[platform] || "平台"}账号。`);
      } catch {
        setNote("保存失败，请重试。", true);
      } finally {
        saving = false;
        paintState();
      }
    };

    addButton.onclick = () => addMemory();
    memoryInput.onkeydown = (event) => {
      if (event.isComposing || event.key !== "Enter") return;
      event.preventDefault();
      addMemory();
    };
    async function addMemory() {
      if (saving || !account) return;
      const text = memoryInput.value.trim();
      if (!text) { setNote("先写一句要记住的事。", true); return; }
      saving = true;
      paintState();
      try {
        const store = await profile.loadProfiles();
        const result = profile.addMemory(store, platform, account, { type: typeSelect.value, text });
        if (!result.ok) { setNote(result.error || "保存失败", true); return; }
        await profile.saveProfiles(store);
        current = profile.profileOf(store, platform, account);
        memoryInput.value = "";
        setNote(result.duplicate ? "已经记着这一条。" : "已记住，只用于当前账号。");
        paintAccount();
      } catch {
        setNote("保存失败，请重试。", true);
      } finally {
        saving = false;
        paintState();
      }
    }
    async function removeMemory(id) {
      if (saving || !account) return;
      saving = true;
      paintState();
      try {
        const store = await profile.loadProfiles();
        const result = profile.forgetMemory(store, platform, account, id);
        if (!result.ok) { setNote(result.error || "删除失败", true); return; }
        await profile.saveProfiles(store);
        current = profile.profileOf(store, platform, account);
        setNote("已忘掉这条记忆。");
        paintAccount();
      } catch {
        setNote("删除失败，请重试。", true);
      } finally {
        saving = false;
        paintState();
      }
    }

    const refresh = () => loadInto(false);
    void refresh();
    return { element: card, refresh };
  }

  const TABS = [["对话", "chat", "thread"], ["看板", "board", "board"], ["我的", "mine", "persona"]];
  function navigation(prefix, label, onChange) {
    const tabs = document.createElement("nav");
    tabs.className = prefix + "-bottom-nav";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", label + "工作区视图");
    for (const [text, view] of TABS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = prefix + "-view-tab";
      button.textContent = text;
      button.dataset[prefix + "View"] = view;
      button.setAttribute("role", "tab");
      button.onclick = () => onChange(view);
      tabs.append(button);
    }
    return tabs;
  }

  function chat(view, placeholder, onSubmit, hint) {
    view.classList.add("ia-chat");
    const thread = document.createElement("div");
    thread.className = "ia-chat-log";
    thread.setAttribute("role", "log");
    thread.setAttribute("aria-label", "对话记录");
    const chips = document.createElement("div");
    chips.className = "ia-chat-actions";
    const composer = document.createElement("div");
    composer.className = "ia-chat-compose";
    const input = document.createElement("textarea");
    input.rows = 2;
    input.placeholder = placeholder;
    input.setAttribute("aria-label", "输入消息");
    const send = document.createElement("button");
    send.type = "button";
    send.textContent = "发送";
    const submit = () => {
      const value = input.value;
      if (!value.trim()) return;
      input.value = "";
      return onSubmit(value);
    };
    send.onclick = submit;
    input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      submit();
    });
    composer.append(input, send);
    if (hint) view.append(hint);
    view.append(thread, chips, composer);
    return { thread, chips, input, send };
  }

  // 各平台共用的运行动态：只记任务状态变化，不写进对话历史，也不进模型上下文。
  const ACTIVITY_PREFIX = "iaActivityV1:";
  const ACTIVITY_MAX = 60;
  const ACTIVITY_STATES = new Set(["running", "waiting", "ok", "paused", "failed", "unknown"]);

  function copyActivityEntry(entry) {
    const text = String(entry?.text || "").trim();
    if (!text) return null;
    const at = Number(entry?.at) || Date.now();
    return {
      id: String(entry?.id || `a-${at.toString(36)}`),
      at,
      since: Number(entry?.since) || at,
      key: String(entry?.key || ""),
      state: ACTIVITY_STATES.has(entry?.state) ? entry.state : "unknown",
      task: String(entry?.task || "").slice(0, 40),
      text: text.slice(0, 280),
      updates: Math.max(1, Number(entry?.updates) || 1)
    };
  }

  function normalizeActivity(value) {
    const entries = (Array.isArray(value?.entries) ? value.entries : Array.isArray(value) ? value : [])
      .map(copyActivityEntry)
      .filter(Boolean)
      .sort((left, right) => left.at - right.at)
      .slice(-ACTIVITY_MAX);
    return { seenAt: Math.max(0, Number(value?.seenAt) || 0), entries };
  }

  function activityStamp(value, now = Date.now()) {
    const date = new Date(Number(value) || now);
    const today = new Date(now);
    const pad = part => String(part).padStart(2, "0");
    const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate()
      ? time : `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`;
  }

  function createActivity(panel, platform, options = {}) {
    const doc = options.document || root.document || (typeof document !== "undefined" ? document : null);
    if (!panel || !doc) return null;
    const key = ACTIVITY_PREFIX + String(platform || "platform");
    const storage = options.storage || root.chrome?.storage?.local || null;
    const now = typeof options.now === "function" ? options.now : () => Date.now();
    const make = (tag, name = "", text = "") => {
      const node = doc.createElement(tag);
      if (name) node.className = name;
      if (text) node.textContent = text;
      return node;
    };
    const button = iconButton(options.buttonClass || "", "bell", "运行动态");
    button.classList?.add?.("ia-activity-bell");
    const badge = make("span", "ia-activity-badge", "");
    badge.hidden = true;
    button.append(badge);
    const drawer = make("section", "ia-activity-drawer");
    drawer.setAttribute("data-ia-activity-drawer", "");
    drawer.setAttribute("aria-label", "运行动态");
    drawer.hidden = true;
    const head = make("div", "ia-activity-head");
    const title = make("div", "ia-activity-title");
    const count = make("small", "ia-activity-count", "");
    title.append(make("strong", "", "运行动态"), count);
    const clear = make("button", "ia-activity-button", "清空");
    clear.type = "button";
    const close = make("button", "ia-activity-button", "×");
    close.type = "button";
    close.setAttribute("aria-label", "关闭动态");
    head.append(title, clear, close);
    const list = make("ol", "ia-activity-list");
    list.setAttribute("data-ia-activity-list", "");
    drawer.append(head, list);
    if (options.mount !== false) panel.append(drawer);

    let state = normalizeActivity(null);
    let queue = Promise.resolve();
    const serial = work => {
      const next = queue.then(work);
      queue = next.catch(() => {});
      return next;
    };
    async function read() {
      if (!storage?.get) return normalizeActivity(null);
      try {
        const stored = await storage.get(key);
        return normalizeActivity(stored?.[key]);
      } catch { return normalizeActivity(null); }
    }
    function paint() {
      const unread = state.entries.filter(entry => (Number(entry.since) || entry.at) > state.seenAt).length;
      badge.textContent = unread > 99 ? "99+" : String(unread || "");
      badge.hidden = !unread;
      const label = unread ? `运行动态（${unread} 条未读）` : "运行动态";
      button.title = label;
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-expanded", String(!drawer.hidden));
      count.textContent = state.entries.length ? `${state.entries.length} 条` : "";
      while (list.firstChild) list.removeChild(list.firstChild);
      const entries = [...state.entries].reverse();
      if (!entries.length) {
        list.append(make("li", "ia-activity-empty", "任务开始、暂停、切换或完成时会记在这里。"));
        return;
      }
      for (const entry of entries) {
        const fresh = (Number(entry.since) || entry.at) > state.seenAt;
        const item = make("li", `ia-activity-item is-${entry.state}${fresh ? " is-unread" : ""}`);
        const copy = make("div", "ia-activity-copy");
        copy.append(make("p", "ia-activity-text", entry.text));
        let meta = activityStamp(entry.at, now());
        if (entry.updates > 1) meta += ` · 自 ${activityStamp(entry.since, now())} 更新 ${entry.updates} 次`;
        copy.append(make("small", "ia-activity-meta", meta));
        item.append(make("i", "ia-activity-dot"), copy);
        list.append(item);
      }
    }
    async function save(next) {
      state = normalizeActivity(next);
      if (storage?.set) {
        try { await storage.set({ [key]: state }); } catch { /* 存储失败时保留当前视图 */ }
      }
      paint();
    }
    function refresh() {
      return serial(async () => {
        state = await read();
        paint();
        return state;
      });
    }
    function note(input) {
      const text = String(input?.text || "").trim().slice(0, 280);
      if (!text) return Promise.resolve(false);
      return serial(async () => {
        const current = await read();
        const at = Number(input?.at) || now();
        const stateName = ACTIVITY_STATES.has(input?.state) ? input.state : "unknown";
        const task = String(input?.task || "").slice(0, 40);
        const entryKey = String(input?.key || "");
        const entries = current.entries;
        const last = entries[entries.length - 1];
        if (last && entryKey && last.key === entryKey) {
          if (last.text === text && last.state === stateName && last.task === task) {
            state = current;
            paint();
            return false;
          }
          last.text = text;
          last.at = at;
          last.state = stateName;
          last.task = task;
          last.updates = Math.max(1, Number(last.updates) || 1) + 1;
        } else {
          entries.push({
            id: String(input?.id || `a-${at.toString(36)}-${Math.random().toString(36).slice(2, 5)}`),
            at,
            since: at,
            key: entryKey,
            state: stateName,
            task,
            text,
            updates: 1
          });
        }
        await save({ seenAt: Number(current.seenAt) || 0, entries: entries.slice(-ACTIVITY_MAX) });
        return true;
      });
    }
    async function setOpen(value) {
      const open = value === undefined ? drawer.hidden : Boolean(value);
      if (!open) {
        drawer.hidden = true;
        paint();
        return false;
      }
      drawer.hidden = false;
      const fresh = state.entries.some(entry => (Number(entry.since) || entry.at) > state.seenAt);
      if (fresh) await save({ ...state, seenAt: now() });
      else paint();
      return true;
    }
    async function clearActivity() {
      await save({ seenAt: now(), entries: [] });
    }
    button.onclick = event => {
      if (event?.isTrusted === false) return;
      void serial(() => setOpen(drawer.hidden));
    };
    clear.onclick = event => {
      if (event?.isTrusted === false) return;
      void clearActivity();
    };
    close.onclick = event => {
      if (event?.isTrusted === false) return;
      void setOpen(false);
    };
    drawer.addEventListener("keydown", event => {
      if (event.key === "Escape") void setOpen(false);
    });
    root.chrome?.storage?.onChanged?.addListener?.((changes, area) => {
      if (area !== "local" || !changes?.[key]) return;
      state = normalizeActivity(changes[key].newValue);
      paint();
    });
    paint();
    const ready = refresh();
    return { button, element: drawer, ready, note, refresh, open: value => setOpen(value), close: () => setOpen(false), clear: clearActivity, get entries() { return state.entries.slice(); } };
  }

  // 人工确认请求统一作为对话里的确认卡，不用浏览器原生弹窗，也不占看板。
  function chatConfirm(thread, options = {}) {
    if (!thread) return null;
    const doc = options.document || thread.ownerDocument || root.document || (typeof document !== "undefined" ? document : null);
    if (!doc) return null;
    const make = (tag, name = "", text = "") => {
      const node = doc.createElement(tag);
      if (name) node.className = name;
      if (text) node.textContent = text;
      return node;
    };
    const title = String(options.title || "需要你确认");
    const card = make("div", "ia-chat-confirm");
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title);
    const head = make("div", "ia-chat-confirm-head");
    head.append(make("strong", "", title));
    card.append(head);
    if (options.text) card.append(make("p", "ia-chat-confirm-text", options.text));
    const actions = make("div", "ia-chat-confirm-actions");
    const okButton = make("button", "ia-chat-confirm-ok", options.confirmLabel || "确认");
    okButton.type = "button";
    const cancelButton = make("button", "ia-chat-confirm-cancel", options.cancelLabel || "先不");
    cancelButton.type = "button";
    actions.append(okButton, cancelButton);
    const stateLine = make("p", "ia-chat-confirm-state", "");
    stateLine.hidden = true;
    card.append(actions, stateLine);
    let busy = false;
    const finish = (message, resolved = true) => {
      if (resolved) card.classList?.add?.("is-resolved");
      actions.hidden = resolved;
      stateLine.hidden = !message;
      stateLine.textContent = message || "";
    };
    const fail = (message) => {
      busy = false;
      okButton.disabled = cancelButton.disabled = false;
      stateLine.hidden = false;
      stateLine.textContent = message || "操作失败，请重试";
    };
    const runConfirm = async () => {
      if (busy) return;
      busy = true;
      okButton.disabled = cancelButton.disabled = true;
      try {
        const result = await options.onConfirm?.();
        if (result?.error) { fail(result.error); return; }
        finish(result?.message || "已确认。");
        options.onSettled?.(result);
      } catch (error) {
        fail(error?.message || "操作失败，请重试");
      }
    };
    const runCancel = async () => {
      if (busy) return;
      busy = true;
      okButton.disabled = cancelButton.disabled = true;
      try { await options.onCancel?.(); }
      catch (error) { fail(error?.message || "取消失败"); return; }
      finish("已取消。");
      options.onSettled?.({ canceled: true });
    };
    okButton.onclick = event => {
      if (event?.isTrusted === false) return;
      return runConfirm();
    };
    cancelButton.onclick = event => {
      if (event?.isTrusted === false) return;
      return runCancel();
    };
    thread.append(card);
    if (typeof thread.scrollTop === "number" && typeof thread.scrollHeight === "number") thread.scrollTop = thread.scrollHeight;
    return { element: card, confirm: okButton, cancel: cancelButton, auto: runConfirm, skip: runCancel };
  }

  const api = { createActivity, chatConfirm, FRAME_KEY, FRAME_DEFAULT, FRAME_MIN, clampFrame, applyFrame, bindFrame, TABS, sizeButton, liveMessage, taskSentence, chat, navigation, REOPEN_TYPE, ICONS, iconButton, isDismissed, dismiss, restore, onReopen, docsLink, modelCard, profileCard, paintAccountCopy };
  root.XrcPanelShell = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
