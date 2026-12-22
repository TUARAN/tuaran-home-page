(() => {
  "use strict";
  if (location.origin !== "https://juejin.cn") return;
  const core = globalThis.JuejinInteractionCore;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const text = node => node?.textContent?.trim() || "";
  const send = (step, data = {}) => chrome.runtime.sendMessage({ type: "jjia-feed", step, ...data });
  let busy = false;

  async function until(read, timeout = 8000) {
    const end = Date.now() + timeout;
    do {
      const found = read();
      if (found) return found;
      await wait(300);
    } while (Date.now() < end);
    return null;
  }

  async function currentUser() {
    const response = await fetch("https://api.juejin.cn/user_api/v1/user/get?aid=2608&not_self=0", {
      credentials: "include", cache: "no-store", signal: AbortSignal.timeout(7000)
    });
    const result = await response.json();
    const id = result?.data?.user_id;
    if (!response.ok || result.err_no !== 0 || !/^[1-9]\d+$/.test(id)) throw new Error("无法确认掘金登录账号");
    return String(id);
  }

  function candidates(spec) {
    const pin = spec.kind === "pin";
    const selector = pin ? ".pin-list [data-pin-id]" : ".entry-list .entry[data-entry-id]";
    const items = [];
    for (const node of document.querySelectorAll(selector)) {
      if (!core.isVisibleElement(node) || node.closest(".advertisement,.ad-entry,[data-ad-id]")) continue;
      const id = pin ? node.dataset.pinId : node.dataset.entryId;
      const title = node.querySelector(pin ? ".pin-content-row" : ".title-row a.title");
      if (!text(title) || !/^\d+$/.test(id)) continue;
      if (!pin && new URL(title.href, location.href).href.split(/[?#]/)[0] !== "https://juejin.cn/post/" + id) continue;
      const user = node.querySelector(pin ? '.pin-header a[href*="/user/"]' : 'a.user-message[href*="/user/"]');
      const author = user?.href.match(/\/user\/(\d+)/)?.[1];
      const like = node.querySelector(pin ? ".pin-action-row .like-action" : ".action-list .item.like");
      if (!author || (spec.action === "like" && !core.isVisibleElement(like))) continue;
      items.push({ id, author, liked: !!like?.classList.contains("active"), like });
    }
    return items;
  }

  function preview(body, comment) {
    return new Promise(resolve => {
      const dialog = document.createElement("dialog");
      dialog.className = "jjia-comment-preview";
      const append = (tag, label) => {
        const node = document.createElement(tag);
        node.textContent = label;
        dialog.append(node);
        return node;
      };
      append("strong", "确认掘金评论");
      append("small", body.slice(0, 110));
      append("p", comment);
      const countdown = append("small", "10 秒后自动发送");
      const cancel = append("button", "跳过");
      const submit = append("button", "确认发送");
      let timer, settled = false;
      function finish(accepted) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (dialog.open) dialog.close();
        dialog.remove();
        resolve(accepted);
      }
      dialog.onclose = dialog.oncancel = () => finish(false);
      cancel.onclick = () => finish(false);
      submit.onclick = event => { if (event.isTrusted) finish(true); };
      document.body.append(dialog);
      dialog.showModal();
      const deadline = Date.now() + 10000;
      function tick() {
        if (settled) return;
        if (!dialog.open || !dialog.isConnected) return finish(false);
        const remaining = deadline - Date.now();
        if (remaining <= 0) return finish(true);
        countdown.textContent = Math.ceil(remaining / 1000) + " 秒后自动发送";
        timer = setTimeout(tick, Math.min(1000, remaining));
      }
      tick();
    });
  }

  function hasComment(account, expected) {
    return Array.from(document.querySelectorAll(".comment-item")).some(item =>
      item.querySelector('a[href*="/user/"]')?.href.match(/\/user\/(\d+)/)?.[1] === account &&
      (!expected || text(item.querySelector(".comment-content .content")) === expected));
  }

  async function prepareComment(spec, run) {
    const selector = spec.kind === "post" ? "article .article-viewer, article.markdown-body"
      : '.pin-view-detail [data-pin-id="' + run.target + '"] .pin-content-row';
    const body = await until(() => {
      const article = document.querySelector(selector);
      // Rendered text excludes embedded CSS and scripts from both prompt and preview.
      return article?.innerText?.trim() || "";
    });
    if (!body || body.length < 12 || hasComment(run.account)) throw new Error("正文不足或已有评论");
    document.querySelector(".comment-list-root, .comment-wrapper, #comment")?.scrollIntoView({ block: "center" });
    const form = await until(() => document.querySelector(".comment-form:not(.reply)"));
    const editor = form?.querySelector('.rich-input[contenteditable="true"]');
    if (!editor || text(editor)) throw new Error("评论框不可用或已有草稿");
    const draft = await send("draft", { token: run.token, text: body });
    if (!draft?.ok) throw new Error(draft?.error || "评论生成失败");
    if (!await preview(body, draft.comment)) throw new Error("已跳过本轮评论");
    if (location.pathname !== "/" + spec.kind + "/" + run.target || !editor.isConnected || text(editor) || hasComment(run.account)) throw new Error("评论区已变化");
    editor.focus();
    editor.textContent = draft.comment;
    editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: draft.comment }));
    const button = await until(() => form.querySelector("button.submit-btn:not(:disabled):not(.disabled)"), 2000);
    if (!button) throw new Error("发送按钮不可用，已保留草稿");
    return {
      valid: () => location.pathname === "/" + spec.kind + "/" + run.target && editor.isConnected && button.isConnected && core.isVisibleElement(button) && text(editor) === draft.comment && !hasComment(run.account),
      click: () => button.click(),
      verify: () => hasComment(run.account, draft.comment)
    };
  }

  async function execute(run) {
    const spec = core.feedTask(run.task);
    const token = run.token;
    let confirmed = false, submitted = false, leaving = false, note = "";
    let account = run.account, target = run.target;
    try {
      const user = await currentUser();
      if (account && account !== user) throw new Error("登录账号已变更");
      account = user;
      let action;
      if (run.phase === "list") {
        const rows = await until(() => {
          const list = candidates(spec);
          return list.length && list;
        });
        if (!rows) throw new Error("没有可识别的首页内容");
        const choice = await send("select", { token, account, candidates: rows.map(({ id, author, liked }) => ({ id, author, liked })) });
        if (!choice?.ok) throw new Error(choice?.error || "本轮没有可用目标");
        target = choice.target;
        if (spec.action === "comment") {
          location.assign("/" + spec.kind + "/" + target + "#comment");
          leaving = true;
          return;
        }
        const { like } = rows.find(item => item.id === target);
        action = {
          valid: () => candidates(spec).some(item => item.id === target && item.like === like && !item.liked),
          click: () => like.click(),
          verify: () => candidates(spec).some(item => item.id === target && item.liked)
        };
      } else {
        action = await prepareComment(spec, run);
      }
      if (account !== await currentUser() || !action.valid()) throw new Error("账号或目标变化，已跳过");
      const reserved = await send("reserve", { token, target, account });
      if (!reserved?.ok || !action.valid()) throw new Error("任务已暂停、超时或目标已变化");
      submitted = true;
      action.click();
      confirmed = Boolean(await until(action.verify));
      if (confirmed && spec.action === "like") {
        await wait(1000);
        confirmed = action.verify();
      }
    } catch (error) {
      note = error.message || "本轮未完成";
    } finally {
      if (!leaving) {
        const result = await send("finish", { token, confirmed, note });
        if (result?.ok && submitted) {
          globalThis.JuejinCommunityReceipt.report({
            task: spec.receipt, targetId: target, accountHandle: account,
            result: confirmed ? "success" : "failed", errorCode: confirmed ? "" : "unconfirmed"
          });
        }
      }
    }
  }

  async function resume() {
    if (busy) return;
    busy = true;
    try {
      const result = await send("start");
      if (result?.ok) await execute(result.run);
    } catch (error) {
      console.warn("掘金首页任务未完成", error.message);
    } finally { busy = false; }
  }
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === "jjia-feed-run") void resume();
  });
  globalThis.JuejinFeed = { resume, currentUser };
})();
