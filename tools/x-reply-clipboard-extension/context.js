(function (root) {
  "use strict";

  if (typeof module === "object" && module.exports) {
    try { require("./interactionAgentHandles.js"); } catch (error) {}
  }

  function statusId(href) {
    return String(href || "").match(/\/status\/(\d+)/u)?.[1] || "";
  }

  function handleFromHref(href) {
    return String(href || "").match(/\/([A-Za-z0-9_]{1,15})\/status\/\d+/u)?.[1]?.toLowerCase() || "";
  }

  function normalizeHandle(handle) {
    return String(handle || "").replace(/^@/u, "").trim().toLowerCase();
  }

  const DEFAULT_OWN_REPLIES_PER_DIALOGUE = 3;
  const INTERACTION_AGENT_OWN_REPLIES_PER_DIALOGUE = 10;

  function isInteractionAgent(handle) {
    const decide = root.XrcInteractionAgents?.isInteractionAgent;
    if (typeof decide === "function") return decide(handle) === true;
    return false;
  }

  function dialogueReplyCap(ownHandle) {
    return isInteractionAgent(ownHandle)
      ? INTERACTION_AGENT_OWN_REPLIES_PER_DIALOGUE
      : DEFAULT_OWN_REPLIES_PER_DIALOGUE;
  }

  function rootIsEligibleOriginal(root) {
    return Boolean(root?.originalProof === true
      && root?.isReply !== true
      && !root?.inReplyTo
      && (!root?.conversationId || !root?.id || root.conversationId === root.id)
      && !(Array.isArray(root?.replyToHandles) && root.replyToHandles.length > 0));
  }

  function nodeText(node) {
    return String(node?.innerText || node?.textContent || "").replace(/\s+/gu, " ").trim();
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

  function replyToHandlesFromArticle(article) {
    if (typeof article?.querySelectorAll !== "function") return [];
    const handles = new Set();
    for (const node of Array.from(article.querySelectorAll("div, span, a"))) {
      if (!ownedByArticle(node, article)) continue;
      if (node.closest?.('[data-testid="tweetText"], div[lang][dir="auto"]')) continue;
      if (node.querySelector?.(`[data-testid="tweetText"], div[lang][dir="auto"], ${ARTICLE_SELECTOR}, ${POST_WRAPPER}`)) continue;
      const line = nodeText(node);
      if (!line || line.length > 160) continue;
      if (!/^(?:Replying to|正在回复|回复)(?:\s|$)/iu.test(line)) continue;
      for (const match of line.matchAll(/@([A-Za-z0-9_]{1,15})/gu)) handles.add(match[1].toLowerCase());
    }
    return [...handles];
  }

  function articleAttribute(article, name) {
    if (typeof article?.getAttribute !== "function") return null;
    const value = article.getAttribute(name);
    return value == null ? null : String(value);
  }

  // Missing "Replying to" text is not proof of an original post. The post is
  // the conversation root only when its conversation id is its own status id
  // and it has no parent status. A different conversation id or a parent id
  // means this post is a reply even when the reply chrome did not render.
  function rootIdentityFromArticle(article, id) {
    const annotatedId = articleAttribute(article, "data-xrc-status-id");
    if (annotatedId && annotatedId !== id) return { proof: "", conversationId: "", inReplyTo: "" };
    const conversationId = articleAttribute(article, "data-xrc-conversation-id") || "";
    const inReplyRaw = articleAttribute(article, "data-xrc-in-reply-to");
    const inReplyTo = inReplyRaw ? inReplyRaw : "";
    let proof = "";
    if (!conversationId || !id) proof = "";
    else if (inReplyTo || conversationId !== id) proof = "reply";
    else proof = "original";
    return { proof, conversationId, inReplyTo };
  }

  function tweetFromArticle(article) {
    const href = statusHrefFromArticle(article);
    const id = statusId(href);
    const textSelector = '[data-testid="tweetText"]';
    const textNode = Array.from(article.querySelectorAll?.(textSelector) || []).find((node) => ownedByArticle(node, article))
      || Array.from(article.querySelectorAll?.('div[lang][dir="auto"]') || []).find((node) => ownedByArticle(node, article))
      || article.querySelector?.(textSelector);
    const time = Array.from(article.querySelectorAll?.("time[datetime]") || [])
      .find((node) => ownedByArticle(node, article));
    const timestamp = Number(articleAttribute(article, "data-xrc-created-at")) || Date.parse(time?.getAttribute?.("datetime") || "");
    const replyToHandles = replyToHandlesFromArticle(article);
    const identity = rootIdentityFromArticle(article, id);
    const proof = replyToHandles.length ? "reply" : identity.proof;
    return {
      id,
      authorHandle: handleFromHref(href),
      text: ownedByArticle(textNode, article) ? nodeText(textNode) : "",
      timestamp: Number.isFinite(timestamp) ? timestamp : null,
      semantic: Boolean(article.matches?.(SEMANTIC_ARTICLES) && article.getAttribute("data-testid") !== "tweet"),
      replyToHandles,
      isReply: proof === "reply",
      originalProof: proof === "original",
      conversationId: identity.conversationId,
      inReplyTo: identity.inReplyTo
    };
  }

  function conversationTweetNodes(rootNode) {
    const main = rootNode?.querySelector?.('[data-testid="primaryColumn"]') || rootNode?.querySelector?.("main") || rootNode?.body || rootNode;
    const selector = main?.querySelector?.(SEMANTIC_ARTICLES) ? ARTICLE_SELECTOR : '[data-testid="tweet"]';
    return Array.from(main?.querySelectorAll?.(selector) || []).filter(isConversationArticle);
  }

  function conversationObservation(articles, replyId, ownHandle) {
    const tweets = Array.from(articles).filter(isConversationArticle).map(tweetFromArticle);
    const targetIndex = tweets.findIndex((tweet) => tweet.id === String(replyId));
    const own = normalizeHandle(ownHandle);
    return {
      count: tweets.length,
      targetSeen: targetIndex >= 0,
      earlierOwnSeen: targetIndex > 0 && tweets.slice(0, targetIndex).some((tweet) => tweet.authorHandle === own)
    };
  }

  function ancestorsThrough(tweets, index) {
    return tweets.slice(0, index + 1);
  }

  function conversationAligned(tweets, rootId) {
    if (!rootId) return false;
    return tweets.every((tweet) => !tweet.conversationId || tweet.conversationId === rootId);
  }

  // On the new layout, adjacent articles can be unrelated recommendations.
  // Only an explicit, complete parent chain can establish a dialogue.
  function verifiedSemanticChain(chain, own) {
    if (!chain.some((tweet) => tweet.semantic)) return true;
    if (!own || chain.at(-2)?.authorHandle !== own || new Set(chain.map((tweet) => tweet.id)).size !== chain.length) return false;
    return chain.every((tweet, index) => {
      if (!tweet.id || !tweet.authorHandle || tweet.conversationId !== chain[0].id) return false;
      if (!index) return tweet.originalProof && !tweet.inReplyTo;
      const parent = chain[index - 1];
      return tweet.inReplyTo === parent.id
        && (!tweet.replyToHandles.length || tweet.replyToHandles.includes(parent.authorHandle))
        && (!parent.timestamp || !tweet.timestamp || parent.timestamp <= tweet.timestamp);
    });
  }

  function hasMissingParent(tweets) {
    const ids = new Set(tweets.map((tweet) => tweet.id).filter(Boolean));
    return tweets.some((tweet) => tweet.inReplyTo && !ids.has(tweet.inReplyTo));
  }

  function originalAuthorsBefore(tweets, index) {
    const authors = [];
    for (const tweet of tweets.slice(0, index)) {
      const author = normalizeHandle(tweet.authorHandle);
      if (tweet.originalProof !== true || !author) continue;
      if (!authors.includes(author)) authors.push(author);
    }
    return authors;
  }

  function findConversation(articles, replyId, ownHandle, replyAuthor = "", pageStatusId = "") {
    const tweets = Array.from(articles)
      .filter(isConversationArticle)
      .map(tweetFromArticle);
    const index = tweets.findIndex((tweet) => tweet.id === String(replyId));
    if (index < 0) return null;
    const reply = tweets[index];
    if (tweets.some((tweet, i) => i !== index && tweet.id === reply.id && (reply.semantic || tweet.semantic))) return null;
    const author = normalizeHandle(replyAuthor);
    if (!reply.text || (author && reply.authorHandle !== author)) return null;
    const own = normalizeHandle(ownHandle);
    const pageId = String(pageStatusId || "");
    const pageAligned = !pageId || pageId === String(replyId);
    for (let i = index - 1; i >= 0; i -= 1) {
      if (tweets[i].authorHandle === own && tweets[i].text) {
        const rootPost = tweets[0] || null;
        const chain = ancestorsThrough(tweets, index);
        const originalAuthors = originalAuthorsBefore(tweets, index);
        const rootHandle = normalizeHandle(rootPost?.authorHandle);
        const aligned = Boolean(rootPost?.id && conversationAligned(chain, rootPost.id) && !hasMissingParent(chain)
          && verifiedSemanticChain(chain, own));
        // The first loaded post is the root only with positive proof that it
        // starts the conversation. A foreign original anywhere above the
        // notification means this is not the active account's thread.
        const rootSettled = Boolean(pageAligned && aligned && rootHandle
          && rootPost.originalProof === true && rootPost.isReply !== true
          && originalAuthors.every((handle) => handle === rootHandle));
        const ownThread = Boolean(rootSettled && rootHandle === own
          && originalAuthors.every((handle) => handle === own));
        // The root post is not a reply round. Count our earlier replies on the
        // ancestor path before the notification being considered.
        const ownReplyCount = tweets.slice(1, index).filter((tweet) => tweet.authorHandle === own).length;
        const thread = chain.map(({ id, authorHandle, text }) => ({ id, authorHandle, text }));
        return {
          ownPost: tweets[i], reply, rootPost, ownThread, rootSettled, ownReplyCount, thread, originalAuthors
        };
      }
    }
    return null;
  }

  function foreignOriginalAuthor(conversation, ownHandle) {
    const own = normalizeHandle(ownHandle);
    return (conversation?.originalAuthors || []).some((handle) => {
      const author = normalizeHandle(handle);
      return author && author !== own;
    });
  }

  // Default: continued dialogue requires the active session to own the root post.
  // X 大互动智能体账号池内的账号可在别人原帖下继续来回，上限更高。
  function replyLimitReached(conversation, ownHandle) {
    const own = normalizeHandle(ownHandle);
    const root = conversation?.rootPost;
    const rootHandle = normalizeHandle(root?.authorHandle);
    const cap = dialogueReplyCap(ownHandle);
    const ownThread = Boolean(own && rootHandle && rootHandle === own);
    const agentForeign = Boolean(own && rootHandle && rootHandle !== own && isInteractionAgent(own));
    return Boolean(own && conversation?.rootSettled === true
      && rootIsEligibleOriginal(root)
      && (ownThread || agentForeign)
      && (!ownThread || !foreignOriginalAuthor(conversation, own))
      && Number(conversation?.ownReplyCount) >= cap);
  }

  function allowsContinuedDialogue(conversation, ownHandle) {
    if (!conversation || conversation.rootSettled !== true) return false;
    const own = normalizeHandle(ownHandle);
    const root = conversation.rootPost;
    const rootHandle = normalizeHandle(root?.authorHandle);
    if (!own || !rootHandle) return false;
    const ownThread = rootHandle === own;
    const agentForeign = !ownThread && isInteractionAgent(own);
    if (!ownThread && !agentForeign) return false;
    if (ownThread && foreignOriginalAuthor(conversation, own)) return false;
    if (!rootIsEligibleOriginal(root)) return false;
    if (replyLimitReached(conversation, ownHandle)) return false;
    return true;
  }

  if (root.chrome?.runtime?.onMessage && root.document) {
    let ancestorScrollAttempted = false;
    if (new URL(root.location.href).searchParams.get("xrcContext") === "1") {
      try { root.sessionStorage.setItem("xrcContextTab", "1"); } catch (error) {}
    }
    root.chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message?.type !== "xrc-context-read") return false;
      if (!root.location.pathname.endsWith(`/status/${message.replyId}`)) {
        sendResponse({ ok: true, context: null });
        return false;
      }
      try { root.document.dispatchEvent(new CustomEvent("xrc-thread-proof")); } catch (error) {}
      const articles = conversationTweetNodes(root.document);
      const observation = conversationObservation(articles, message.replyId, message.ownHandle);
      const pageStatusId = statusId(root.location?.pathname);
      const context = findConversation(articles, message.replyId, message.ownHandle, message.replyAuthor, pageStatusId);
      if (observation.targetSeen && context?.rootSettled !== true && !ancestorScrollAttempted) {
        ancestorScrollAttempted = true;
        try {
          if (root.document.scrollingElement) root.document.scrollingElement.scrollTop = 0;
          root.scrollTo?.(0, 0);
        } catch (error) {}
      }
      sendResponse({
        ok: true,
        context,
        observation
      });
      return false;
    });
  }

  const api = {
    statusId,
    handleFromHref,
    normalizeHandle,
    conversationTweetNodes,
    conversationObservation,
    findConversation,
    dialogueReplyCap,
    isInteractionAgent,
    replyLimitReached,
    allowsContinuedDialogue
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.XrcNotificationContext = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
