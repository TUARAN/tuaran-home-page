(function (root) {
  "use strict";

  const core = root.ToutiaoInteractionCore;
  const content = root.XrcFeedPlatformContent;
  if (!core || !content) return;
  const { isVisible, textOf, findActionButton, fillEditable } = content.helpers;

  function readCookie(name) {
    const part = String(document.cookie || "").split(/;\s*/u).find((item) => item.startsWith(`${name}=`));
    if (!part) return "";
    const raw = part.slice(name.length + 1);
    try { return decodeURIComponent(raw); } catch { return raw; }
  }

  function cleanHandle(value) {
    return String(value || "").replace(/[\u0000-\u001f]/g, "").trim().replace(/^@+/u, "").replace(/\s+/g, "").slice(0, 80);
  }

  function tokenFrom(href) {
    const raw = String(href || "");
    const match = raw.match(/\/(?:c\/)?user\/token\/([^/?#]+)/i) || raw.match(/\/c\/user\/([^/?#]+)/i);
    if (!match || /^token$/i.test(match[1])) return "";
    let token = match[1];
    try { token = decodeURIComponent(token); } catch { /* keep raw */ }
    return cleanHandle(token).replace(/[^\w.-]/g, "");
  }

  function insideFeedCard(node) {
    return Boolean(node?.closest?.('article, main, .feed-card, .article-item, .ToutiaoCard, [data-testid="feed-item"], .feed-item, li'));
  }

  function accountScope() {
    return document.querySelector("header, [role='banner'], .header, [class*='header'], nav") || null;
  }

  function profileAnchor(scopedOnly = false) {
    const scope = accountScope();
    const selector = 'a[href*="/c/user/"], a[href*="/user/token/"], a[href*="/user/"]';
    const valid = (node) => !insideFeedCard(node) && isVisible(node) && tokenFrom(node.getAttribute?.("href") || node.href || "");
    const scoped = scope ? [...scope.querySelectorAll(selector)].find(valid) : null;
    if (scoped || scopedOnly) return scoped;
    return [...document.querySelectorAll(selector)]
      .filter((node) => valid(node) && (node.getBoundingClientRect?.().top ?? 999) < 240)
      .sort((left, right) => (left.getBoundingClientRect?.().top ?? 999) - (right.getBoundingClientRect?.().top ?? 999))[0] || null;
  }

  function headerDisplayNode() {
    const scope = accountScope() || document;
    return [...scope.querySelectorAll('.user-name, .userInfo-name, .user-info .name, .userName, [class*="userName"], [class*="user-name"], [class*="nickname"]')]
      .find((node) => isVisible(node) && !insideFeedCard(node)) || null;
  }

  function headerAvatar() {
    const scope = accountScope() || document;
    return [...scope.querySelectorAll('.user-avatar img, .user-info img, .avatar img, [class*="avatar"] img, header img')]
      .find((node) => !insideFeedCard(node) && node.src) || null;
  }

  function identity() {
    const anchor = profileAnchor();
    let handle = anchor ? tokenFrom(anchor.getAttribute?.("href") || anchor.href || "") : "";
    let profileUrl = handle ? `https://www.toutiao.com/c/user/token/${encodeURIComponent(handle)}/` : "";
    if (!handle) {
      // 今日头条登录后可能只把账号放在 uid_tt 这类 cookie 里，或者头部只渲染昵称。
      for (const name of ["uid_tt", "sso_uid_tt", "uid_tt_ss"]) {
        const value = cleanHandle(readCookie(name));
        if (value) { handle = value; break; }
      }
    }
    const display = (textOf(headerDisplayNode()) || textOf(anchor)).replace(/^(你好|Hi)[，,！!\s]*/i, "").slice(0, 40);
    if (!handle && display) handle = cleanHandle(display);
    const avatar = headerAvatar();
    return { handle, displayName: display, avatarUrl: avatar?.src || "", profileUrl };
  }

  // 页面作者、昵称和未核实的 cookie 不能代表当前执行账号。
  function executionAccount() {
    const header = document.querySelector("header, [role='banner'], .header, .toutiao-header, .tt-header");
    if (!header) return "";
    const accounts = new Set();
    for (const anchor of header.querySelectorAll('a[href*="/c/user/"], a[href*="/user/token/"]')) {
      if (insideFeedCard(anchor) || !isVisible(anchor)) continue;
      const url = new URL(anchor.getAttribute?.("href") || anchor.href, location.href);
      if (url.protocol !== "https:" || !["www.toutiao.com", "toutiao.com"].includes(url.hostname)) continue;
      const match = url.pathname.match(/^\/(?:c\/user\/(?:token\/)?|user\/token\/)([^/]+)\/?$/i);
      if (match && !/^token$/i.test(match[1])) accounts.add(decodeURIComponent(match[1]));
    }
    return accounts.size === 1 ? accounts.values().next().value : "";
  }

  function accountHandle() {
    return identity().handle;
  }

  function displayName() {
    return identity().displayName;
  }

  function accountProfile() {
    const id = identity();
    if (!id.handle) return null;
    return {
      displayName: id.displayName,
      profileUrl: id.profileUrl,
      avatarUrl: id.avatarUrl,
      bio: "",
      followers: null,
      following: null
    };
  }

  function isFeedPage() {
    try {
      const url = new URL(location.href);
      return url.origin === "https://www.toutiao.com" && url.pathname.replace(/\/$/, "") === "";
    } catch { return false; }
  }

  function targetInfo(card) {
    const links = [...(card?.querySelectorAll?.('a[href*="/article/"], a[href*="/group/"], a[href*="/video/"], a[href*="/a"]') || [])];
    for (const link of links) {
      const raw = link.getAttribute?.("href") || link.href || "";
      if (!raw) continue;
      let url;
      try { url = new URL(raw, location.origin); } catch { continue; }
      const path = url.pathname;
      const article = path.match(/\/(?:article|group)\/(\d+)/i);
      if (article) return { id: `article:${article[1]}`, url: url.href };
      const video = path.match(/\/video\/(\d+)/i);
      if (video) return { id: `video:${video[1]}`, url: url.href };
      const short = path.match(/\/a(\d+)/i);
      if (short) return { id: `article:${short[1]}`, url: url.href };
    }
    return null;
  }

  function cards() {
    const result = [];
    const seen = new Set();
    const add = (card) => {
      if (!card || !isVisible(card) || card.closest?.('[class*="advert"], [class*="Advert"], .banner-ad')) return;
      const info = targetInfo(card);
      if (!info || seen.has(info.id)) return;
      seen.add(info.id);
      result.push(card);
    };
    for (const card of document.querySelectorAll('.feed-card, .article-item, .ToutiaoCard, [data-testid="feed-item"], article, .feed-item')) add(card);
    for (const link of document.querySelectorAll('a[href*="/article/"], a[href*="/group/"], a[href*="/a"]')) {
      if (!targetInfo({ querySelectorAll: () => [link] })) continue;
      let card = link.closest?.('.feed-card, .article-item, .ToutiaoCard, [data-testid="feed-item"], article, .feed-item, li');
      if (!card) {
        let parent = link.parentElement;
        for (let i = 0; i < 4 && parent; i++) {
          if (parent.querySelector?.('button, [role="button"]')) { card = parent; break; }
          parent = parent.parentElement;
        }
      }
      add(card);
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
    const node = card?.querySelector?.('.title, h2, h3, .article-title, [class*="title"]');
    return (textOf(node) || textOf(card?.querySelector?.('a[href*="/article/"], a[href*="/group/"], a[href*="/a"]'))).slice(0, 160);
  }

  function cardText(card) {
    const node = card?.querySelector?.('.abstract, .summary, .article-abstract, [class*="abstract"], [class*="summary"], .feed-card-content');
    return textOf(node).slice(0, 4000);
  }

  function authorHandle(card) {
    const links = [...(card?.querySelectorAll?.('a[href*="/c/user/token/"], a[href*="/user/token/"], a[href*="/c/user/"]') || [])];
    for (const link of links) {
      const token = tokenFrom(link.getAttribute?.("href") || link.href || "");
      if (token) return token;
    }
    return "";
  }

  function cardAuthor(card) {
    return authorHandle(card);
  }

  function cardAd(card) {
    if (!card) return true;
    const cls = String(card.className || "");
    if (/advert|\bad[-_]|promotion|ecom/i.test(cls)) return true;
    return Boolean(card.closest?.('[class*="advert"], [class*="Advert"]'));
  }

  function likeButton(card) {
    const direct = card?.querySelector?.('button[aria-label*="点赞"], button[aria-label*="赞"], .like-btn, [class*="like"] button, button[class*="like"]');
    if (direct && isVisible(direct) && !direct.disabled) return direct;
    return findActionButton(card, ['button[aria-label*="点赞"]', 'button[aria-label*="赞"]', '[class*="like"] button', 'button'], /^((?:点赞|赞|已赞|已点赞)(?:\s*\d+)?)$/);
  }

  function likeState(card) {
    const button = likeButton(card);
    if (!button) return "";
    const text = textOf(button);
    const cls = String(button.className || "");
    const pressed = button.getAttribute?.("aria-pressed") === "true"
      || /(?:^|\s)(?:active|selected|liked|is-liked)(?:\s|$)/.test(cls)
      || Boolean(button.querySelector?.('.active, .selected, [aria-pressed="true"]'));
    if (pressed || /已赞|已点赞|取消点赞/.test(text)) return "liked";
    return "unliked";
  }

  function followButton(card) {
    const direct = card?.querySelector?.('button[aria-label*="关注"], .follow-btn, [class*="follow"] button, button[class*="follow"]');
    if (direct && isVisible(direct) && !direct.disabled && /关注/.test(textOf(direct))) return direct;
    return findActionButton(card, ['button[aria-label*="关注"]', '[class*="follow"] button', 'button'], /^(\+?\s*关注|已关注|互相关注)$/);
  }

  function followState(card) {
    const button = followButton(card);
    if (!button) return "";
    const text = textOf(button);
    const cls = String(button.className || "");
    if (/已关注|互相关注/.test(text) || /(?:^|\s)(?:followed|active|selected)(?:\s|$)/.test(cls)
      || Boolean(button.querySelector?.('.active, .selected'))) return "following";
    if (/关注/.test(text)) return "not-following";
    return "";
  }

  function commentButton(card) {
    return findActionButton(card, ['button[aria-label*="评论"]', '.comment-btn', '[class*="comment"] button', 'button'], /评论/);
  }

  function findEditor(card) {
    const nodes = [...document.querySelectorAll('textarea, [contenteditable="true"]')]
      .filter((node) => isVisible(node) && !node.disabled && !node.readOnly && !node.closest?.('.search, header'));
    if (!nodes.length) return null;
    const scoped = nodes.filter((node) => node.closest?.('[role="dialog"], .modal, [class*="Modal"], [class*="dialog"], [class*="comment"]'));
    return scoped.find(node => card.contains(node)) || scoped.filter(node => node.closest('[role="dialog"], .modal, [class*="Modal"], [class*="dialog"]')).at(-1);
  }

  function fillEditor(editor, text) {
    if (!editor) return false;
    return fillEditable(editor, text);
  }

  function submitEditor(editor, card) {
    let scope = editor?.closest?.('[role="dialog"], .modal, [class*="Modal"], [class*="dialog"], [class*="comment"]');
    if (!scope) {
      let parent = editor?.parentElement;
      for (let i = 0; i < 4 && parent; i++) {
        if (parent.querySelector?.('button')) { scope = parent; break; }
        parent = parent.parentElement;
      }
    }
    scope ||= card;
    return findActionButton(scope, ['button[type="submit"]', '[class*="submit"] button', 'button'], /^(发布|发送|评论|提交)$/);
  }

  function commentVerified(card, comment, editor) {
    const scope = editor?.closest?.('[role="dialog"], .modal, [class*="Modal"], [class*="dialog"]') || card;
    const nodes = scope.querySelectorAll('[class*="comment-content"], [class*="commentContent"], .comment-item-content');
    return [...nodes].some(node => isVisible(node) && !node.contains(editor) && textOf(node).includes(comment));
  }

  // 共用面板由 feedPlatformContent.js 挂载：XrcPanelShell.navigation("tia", ...)、PlatformBoard.taskCards(ui.taskCards, ...)、XrcPanelShell.profileCard("toutiao", ...)、XrcPanelShell.modelCard("toutiao")。
  // 消息：tia-run-task、tia-feed-reserve、tia-generate-comment、tia-task-activity、tia-task-cycle-complete。
  content.mount(core, {
    panelId: "tia-panel",
    brandMark: "头",
    accent: "#f04142",
    versionFallback: "6.4.0",
    accountHandle,
    executionAccount,
    getCopyAccount() {
      const anchor = profileAnchor(true);
      return tokenFrom(anchor?.getAttribute?.("href") || anchor?.href || "");
    },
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
