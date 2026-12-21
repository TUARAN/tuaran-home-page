// 多平台面板共用外壳：头部图标、关闭与工具栏重新打开。
// 任务卡和平台专属内容各自实现；这里只放四个平台都要一致的部分。
(function initPanelShell(root) {
  "use strict";

  const REOPEN_TYPE = "xrc-panel-reopen";
  const SVG_ATTRS = 'viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  const ICONS = {
    settings: `<svg ${SVG_ATTRS}><path d="M6.5 1.7h3l.4 1.6c.3.1.7.3 1 .5l1.5-.6 1.5 1.5-.6 1.5c.2.3.4.7.5 1l1.6.4v3l-1.6.4c-.1.3-.3.7-.5 1l.6 1.5-1.5 1.5-1.5-.6c-.3.2-.7.4-1 .5l-.4 1.6h-3l-.4-1.6a4 4 0 0 1-1-.5l-1.5.6-1.5-1.5.6-1.5a4 4 0 0 1-.5-1l-1.6-.4v-3l1.6-.4c.1-.3.3-.7.5-1l-.6-1.5 1.5-1.5 1.5.6c.3-.2.7-.4 1-.5z"/><circle cx="8" cy="8" r="1.7"/></svg>`,
    collapse: `<svg ${SVG_ATTRS}><path d="M3.5 8h9"/></svg>`,
    expand: `<svg ${SVG_ATTRS}><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/></svg>`,
    close: `<svg ${SVG_ATTRS}><path d="m4 4 8 8M12 4l-8 8"/></svg>`
  };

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

  function isDismissed(panel) {
    return panel?.dataset?.dismissed === "true";
  }

  function dismiss(panel) {
    if (panel) panel.dataset.dismissed = "true";
  }

  function restore(panel) {
    if (!panel) return false;
    const wasHidden = isDismissed(panel);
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

  // 模型与邀请码卡：默认跟随统一设置（四个平台共用一个邀请码和一套模型），
  // 需要时切到「本平台单独设置」，只填和统一设置不同的项，留空沿用统一值。
  // options.saveSecret(value)：跟随统一设置时保存邀请码的函数（各平台回执模块的 saveSecret）。
  // options.secretField：卡里是否带邀请码输入框（面板别处已有邀请码框时传 false）。
  function modelCard(platform, options = {}) {
    const runtime = root.chrome?.runtime;
    const doc = root.document;
    const make = (tag, className, text) => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const input = (type, placeholder) => {
      const node = make("input");
      node.type = type;
      node.placeholder = placeholder;
      node.autocomplete = "off";
      node.spellcheck = false;
      node.setAttribute("data-1p-ignore", "true");
      node.setAttribute("data-lpignore", "true");
      return node;
    };
    const send = (message) => new Promise((resolve) => {
      if (!runtime?.sendMessage) { resolve({ ok: false, error: "扩展已更新，请刷新页面" }); return; }
      try {
        runtime.sendMessage(message, (response) => resolve(runtime.lastError ? { ok: false, error: runtime.lastError.message } : (response || { ok: false })));
      } catch (error) {
        resolve({ ok: false, error: error?.message || "扩展已更新，请刷新页面" });
      }
    });

    const card = make("section", "iaf-model-card");
    card.dataset.platform = platform;
    const head = make("div", "iaf-model-head");
    const title = make("strong", "", "模型与邀请码");
    const pill = make("span", "iaf-model-pill", "读取中");
    head.append(title, pill);
    const modes = make("div", "iaf-model-modes");
    modes.setAttribute("role", "radiogroup");
    const shareButton = make("button", "", "跟随统一设置");
    const ownButton = make("button", "", "本平台单独设置");
    for (const button of [shareButton, ownButton]) { button.type = "button"; button.setAttribute("role", "radio"); modes.append(button); }
    const note = make("p", "iaf-model-note");
    const secretInput = input("password", "社区邀请码");
    const own = make("div", "iaf-model-own");
    const modelSelect = make("select");
    for (const [value, label] of [["inherit", "模型跟随统一设置"], ["default", "默认模型（2aran 代理）"], ["custom", "自定义模型"]]) {
      const option = make("option", "", label);
      option.value = value;
      modelSelect.append(option);
    }
    const custom = make("div", "iaf-model-custom");
    const baseInput = input("url", "接口地址，留空沿用统一设置");
    const nameInput = input("text", "模型名，留空沿用统一设置");
    const keyInput = input("password", "接口密钥，留空沿用统一设置");
    custom.append(baseInput, nameInput, keyInput);
    own.append(modelSelect, custom);
    const save = make("button", "iaf-model-save", "保存");
    save.type = "button";
    const message = make("small", "iaf-model-message");
    const details = make("details", "iaf-model-settings");
    const summary = make("summary", "iaf-model-summary", "模型读取中…");
    details.append(summary, head, modes, note);
    if (options.secretField !== false) details.append(secretInput);
    details.append(own, save, message);
    card.append(details);

    let state = null;
    let draftOwn = false;
    function paint() {
      const ownMode = draftOwn;
      shareButton.setAttribute("aria-checked", String(!ownMode));
      ownButton.setAttribute("aria-checked", String(ownMode));
      shareButton.classList.toggle("is-active", !ownMode);
      ownButton.classList.toggle("is-active", ownMode);
      own.hidden = !ownMode;
      custom.hidden = modelSelect.value !== "custom";
      const ready = state?.ready === true;
      const label = state?.mode === "custom" ? "自定义模型" : "内置模型";
      summary.textContent = ready
        ? `${label} · ${state.maskedKey ? "Key " + state.maskedKey : "无需 Key"}`
        : state ? state.reason || "模型未就绪" : "模型读取中…";
      pill.textContent = state ? (ready ? "就绪" : "未就绪") : "读取中";
      pill.dataset.ready = String(ready);
      const override = state?.override || {};
      if (ownMode) {
        note.textContent = "只对本平台生效。邀请码、接口地址等留空的项沿用统一设置。";
        secretInput.placeholder = override.hasSecret ? "本平台邀请码已设置，输入新值可替换" : "本平台邀请码，留空沿用统一邀请码";
      } else {
        note.textContent = `四个平台共用一个邀请码和一套模型，在任一平台改一次即可。${state ? `当前：${state.ready ? `${state.label}就绪` : state.reason || "未就绪"}` : ""}`;
        secretInput.placeholder = state?.hasSecret ? "统一邀请码已设置，输入新值可替换" : "社区邀请码（四个平台共用）";
      }
    }

    async function refresh() {
      const result = await send({ type: "xrc-model-status", platform });
      state = result && "ready" in result ? result : { ready: false, reason: "模型状态读取失败" };
      const override = state?.override || {};
      draftOwn = override.enabled === true;
      modelSelect.value = override.modelMode || "inherit";
      baseInput.value = override.customBaseUrl || "";
      nameInput.value = override.customModel || "";
      keyInput.value = "";
      keyInput.placeholder = override.hasApiKey ? "接口密钥已设置，输入新值可替换" : "接口密钥，留空沿用统一设置";
      paint();
      options.onStatus?.(state);
      return state;
    }

    shareButton.onclick = () => { draftOwn = false; paint(); };
    ownButton.onclick = () => { draftOwn = true; paint(); };
    modelSelect.onchange = paint;
    save.onclick = async () => {
      save.disabled = true;
      message.textContent = "";
      try {
        const secret = secretInput.value.trim();
        let result;
        if (draftOwn) {
          result = await send({
            type: "xrc-model-override",
            platform,
            patch: { enabled: true, secret, modelMode: modelSelect.value, customBaseUrl: baseInput.value, customModel: nameInput.value, customApiKey: keyInput.value }
          });
        } else {
          result = await send({ type: "xrc-model-override", platform, patch: { enabled: false } });
          if (secret && options.saveSecret) await options.saveSecret(secret);
        }
        if (result?.error) throw new Error(result.error);
        secretInput.value = "";
        await refresh();
        if (state?.ready) details.open = false;
        message.textContent = state?.ready ? "已保存，模型就绪" : `已保存；${state?.reason || "模型仍未就绪"}`;
      } catch (error) {
        message.textContent = error?.message || "保存失败";
      } finally {
        save.disabled = false;
      }
    };

    paint();
    refresh();
    return { element: card, refresh };
  }

  const api = { REOPEN_TYPE, ICONS, iconButton, isDismissed, dismiss, restore, onReopen, modelCard };
  root.XrcPanelShell = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
