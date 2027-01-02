(function (root) {
  "use strict";

  function statusId(href) {
    return String(href || "").match(/\/status\/(\d+)/u)?.[1] || "";
  }

  // This reader runs in separate extension and page worlds. Keep the DOM
  // identity checks in context.js and threadProof.js in sync.
  const DETAIL_ARTICLE = 'main [data-navigation-stop][tabindex] > article:not([role]):not([data-testid])';
  const SEMANTIC_ARTICLES = `article[role="none"], article[role="article"], ${DETAIL_ARTICLE}`;
  const ARTICLE_SELECTOR = `[data-testid="tweet"], ${SEMANTIC_ARTICLES}`;
  const POST_WRAPPER = '[role="article"][data-href]';

  function ownedByArticle(node, article) {
    const owner = node?.parentElement?.closest?.(`article, ${ARTICLE_SELECTOR}, ${POST_WRAPPER}, [role="link"][data-href*="/status/"]`);
    return !owner || owner === article;
  }

  function isConversationArticle(article) {
    return !article.parentElement?.closest?.('[data-testid="tweet"]')
      && !article.parentElement?.closest?.(`article, ${SEMANTIC_ARTICLES}`)
      && !article.closest?.('[role="dialog"], [data-testid="placementTracking"], [data-promoted="true"]')
      && !Array.from(article.querySelectorAll?.('[aria-label="Ad"], [aria-label="Promoted"], [aria-label="广告"], [aria-label="推广"]') || [])
        .some((label) => ownedByArticle(label, article));
  }

  function semanticStatusHref(article) {
    const wrapper = article.closest?.(POST_WRAPPER);
    const canonical = (href) => String(href || "").match(/^(?:https:\/\/(?:x|twitter)\.com)?(\/[a-z0-9_]{1,15}\/status\/\d+)\/?(?:[?#].*)?$/iu)?.[1]?.toLowerCase() || "";
    const href = canonical(wrapper?.getAttribute?.("data-href"));
    if (wrapper && !href) return "";
    const links = Array.from(article.querySelectorAll?.('a[href*="/status/"]') || [])
      .filter((link) => ownedByArticle(link, article) && !link.closest?.('div[lang], [data-testid="tweetText"]'))
      .map((link) => canonical(link.getAttribute?.("href"))).filter(Boolean);
    const paths = new Set([href, ...links].filter(Boolean));
    if (paths.size !== 1) return "";
    const [path] = paths;
    if (article.matches?.(DETAIL_ARTICLE)) {
      // The focused status has no wrapper. Its own permalink must match the
      // current author and status, independent of analytics and media links.
      const pathname = article.ownerDocument?.location?.pathname || root.location?.pathname || "";
      if (wrapper || !/^\/[a-z0-9_]{1,15}\/status\/\d+$/iu.test(pathname) || path !== pathname.toLowerCase()) return "";
    }
    return path;
  }

  function statusHrefFromArticle(article) {
    if (article?.matches?.(SEMANTIC_ARTICLES) && article.getAttribute("data-testid") !== "tweet") {
      return semanticStatusHref(article);
    }
    const times = typeof article?.querySelectorAll === "function"
      ? Array.from(article.querySelectorAll('a[href*="/status/"] time')).filter((time) => ownedByArticle(time, article))
      : [];
    if (times.length === 1) return times[0].closest?.("a")?.getAttribute?.("href") || "";
    if (times.length > 1) {
      const replyButtons = Array.from(article.querySelectorAll('[data-testid="reply"]'))
        .filter((button) => ownedByArticle(button, article));
      let node = replyButtons.length ? replyButtons[replyButtons.length - 1] : null;
      while (node) {
        const links = Array.from(node.querySelectorAll?.('a[href*="/status/"] time') || [])
          .filter((time) => ownedByArticle(time, article))
          .map((time) => time.closest?.("a"))
          .filter(Boolean);
        const ids = [...new Set(links.map((link) => statusId(link.getAttribute?.("href"))).filter(Boolean))];
        if (ids.length === 1) return links[0].getAttribute?.("href") || "";
        if (node === article) break;
        node = node.parentElement || null;
      }
      return times[times.length - 1].closest?.("a")?.getAttribute?.("href") || "";
    }
    const time = article?.querySelector?.('a[href*="/status/"] time');
    return time && ownedByArticle(time, article) ? time.closest?.("a")?.getAttribute?.("href") || "" : "";
  }

  function asId(value) {
    const text = value == null ? "" : String(value);
    return /^\d+$/u.test(text) ? text : "";
  }

  function readIdentity(value) {
    if (!value || typeof value !== "object") return null;
    const legacy = value.legacy && typeof value.legacy === "object" ? value.legacy : null;
    const id = asId(legacy?.id_str) || asId(value.rest_id) || asId(value.id_str);
    const conversationId = asId(legacy?.conversation_id_str) || asId(value.conversation_id_str);
    if (!id || !conversationId) return null;
    const hosts = [legacy, value].filter(Boolean);
    const inReplyKnown = hosts.some((host) => Object.prototype.hasOwnProperty.call(host, "in_reply_to_status_id_str")
      || Object.prototype.hasOwnProperty.call(host, "in_reply_to_status_id"));
    const inReplyTo = asId(legacy?.in_reply_to_status_id_str) || asId(legacy?.in_reply_to_status_id)
      || asId(value.in_reply_to_status_id_str) || asId(value.in_reply_to_status_id);
    const timestamp = Date.parse(legacy?.created_at || value.created_at || "");
    const author = value.core?.user_results?.result;
    const handle = String(author?.core?.screen_name || author?.legacy?.screen_name || "").toLowerCase();
    return { id, conversationId, inReplyTo, inReplyKnown, timestamp: Number.isFinite(timestamp) ? timestamp : 0, handle };
  }

  function isReactElement(value) {
    return Boolean(value && typeof value === "object" && (value.$$typeof || value._owner));
  }

  function collectIdentities(value, depth, seen, out) {
    if (!value || typeof value !== "object" || depth > 5 || seen.has(value) || out.length > 12) return;
    if (depth > 0 && isReactElement(value)) return;
    seen.add(value);
    const identity = readIdentity(value);
    if (identity) out.push(identity);
    const preferred = ["legacy", "tweet", "result", "tweet_results", "content", "item", "items", "entry", "props", "memoizedProps"];
    for (const key of preferred) {
      if (value[key]) collectIdentities(value[key], depth + 1, seen, out);
    }
    let scanned = 0;
    for (const key of Object.keys(value)) {
      if (preferred.includes(key)) continue;
      if (key === "return" || key === "child" || key === "sibling" || key === "alternate" || key === "stateNode") continue;
      const child = value[key];
      if (!child || typeof child !== "object" || isReactElement(child)) continue;
      scanned += 1;
      if (scanned > 20) break;
      collectIdentities(child, depth + 1, seen, out);
    }
  }

  function identitiesForArticle(article) {
    const names = typeof Object.keys === "function" ? Object.keys(article || {}) : [];
    const key = names.find((name) => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$"));
    let fiber = key ? article[key] : null;
    const found = [];
    const seen = new Set();
    for (let depth = 0; fiber && depth < 30; depth += 1, fiber = fiber.return) {
      collectIdentities(fiber.memoizedProps, 0, seen, found);
      collectIdentities(fiber.pendingProps, 0, seen, found);
      if (found.length > 12) break;
    }
    return found;
  }

  function annotateArticle(article) {
    if (!article || typeof article.setAttribute !== "function") return false;
    // Virtualized rows can be reused for a different post between reads.
    for (const name of ["status-id", "conversation-id", "in-reply-to", "created-at"]) {
      article.removeAttribute?.(`data-xrc-${name}`);
    }
    if (!isConversationArticle(article)) return false;
    const href = statusHrefFromArticle(article);
    const id = statusId(href);
    if (!id) return false;
    const wrapper = article.matches?.(DETAIL_ARTICLE) ? article.parentElement : article.closest?.(POST_WRAPPER);
    const matches = identitiesForArticle(article).filter((item) => item.id === id);
    if (wrapper && wrapper !== article) {
      matches.push(...identitiesForArticle(wrapper).filter((item) => item.id === id));
    }
    const identity = matches.find((item) => item.inReplyKnown) || matches[0];
    if (!identity) return false;
    const handle = href.match(/\/([A-Za-z0-9_]{1,15})\/status\/\d+/u)?.[1]?.toLowerCase();
    if (matches.some((item) => item.conversationId !== identity.conversationId
      || (item.inReplyKnown && item.inReplyTo !== identity.inReplyTo)
      || (item.handle && item.handle !== handle))) return false;
    article.setAttribute("data-xrc-status-id", id);
    article.setAttribute("data-xrc-conversation-id", identity.conversationId);
    if (identity.inReplyKnown) article.setAttribute("data-xrc-in-reply-to", identity.inReplyTo || "");
    const createdAt = matches.find((item) => item.timestamp)?.timestamp;
    if (createdAt) article.setAttribute("data-xrc-created-at", String(createdAt));
    return true;
  }

  function annotateDocument(doc) {
    const nodes = typeof doc?.querySelectorAll === "function"
      ? Array.from(doc.querySelectorAll(ARTICLE_SELECTOR)).filter(isConversationArticle)
      : [];
    let annotated = 0;
    for (const article of nodes) {
      try {
        if (annotateArticle(article)) annotated += 1;
      } catch (error) {}
    }
    return annotated;
  }

  if (root.document?.addEventListener) {
    root.document.addEventListener("xrc-thread-proof", () => {
      try { annotateDocument(root.document); } catch (error) {}
    });
  }

  const api = { annotateArticle, annotateDocument, readIdentity, statusId };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.XrcThreadProof = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
