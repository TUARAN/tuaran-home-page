(function (root) {
  "use strict";

  const core = root.ZhihuInteractionCore;
  const content = root.XrcFeedPlatformContent;
  if (!core || !content) return;
  const { isVisible, textOf, findActionButton, fillEditable } = content.helpers;

  function readCookie(name) {
    const part = String(document.cookie || "").split(/;\s*/u).find((item) => item.startsWith(`${name}=`));
    if (!part) return "";
    const raw = part.slice(name.length + 1);
    try { return decodeURIComponent(raw); } catch { return raw; }
  }

  function profileAnchor() {
    const anchors = [...document.querySelectorAll('.AppHeader-profileEntry, .AppHeader-userInfo a[href*="/people/"], a[href^="/people/"], a[href*="zhihu.com/people/"]')];
    return anchors.find((node) => {
      const href = node.getAttribute?.("href") || node.href || "";
      return /\/people\/[^/?#]+/i.test(href) && isVisible(node);
    }) || anchors.find((node) => /\/people\/[^/?#]+/i.test(node.getAttribute?.("href") || node.href || "")) || null;
  }

  function profileHandle() {
    const node = profileAnchor();
    const href = node?.getAttribute?.("href") || node?.href || "";
    const match = String(href).match(/\/people\/([^/?#]+)/i);
    if (!match) return "";
    try { return decodeURIComponent(match[1]); } catch { return match[1]; }
  }

  function accountHandle() {
    return profileHandle();
  }

  function displayName() {
    const node = document.querySelector(".AppHeader-userName, .AppHeader-profileEntry .AppHeader-userName, .AppHeader-profileEntry [class*='name'], .ProfileHeader-name");
    const text = textOf(node);
    if (text) return text.slice(0, 40);
    const anchor = profileAnchor();
    return textOf(anchor).replace(/^个人中心\s*/, "").slice(0, 40);
  }

  function accountProfile() {
    const handle = accountHandle();
    if (!handle) return null;
    const avatar = document.querySelector('.AppHeader-profileEntry img, .AppHeader-avatar img, header img[alt*="头像"]');
    return {
      displayName: displayName(),
      profileUrl: `https://www.zhihu.com/people/${encodeURIComponent(handle)}`,
      avatarUrl: avatar?.src || "",
      bio: "",
      followers: null,
      following: null
    };
  }

  function isFeedPage() {
    try {
      const url = new URL(location.href);
      return url.origin === "https://www.zhihu.com" && url.pathname.replace(/\/$/, "") === "";
    } catch { return true; }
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

  function findEditor(_card) {
    const nodes = [...document.querySelectorAll('textarea, [contenteditable="true"], .public-DraftEditor-content')]
      .filter((node) => isVisible(node) && !node.disabled && !node.readOnly && !node.closest?.('.AppHeader'));
    if (!nodes.length) return null;
    const scoped = nodes.filter((node) => node.closest?.('[role="dialog"], .Modal, .CommentEditor, .Comments-container, .CommentList, .CommentEditorV2'));
    return scoped.at(-1) || nodes.at(-1);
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
    if (!editor || !editor.isConnected || !isVisible(editor)) return true;
    const nodes = [...document.querySelectorAll('.CommentContent, .CommentItem-content, .CommentItemV2-content, .RichText, .comment-content')].filter(isVisible);
    if (nodes.some((node) => textOf(node).includes(comment))) return true;
    return Boolean(textOf(card).includes(comment));
  }

  // 共用面板由 feedPlatformContent.js 挂载：XrcPanelShell.navigation("zhia", ...)、PlatformBoard.taskCards(ui.taskCards, ...)、XrcPanelShell.profileCard("zhihu", ...)、XrcPanelShell.modelCard("zhihu")。
  // 消息：zhia-run-task、zhia-feed-reserve、zhia-generate-comment、zhia-task-activity、zhia-task-cycle-complete。
  content.mount(core, {
    panelId: "zhia-panel",
    brandMark: "知",
    accent: "#1772f6",
    versionFallback: "5.52.0",
    accountHandle,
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
