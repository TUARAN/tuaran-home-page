(() => {
  "use strict";
  if (location.origin !== "https://juejin.cn") return;
  const core = globalThis.JuejinInteractionCore;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const text = node => node?.textContent?.trim() || "";
  const send = (step, data = {}) => chrome.runtime.sendMessage({ type: "jjia-feed", step, ...data });
  let busy = false;
  let lastProfile = null;

  async function until(read, timeout = 8000) {
    const end = Date.now() + timeout;
    do {
      const found = await read();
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
    lastProfile = {
      displayName: String(result.data?.user_name || id).trim().slice(0, 60),
      profileUrl: `https://juejin.cn/user/${id}`,
      avatarUrl: String(result.data?.avatar_large || ""),
      bio: String(result.data?.description || "").replace(/\s+/g, " ").trim().slice(0, 160),
      followers: Number.isSafeInteger(result.data?.follower_count) ? result.data.follower_count : null,
      following: Number.isSafeInteger(result.data?.followee_count) ? result.data.followee_count : null
    };
    return String(id);
  }

  function currentUserProfile() {
    return lastProfile;
  }

  function followStatus(data, id) {
    const target = String(id);
    if (data === true) return true;
    if (Array.isArray(data)) {
      if (data.length === 1 && (data[0] === true || data[0] === 1)) return true;
      return data.some(item => {
        if (item && typeof item === "object") {
          const itemId = item.id ?? item.user_id ?? item.uid ?? item.userId;
          if (itemId !== undefined && String(itemId) === target) {
            return Boolean(item.followed ?? item.is_followed ?? item.isFollowed ?? item.is_following ?? item.following ?? true);
          }
          return followStatus(item, id);
        }
        return String(item) === target;
      });
    }
    if (data && typeof data === "object") {
      if (Object.prototype.hasOwnProperty.call(data, target)) return Boolean(data[target]);
      for (const key of ["data", "list", "ids", "result"]) {
        if (key in data && followStatus(data[key], id)) return true;
      }
    }
    return false;
  }

  async function followedSet(ids) {
    const unique = [...new Set(ids.map(String))];
    if (!unique.length) return [];
    const query = unique.map(id => "ids=" + encodeURIComponent(id)).join("&");
    const response = await fetch("https://api.juejin.cn/user_api/v1/follow/isfollowed?type=1&" + query, {
      credentials: "include", cache: "no-store", signal: AbortSignal.timeout(10000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || Number(payload?.err_no) !== 0) throw new Error(payload?.err_msg || "关注状态读取失败");
    return unique.filter(id => followStatus(payload.data, id));
  }

  async function followAuthor(id) {
    const tokenResponse = await fetch("https://api.juejin.cn/interact_api/v1/follow/do", {
      method: "HEAD", credentials: "include",
      headers: { "x-secsdk-csrf-request": "1", "x-secsdk-csrf-version": "1.2.10" },
      signal: AbortSignal.timeout(10000)
    });
    const token = String(tokenResponse.headers.get("x-ware-csrf-token") || "").split(",")[1] || "";
    if (!tokenResponse.ok || !token) throw new Error("无法取得关注校验，请刷新掘金页面后重试");
    const response = await fetch("https://api.juejin.cn/interact_api/v1/follow/do", {
      method: "POST", credentials: "include",
      headers: { "content-type": "application/json", "x-secsdk-csrf-token": token },
      body: JSON.stringify({ id: String(id), type: 1 }),
      signal: AbortSignal.timeout(10000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || Number(payload?.err_no) !== 0) throw new Error(payload?.err_msg || "关注失败，请稍后重试");
    return payload;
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

  async function preview(body, comment) {
    let confirm = globalThis.JuejinAgentConfirmComment;
    for (let attempt = 0; !confirm && attempt < 20; attempt += 1) {
      await wait(150);
      confirm = globalThis.JuejinAgentConfirmComment;
    }
    if (typeof confirm !== "function") throw new Error("请先打开大互动面板确认评论");
    return Boolean(await confirm({ body, comment, wait: 10000 }));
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
        let rows = await until(() => {
          const list = candidates(spec);
          return list.length && list;
        });
        if (!rows) throw new Error("没有可识别的首页内容");
        if (spec.action === "follow") {
          const authors = [...new Map(rows
            .filter(row => /^\d+$/.test(String(row.author || "")) && String(row.author) !== String(account))
            .map(row => [String(row.author), { id: String(row.author), author: String(row.author), liked: false }])).values()];
          if (!authors.length) throw new Error("没有可关注的作者");
          let unfollowed = authors;
          try {
            const followed = await followedSet(authors.map(row => row.id));
            unfollowed = authors.filter(row => !followed.includes(row.id));
          } catch { /* 状态读取失败时由平台拒绝重复关注 */ }
          if (!unfollowed.length) throw new Error("候选作者都已关注");
          rows = unfollowed;
        }
        const choice = await send("select", { token, account, displayName: globalThis.JuejinFeed?.currentUserProfile?.()?.displayName || "", candidates: rows.map(({ id, author, liked }) => ({ id, author, liked })) });
        if (!choice?.ok) throw new Error(choice?.error || "本轮没有可用目标");
        target = choice.target;
        if (spec.action === "comment") {
          location.assign("/" + spec.kind + "/" + target + "#comment");
          leaving = true;
          return;
        }
        if (spec.action === "follow") {
          action = {
            valid: () => location.origin === "https://juejin.cn" && String(target) !== String(account),
            click: () => followAuthor(target),
            verify: () => followedSet([target]).then(list => list.includes(String(target))).catch(() => false)
          };
        } else {
          const { like } = rows.find(item => item.id === target);
          action = {
            valid: () => candidates(spec).some(item => item.id === target && item.like === like && !item.liked),
            click: () => like.click(),
            verify: () => candidates(spec).some(item => item.id === target && item.liked)
          };
        }
      } else {
        action = await prepareComment(spec, run);
      }
      if (account !== await currentUser() || !action.valid()) throw new Error("账号或目标变化，已跳过");
      const reserved = await send("reserve", { token, target, account });
      if (!reserved?.ok || !action.valid()) throw new Error("任务已暂停、超时或目标已变化");
      submitted = true;
      await action.click();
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
  globalThis.JuejinFeed = { resume, currentUser, currentUserProfile };
})();
