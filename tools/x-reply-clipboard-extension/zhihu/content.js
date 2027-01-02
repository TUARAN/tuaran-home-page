(function (root) {
  "use strict";

  const core = root.ZhihuInteractionCore;
  const content = root.XrcFeedPlatformContent;
  if (!core || !content) return;
  const { isVisible, textOf, findActionButton, fillEditable } = content.helpers;

  function cleanHandle(value) {
    return String(value || "").replace(/[\u0000-\u001f]/g, "").trim().replace(/^@+/u, "").replace(/\s+/g, "").slice(0, 80);
  }

  // 知乎当前用户挂在 #js-initialData 的 initialState 里；头像本身只是 AppHeader-profileEntry 按钮，不含主页链接。
  function initialUser() {
    const node = document.querySelector("#js-initialData");
    if (!node) return null;
    let state;
    try { state = JSON.parse(node.textContent || "").initialState || null; } catch { return null; }
    if (!state) return null;
    const current = state.currentUser;
    if (current && typeof current === "object") return current;
    if (typeof current === "string" && current) {
      const users = state.entities?.users;
      if (users && typeof users === "object") {
        if (users[current]) return users[current];
        const found = Object.values(users).find((user) => user && [user.id, user.urlToken, user.url_token].some((value) => String(value || "") === current));
        if (found) return found;
      }
      if (current !== "0") return { id: current };
    }
    const account = state.account?.accountInfo;
    return account && typeof account === "object" ? account : null;
  }

  function insideFeedCard(node) {
    return Boolean(node?.closest?.('.FeedItem, .ContentItem, .TopstoryItem, .List-item, .List, article'));
  }

  function headerAnchor() {
    const scope = document.querySelector("header, [role='banner'], .AppHeader");
    if (!scope) return null;
    return [...scope.querySelectorAll('a[href*="/people/"]')].find((node) => isVisible(node) && !insideFeedCard(node)) || null;
  }

  function avatarImage() {
    return document.querySelector('.AppHeader-profileEntry img, img.AppHeader-profileAvatar, .AppHeader-profileAvatar img, header img[alt*="主页"]');
  }

  function altDisplayName() {
    const node = avatarImage();
    const alt = String(node?.alt || "").trim();
    const match = alt.match(/^点击打开(.+)的主页$/);
    const name = (match ? match[1] : alt).trim();
    if (!name || /^(?:undefined|null)$/i.test(name) || name === "个人中心") return "";
    return name.slice(0, 40);
  }

  function ownProfileLink() {
    const anchor = document.querySelector('a.AppHeader-profileEntry[href*="/people/"], a.AppHeader-profileAvatar[href*="/people/"]');
    if (!anchor || insideFeedCard(anchor)) return null;
    try {
      const url = new URL(anchor.getAttribute?.("href") || anchor.href, location.href);
      const match = url.pathname.match(/^\/people\/([^/]+)\/?$/i);
      if (match && url.protocol === "https:" && ["www.zhihu.com", "zhihu.com"].includes(url.hostname)) {
        return { handle: decodeURIComponent(match[1]), url: url.href.split(/[?#]/)[0] };
      }
    } catch { /* fall back below */ }
    return null;
  }

  function identity() {
    const user = initialUser() || {};
    const avatar = avatarImage();
    const own = ownProfileLink();
    const initialHandle = cleanHandle(user.urlToken || user.url_token || user.id || user.uid || "");
    let handle = initialHandle || own?.handle || "";
    const name = String(user.name || user.displayName || user.display_name || "").trim().slice(0, 40);
    let display = (name && !/^(?:undefined|null)$/i.test(name) ? name : "") || altDisplayName();
    const avatarUrl = String(user.avatarUrl || user.avatar_url || user.avatarUrlTemplate || avatar?.src || "").trim();
    let profileUrl = own?.url || (initialHandle ? `https://www.zhihu.com/people/${encodeURIComponent(initialHandle)}` : "");
    if (!handle) {
      const anchor = headerAnchor();
      const raw = anchor?.getAttribute?.("href") || anchor?.href || "";
      const match = String(raw).match(/\/people\/([^/?#]+)/i);
      if (match) {
        try { handle = cleanHandle(decodeURIComponent(match[1])); } catch { handle = cleanHandle(match[1]); }
        profileUrl = handle ? `https://www.zhihu.com/people/${encodeURIComponent(handle)}` : "";
      }
      if (!display) display = textOf(anchor).replace(/^个人中心\s*/, "").slice(0, 40);
    }
    // 昵称只供显示，不作为排班或心跳凭据。
    if (!handle && display) handle = cleanHandle(display);
    return { handle, displayName: display, avatarUrl, profileUrl };
  }

  // 排班和心跳只认本人资料。昵称、页面作者和任意页头链接仅供界面展示。
  function executionAccount() {
    const user = initialUser() || {};
    const token = String(user.urlToken || user.url_token || "");
    const own = ownProfileLink()?.handle || "";
    if (token && own && token !== own) return "";
    return String(token || user.id || user.uid || own);
  }

  function accountHandle() {
    return identity().handle;
  }

  // 主页短名和内部 ID 可能不同，只使用本人资料，不匹配昵称和页面作者。
  function getCopyAccount() {
    const user = initialUser() || {};
    const ids = [user.id, user.uid, user.urlToken, user.url_token].map(cleanHandle).filter(Boolean);
    if (!ids.length) return ownProfileLink()?.handle || "";
    return ids.find(id => root.XrcInteractionAgentPool?.accountIdentity("zhihu", id)) || "";
  }

  function displayName() {
    return identity().displayName;
  }

  function accountProfile() {
    const id = identity();
    if (!id.handle) return null;
    const user = initialUser() || {};
    const count = (value) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : null;
    return {
      displayName: id.displayName,
      profileUrl: id.profileUrl,
      avatarUrl: id.avatarUrl,
      bio: String(user.headline || user.description || "").trim().slice(0, 160),
      followers: count(user.followerCount ?? user.follower_count),
      following: count(user.followingCount ?? user.following_count)
    };
  }

  function isFeedPage() {
    try {
      const url = new URL(location.href);
      return url.origin === "https://www.zhihu.com" && url.pathname.replace(/\/$/, "") === "";
    } catch { return false; }
  }

  function targetInfo(card) {
    const anchors = [...(card?.querySelectorAll?.('a[href*="/question/"], a[href*="/p/"], a[href*="/zvideo/"]') || [])];
    for (const anchor of anchors) {
      const raw = anchor.getAttribute?.("href") || anchor.href || "";
      if (!raw) continue;
      let url;
      try { url = new URL(raw, location.origin); } catch { continue; }
      const path = url.pathname;
      const answer = path.match(/\/question\/(\d+)\/answer\/(\d+)/i);
      if (answer) return { id: `question:${answer[1]}/answer:${answer[2]}`, url: url.href };
      const question = path.match(/\/question\/(\d+)/i);
      if (question) return { id: `question:${question[1]}`, url: url.href };
      const article = path.match(/\/p\/(\d+)/i);
      if (article) return { id: `article:${article[1]}`, url: url.href };
      const video = path.match(/\/zvideo\/(\d+)/i);
      if (video) return { id: `video:${video[1]}`, url: url.href };
    }
    return null;
  }

  function cards() {
    const nodes = [...document.querySelectorAll('.FeedItem, .ContentItem, .TopstoryItem, [data-za-detail-view-path-module="FeedItem"], .List-item')];
    const seen = new Set();
    const result = [];
    for (const card of nodes) {
      if (!card || !isVisible(card) || card.closest?.(".Pc-word, .Banner")) continue;
      const info = targetInfo(card);
      if (!info || seen.has(info.id)) continue;
      seen.add(info.id);
      result.push(card);
    }
    return result;
  }

  function cardTargetId(card) {
    return targetInfo(card)?.id || "";
  }

  function cardLink(card) {
    return targetInfo(card)?.url || "";
  }

  function cardTitle(card) {
    const node = card?.querySelector?.('.ContentItem-title, .QuestionAnswer-title, .FeedItem-title, h2, h3');
    const text = textOf(node);
    if (text) return text.slice(0, 160);
    return textOf(card?.querySelector?.('a[href*="/question/"], a[href*="/p/"], a[href*="/zvideo/"]')).slice(0, 160);
  }

  function cardText(card) {
    const node = card?.querySelector?.('.RichContent-inner, .ContentItem-excerpt, .RichText, .FeedItem-excerpt, .ContentItem-meta');
    return textOf(node).slice(0, 4000);
  }

  function authorHandle(card) {
    const links = [...(card?.querySelectorAll?.('.AuthorInfo a[href*="/people/"], a[href*="/people/"]') || [])];
    for (const link of links) {
      const raw = link.getAttribute?.("href") || link.href || "";
      const match = String(raw).match(/\/people\/([^/?#]+)/i);
      if (match) {
        try { return decodeURIComponent(match[1]); } catch { return match[1]; }
      }
    }
    return "";
  }

  function cardAuthor(card) {
    return authorHandle(card);
  }

  function cardAd(card) {
    if (!card) return true;
    if (card.matches?.(".Pc-word, .Banner, .AdblockBanner, [data-ad]") || card.closest?.(".Pc-word, .Banner, .AdblockBanner")) return true;
    const extra = card.getAttribute?.("data-za-extra-module") || "";
    if (/"(?:card_type|type)"\s*:\s*"ad"/i.test(extra)) return true;
    return Boolean(card.querySelector?.(".Pc-word, .Banner, .AdblockBanner, [data-ad]"));
  }

  function likeButton(card) {
    const direct = card?.querySelector?.('button.VoteButton, .ContentItem-actions button[aria-label*="赞同"], .ContentItem-actions button[aria-label*="喜欢"], button[aria-label*="赞同"]');
    if (direct && isVisible(direct) && !direct.disabled) return direct;
    return findActionButton(card, ['.ContentItem-actions button', 'button'], /^(赞同|赞|喜欢|已赞同|已喜欢|取消赞同|取消喜欢)$/);
  }

  function likeState(card) {
    const button = likeButton(card);
    if (!button) return "";
    const text = textOf(button);
    const label = `${button.getAttribute?.("aria-label") || ""} ${button.getAttribute?.("title") || ""}`;
    if (button.getAttribute?.("aria-pressed") === "true" || /已赞同|已喜欢|取消赞同|取消喜欢/.test(text) || /已赞同|已喜欢/.test(label) || /\bis-active\b/.test(String(button.className || ""))) return "liked";
    return "unliked";
  }

  function followButton(card) {
    const direct = card?.querySelector?.('.AuthorInfo button, .AuthorInfo-followButton, .ContentItem-actions button[aria-label*="关注"]');
    if (direct && isVisible(direct) && !direct.disabled && /关注/.test(textOf(direct))) return direct;
    return findActionButton(card, ['.AuthorInfo button', '.ContentItem-actions button', 'button'], /^(\+?\s*关注|关注他|关注她|已关注|互相关注)$/);
  }

  function followState(card) {
    const button = followButton(card);
    if (!button) return "";
    const text = textOf(button);
    if (/已关注|互相关注/.test(text) || /\bis-following\b/.test(String(button.className || ""))) return "following";
    if (/关注/.test(text)) return "not-following";
    return "";
  }

  function commentButton(card) {
    return findActionButton(card, ['.ContentItem-actions button[aria-label*="评论"]', '.ContentItem-actions button.CommentButton', '.ContentItem-actions button'], /评论/);
  }

  function findEditor(card) {
    const nodes = [...document.querySelectorAll('textarea, [contenteditable="true"], .public-DraftEditor-content')]
      .filter((node) => isVisible(node) && !node.disabled && !node.readOnly && !node.closest?.('.AppHeader'));
    if (!nodes.length) return null;
    const scoped = nodes.filter((node) => node.closest?.('[role="dialog"], .Modal, .CommentEditor, .Comments-container, .CommentList, .CommentEditorV2'));
    return scoped.find(node => card.contains(node)) || scoped.filter(node => node.closest('[role="dialog"], .Modal')).at(-1);
  }

  function fillEditor(editor, text) {
    if (!editor) return false;
    if (String(editor.tagName || "").toLowerCase() === "textarea" || String(editor.tagName || "").toLowerCase() === "input") {
      return fillEditable(editor, text);
    }
    editor.focus?.({ preventScroll: true });
    try {
      const selection = root.getSelection?.();
      if (selection && document.createRange) {
        const range = document.createRange();
        range.selectNodeContents(editor);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      if (document.execCommand?.("insertText", false, text) && textOf(editor).includes(text)) return true;
    } catch { /* fall back below */ }
    editor.textContent = text;
    try { editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text })); } catch { /* older browser */ }
    return true;
  }

  function submitEditor(editor, card) {
    const scope = editor?.closest?.('[role="dialog"], .Modal, .CommentEditor, .Comments-container, .CommentList, .CommentEditorV2')
      || card?.closest?.('.ContentItem') || card;
    return findActionButton(scope, ['button[type="submit"]', '.CommentEditorV2-saveButton', 'button.Button--primary', 'button'], /^(发布|提交|评论|发送)$/);
  }

  function commentVerified(card, comment, editor) {
    const scope = editor?.closest?.('[role="dialog"], .Modal, .Comments-container') || card;
    const nodes = scope.querySelectorAll('.CommentContent, .CommentItem-content, .CommentItemV2-content, .comment-content');
    return [...nodes].some(node => isVisible(node) && !node.contains(editor) && textOf(node).includes(comment));
  }

  // 共用面板由 feedPlatformContent.js 挂载：XrcPanelShell.navigation("zhia", ...)、PlatformBoard.taskCards(ui.taskCards, ...)、XrcPanelShell.profileCard("zhihu", ...)、XrcPanelShell.modelCard("zhihu")。
  // 消息：zhia-run-task、zhia-feed-reserve、zhia-generate-comment、zhia-task-activity、zhia-task-cycle-complete。
  content.mount(core, {
    panelId: "zhia-panel",
    brandMark: "知",
    accent: "#1772f6",
    versionFallback: "6.4.0",
    accountHandle,
    executionAccount,
    getCopyAccount,
    displayName,
    accountProfile,
    isFeedPage,
    cards,
    cardTargetId,
    cardLink,
    cardTitle,
    cardText,
    cardAuthor,
    cardAd,
    likeButton,
    likeState,
    followButton,
    followState,
    followTargetId: authorHandle,
    commentButton,
    findEditor,
    fillEditor,
    submitEditor,
    commentVerified
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
