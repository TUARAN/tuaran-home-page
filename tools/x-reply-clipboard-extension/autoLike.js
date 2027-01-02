(function (root) {
  "use strict";

  const RATE_LIMIT_WARNING = /(?:rate limit|daily limit|too many requests|(?:exceeded|reached) (?:your |the )?(?:daily )?limit|limit exceeded|too many likes|操作过于频繁|操作太频繁|超出限制|超过限制|达到上限|点赞次数.*上限)/iu;
  const AUTOMATION_WARNING = /(?:Your account may not be allowed to perform this action|This request looks like it might be automated|unusual activity|temporarily restricted|cannot like|请求似乎可能是自动化操作|疑似自动化|点赞受限|账号受限)/iu;
  const HISTORY_LIMIT = 3000;
  const RATE_LIMIT_COOLDOWNS_MS = [60 * 60 * 1000, 2 * 60 * 60 * 1000, 6 * 60 * 60 * 1000];
  const RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;
  const LIKE_CONFIRM_STABLE_POLLS = 5;

  const TWEETS = '[data-testid="tweet"], article[role="article"][data-href], [role="article"][data-href] > article[role="none"]';
  const POST_BOUNDARY = 'article, [data-testid="tweet"], [role="article"], [data-testid="quoteTweet"], [role="link"]';
  const EXCLUDED = '[data-testid="placementTracking"], [hidden], [inert], [aria-hidden="true"], aside, [role="complementary"], #x-reply-clipboard-panel';
  const AD_LABEL = /^(?:Ad|Promoted|Sponsored|广告|廣告|推广|推廣|赞助|贊助)$/iu;
  const LIKE_LABEL = /^(?:[\d,.]+[KMB万萬亿億]?\s*(?:likes?|(?:次|个|個)?\s*(?:喜欢|喜歡|点赞|讚|赞))\s*[.。,，]\s*)?(Like|Unlike|(?:取消)?(?:喜欢|喜歡|点赞|讚|赞))$/iu;

  // X can put the canonical URL on a wrapper outside the actual post.
  function postContainer(article) {
    const parent = article?.parentNode;
    return article?.getAttribute?.('role') === 'none' && parent?.getAttribute?.('role') === 'article' ? parent : article;
  }

  function eligiblePost(article) {
    const container = postContainer(article);
    if (!article || article.isConnected === false || article.closest?.(EXCLUDED)
      || container.parentNode?.closest?.(POST_BOUNDARY)) return false;
    if (AD_LABEL.test(container.getAttribute?.('aria-label') || '')) return false;
    return ![...(container.querySelectorAll?.('[data-testid="socialContext"], [data-testid="promotedIndicator"], span, [aria-label="Ad"], [aria-label="广告"]') || [])]
      .some((node) => node.getAttribute('data-testid') === 'promotedIndicator'
        || AD_LABEL.test(node.getAttribute('aria-label') || node.textContent?.trim()));
  }

  function ownedBy(article, node) {
    return !node?.parentNode?.closest || node.parentNode.closest(POST_BOUNDARY) === article;
  }

  function statusId(href) {
    return String(href || '').match(/^(?:https:\/\/(?:www\.)?(?:x|twitter)\.com)?\/(?:\w+|i\/web)\/status\/(\d+)\/?(?:[?#].*)?$/iu)?.[1] || '';
  }

  function linkId(link) {
    return statusId(link?.getAttribute?.('href') || link?.href);
  }

  function tweetLink(article, id = '') {
    const timed = article?.querySelector('time')?.closest('a[href*="/status/"]');
    const matches = (link) => linkId(link) && (!id || linkId(link) === id) && ownedBy(article, link);
    if (matches(timed)) return timed;
    const selector = 'a[href*="/status/"]';
    const links = article?.querySelectorAll?.(selector) || [article?.querySelector(selector)];
    return [...links].find(matches) || null;
  }

  function tweetId(article) {
    const href = postContainer(article)?.getAttribute?.('data-href');
    return href == null ? linkId(tweetLink(article)) : statusId(href);
  }

  function likeState(article) {
    const selector = '[data-testid="like"], [data-testid="unlike"], button[aria-pressed][aria-label]';
    const candidates = article.querySelectorAll?.(selector);
    if (!candidates) {
      const unlike = article.querySelector('[data-testid="unlike"]');
      const button = unlike || article.querySelector('[data-testid="like"]');
      return button ? { button, liked: Boolean(unlike), legacy: true } : null;
    }
    let state = null;
    for (const button of candidates) {
      if (!button || !ownedBy(article, button) || button.closest?.(EXCLUDED)) continue;
      const testId = button.getAttribute?.('data-testid');
      const pressed = button.getAttribute?.('aria-pressed');
      const action = button.getAttribute?.('aria-label')?.trim().match(LIKE_LABEL)?.[1];
      const legacy = testId === 'like' || testId === 'unlike';
      if (!legacy && (!action || testId)) continue;
      const unlike = /^(?:Unlike|取消)/iu.test(action);
      const liked = legacy ? testId === 'unlike' : unlike;
      if (state || button.disabled || button.closest?.('[disabled], [aria-disabled="true"]')
        || ((!legacy || pressed != null) && pressed !== String(liked))
        || (action && unlike !== liked)) return null;
      state = { button, liked, legacy };
    }
    return state;
  }

  function likeButton(article) {
    const state = eligiblePost(article) && likeState(article);
    return state && !state.liked ? state.button : null;
  }

  function viewsDialog(doc) {
    return [...doc.querySelectorAll('[role="dialog"], [aria-modal="true"]')].find((node) => {
      const text = String(node.textContent || '').replace(/\s+/gu, ' ').trim();
      return (/\bViews\b/iu.test(text) && /Times this post was seen/iu.test(text))
        || /查看次数|这条帖子被查看|次浏览/u.test(text);
    }) || null;
  }

  function pressControl(node) {
    if (!node) return false;
    const view = node.ownerDocument?.defaultView;
    const rect = node.getBoundingClientRect?.() || { left: 0, top: 0, width: 1, height: 1 };
    const init = {
      bubbles: true,
      cancelable: true,
      view,
      button: 0,
      clientX: rect.left + Math.max(rect.width, 1) / 2,
      clientY: rect.top + Math.max(rect.height, 1) / 2
    };
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      const EventClass = type.startsWith('pointer') && typeof view?.PointerEvent === 'function' ? view.PointerEvent : view?.MouseEvent;
      if (EventClass) node.dispatchEvent(new EventClass(type, init));
    }
    node.click?.();
    return true;
  }

  function viewsCloseButton(dialog) {
    const close = dialog.querySelector?.('[data-testid="app-bar-close"], [aria-label="Close"], [aria-label="关闭"]');
    if (close) return close;
    return [...dialog.querySelectorAll('button, [role="button"]')]
      .find((button) => /^(?:Dismiss|Got it|知道了|关闭)$/iu.test(String(button.innerText || button.textContent || '').replace(/\s+/gu, ' ').trim())) || null;
  }

  function dismissViewsDialog(doc) {
    const dialog = viewsDialog(doc);
    if (!dialog) return false;
    return pressControl(viewsCloseButton(dialog));
  }

  function restrictionAlerts(doc) {
    return [...doc.querySelectorAll('[role="alert"], [role="dialog"], [data-testid="toast"], [data-testid="error-detail"]')]
      .filter((node) => !node.hidden && node.getAttribute?.('aria-hidden') !== 'true'
        && !node.closest?.('#x-reply-clipboard-panel, [hidden], [aria-hidden="true"]'));
  }

  function restrictionSnapshot(doc) {
    return new Map(restrictionAlerts(doc).map((node) => [node, String(node.textContent || '').trim()]));
  }

  function restrictionKind(doc, before = null) {
    const alerts = restrictionAlerts(doc).filter((node) => !before || before.get(node) !== String(node.textContent || '').trim());
    if (alerts.some((node) => AUTOMATION_WARNING.test(node.textContent || ''))) return 'automation';
    return alerts.some((node) => RATE_LIMIT_WARNING.test(node.textContent || '')) ? 'rate' : '';
  }

  function restrictionVisible(doc) { return Boolean(restrictionKind(doc)); }

  function createController({ document: doc, window: win, storage, onUpdate = () => {}, onLike = () => {}, onLimit = () => {}, accountKey = 'default', target = 'both', pace = 'medium', unlimited = false, now = Date.now, rateLimitCooldowns = RATE_LIMIT_COOLDOWNS_MS }) {
    const selectedTarget = ['posts', 'replies'].includes(target) ? target : 'both';
    const storageKey = `xrcAutoLikeSeen:${accountKey}${selectedTarget === 'both' ? '' : `:${selectedTarget}`}`;
    // Previous cooldowns could come from an unrelated or already-dismissed page alert.
    const cooldownKey = `xrcAutoLikeCooldownV2:${accountKey}`;
    const seen = new Set();
    let running = false;
    let stopping = false;
    let count = 0;
    let unconfirmed = 0;
    let posts = 0;
    let status = selectedTarget === 'posts' ? '待命。手动开始后，点赞首页帖子。' : selectedTarget === 'replies' ? '待命。手动开始后，点赞帖子评论。' : '待命。手动开始后，依次处理首页帖子及评论。';
    let work = null;
    let interactionUntil = 0;
    let cooldownUntil = 0;
    let cooldownReason = 'rate';
    let rateLimitRetries = 0;
    let lastLimitedAt = 0;
    let lingeringWarningFailures = 0;
    const loopApi = root.XReplyClipboardLoop;
    const unlimitedMode = Boolean(unlimited);
    let runPlan = null;
    let runCount = 0;
    let completedRounds = 0;
    let roundWaitUntil = 0;
    let cycleUntil = 0;
    let runComplete = false;

    const newRunPlan = () => loopApi?.createRunPlan?.(Math.random, pace) || { rounds: 1, roundTargets: [30], total: 30 };

    const snapshot = () => ({ running, stopping, count, unconfirmed, posts, status, cooldownUntil: Math.max(cooldownUntil, cycleUntil), rateLimitRetries, runPlan, runCount, completedRounds });
    const update = (message) => {
      if (message) status = message;
      onUpdate(snapshot());
    };
    const wait = (ms) => root.XInteractionTimer?.wait?.(ms) || new Promise((resolve) => win.setTimeout(resolve, ms));
    const active = () => running && !stopping && !runComplete;
    const restrictionError = (kind) => kind === 'automation'
      ? Object.assign(new Error('X 提示疑似自动化或账号受限'), { xrcAutomationLimit: true })
      : Object.assign(new Error('X 提示点赞次数受限'), { xrcRateLimit: true });
    const pauseForInteraction = (ms = 2500) => {
      if (active()) interactionUntil = Math.max(interactionUntil, Date.now() + ms);
    };
    const waitForInteraction = async () => {
      while (active() && Date.now() < interactionUntil) {
        await wait(Math.min(200, interactionUntil - Date.now()));
      }
    };
    const primary = () => doc.querySelector('[data-testid="primaryColumn"]') || doc.querySelector('main');
    const tweets = () => [...(primary()?.querySelectorAll(TWEETS) || [])].filter(eligiblePost);

    async function clearViewsDialog() {
      if (!viewsDialog(doc)) return;
      for (let attempt = 0; attempt < 3 && viewsDialog(doc); attempt += 1) {
        if (!dismissViewsDialog(doc)) break;
        await wait(200);
      }
      if (!viewsDialog(doc)) update('已关闭 X 的 Views 弹窗，继续点赞');
    }

    async function loadHistory() {
      try {
        const value = (await storage.get(storageKey))?.[storageKey];
        for (const id of Array.isArray(value) ? value : []) if (/^\d+$/u.test(String(id))) seen.add(String(id));
      } catch (error) {
        update('无法读取点赞记录，本次按页面状态继续');
      }
    }

    async function readCooldown() {
      try {
        const saved = (await storage.get(cooldownKey))?.[cooldownKey];
        if (Number(saved?.lastLimitedAt) > lastLimitedAt) {
          lastLimitedAt = Number(saved.lastLimitedAt);
          rateLimitRetries = Math.max(0, Number(saved.retries) || 0);
        }
        const savedUntil = Number(saved?.until) || 0;
        if (savedUntil > now() && savedUntil >= cooldownUntil) {
          cooldownUntil = savedUntil;
          cooldownReason = saved?.reason === 'automation' ? 'automation' : 'rate';
        }
        if (lastLimitedAt && now() - lastLimitedAt >= RATE_LIMIT_WINDOW_MS && saved?.reason !== 'automation') {
          cooldownUntil = 0;
          rateLimitRetries = 0;
          lastLimitedAt = 0;
        }
      } catch (error) {
        throw new Error('无法读取点赞冷却记录，已停止以免连续触发限制');
      }
    }

    async function waitForCooldown() {
      let displayedMinutes = -1;
      while (active() && cooldownUntil > now()) {
        const remainingMinutes = Math.ceil((cooldownUntil - now()) / 60000);
        if (remainingMinutes !== displayedMinutes) {
          displayedMinutes = remainingMinutes;
          const reason = cooldownReason === 'automation' ? 'X 提示疑似自动化或账号受限' : 'X 点赞次数受限';
          update(`${reason}，${remainingMinutes} 分钟后自动重试；可随时停止`);
        }
        await wait(Math.min(1000, Math.max(1, cooldownUntil - now())));
      }
      if (active() && cooldownUntil) {
        cooldownUntil = 0;
        update('点赞冷却结束，继续检查未处理的内容');
      }
    }

    async function coolDownAfterRestriction(kind) {
      await readCooldown();
      if (!active()) return;
      if (cooldownUntil > now()) {
        runComplete = true;
        cycleUntil = cooldownUntil;
        update('本次点赞任务遇到 X 限制，已结束本次轮次；冷却后重新排班');
        return;
      }
      try { onLimit(accountKey, selectedTarget, kind === 'automation' ? 'automation-restricted' : 'rate-limited'); } catch (error) { /* Monitoring must not stop the task. */ }
      rateLimitRetries += 1;
      lastLimitedAt = now();
      cooldownReason = kind;
      cooldownUntil = now() + (kind === 'automation'
        ? (root.XReplyClipboardLoop?.automationCooldownMs?.(rateLimitRetries) || rateLimitRetries * 600000)
        : (rateLimitCooldowns[rateLimitRetries - 1] || RATE_LIMIT_WINDOW_MS));
      try {
        await storage.set({ [cooldownKey]: { until: cooldownUntil, retries: rateLimitRetries, lastLimitedAt, reason: cooldownReason } });
      } catch (error) {
        throw new Error('无法保存点赞冷却时间，已停止以免连续触发限制');
      }
      runComplete = true;
      cycleUntil = cooldownUntil;
      update('本次点赞任务遇到 X 限制，已结束本次轮次；冷却后重新排班');
    }

    async function markSeen(id) {
      if (seen.has(id)) return;
      seen.add(id);
      if (seen.size > HISTORY_LIMIT) seen.delete(seen.values().next().value);
      try { await storage.set({ [storageKey]: [...seen] }); } catch (error) { /* 页面上的 Like 状态仍可去重。 */ }
    }

    async function like(article, id) {
      if (!active()) return;
      while (active() && roundWaitUntil > now()) await wait(Math.min(1000, roundWaitUntil - now()));
      if (roundWaitUntil && roundWaitUntil <= now()) roundWaitUntil = 0;
      await readCooldown();
      await waitForCooldown();
      await waitForInteraction();
      if (!active()) return;
      await clearViewsDialog();
      const activeRestriction = restrictionKind(doc);
      if (activeRestriction) throw restrictionError(activeRestriction);
      if (!active() || !id || seen.has(id) || tweetId(article) !== id || !eligiblePost(article)) return;
      const initial = likeState(article);
      if (!initial || initial.liked) return;
      const { button } = initial;
      const confirmed = () => {
        const current = initial.legacy ? tweets().find((item) => tweetId(item) === id) : article;
        if (!current || current.isConnected === false || tweetId(current) !== id || primary()?.contains?.(current) === false) return false;
        const state = likeState(current);
        return state?.liked && state.legacy === initial.legacy && (initial.legacy || state.button === button);
      };
      const skipUnconfirmed = async (message) => {
        unconfirmed += 1;
        await markSeen(id);
        update(message);
      };
      const alertsBeforeClick = restrictionSnapshot(doc);
      try { button.click(); } catch (error) {
        return skipUnconfirmed('当前点赞按钮暂时不可用，继续下一条');
      }
      let stableConfirmed = 0;
      let warning = '';
      for (let attempt = 0; active() && attempt < 20; attempt += 1) {
        await wait(250);
        if (!active()) return;
        await clearViewsDialog();
        warning = restrictionKind(doc, alertsBeforeClick) || restrictionKind(doc);
        if (warning) break;
        if (confirmed()) {
          stableConfirmed += 1;
          if (stableConfirmed >= LIKE_CONFIRM_STABLE_POLLS) break;
        } else stableConfirmed = 0;
      }
      if (warning) {
        lingeringWarningFailures = 0;
        throw restrictionError(warning);
      }
      if (stableConfirmed < LIKE_CONFIRM_STABLE_POLLS) {
        const lingeringWarning = restrictionKind(doc);
        lingeringWarningFailures = lingeringWarning ? lingeringWarningFailures + 1 : 0;
        if (lingeringWarningFailures >= 2) {
          lingeringWarningFailures = 0;
          throw restrictionError(lingeringWarning);
        }
        return skipUnconfirmed('这条点赞结果暂未显示，继续下一条');
      }
      await wait(500);
      if (!active()) return;
      const finalWarning = restrictionKind(doc, alertsBeforeClick) || restrictionKind(doc);
      if (finalWarning) throw restrictionError(finalWarning);
      if (!confirmed()) return skipUnconfirmed('点赞按钮没有保持成功状态，未计入已确认点赞');
      lingeringWarningFailures = 0;
      count += 1;
      runCount += 1;
      const completedTarget = runPlan?.roundTargets?.[completedRounds] || runPlan?.total || 30;
      const completedBefore = (runPlan?.roundTargets || []).slice(0, completedRounds).reduce((sum, value) => sum + value, 0);
      if (runCount - completedBefore >= completedTarget) {
        completedRounds += 1;
        if (completedRounds >= (runPlan?.rounds || 1)) runComplete = true;
        else roundWaitUntil = now() + (unlimitedMode ? 1000 : (loopApi?.scheduleProfile?.(pace)?.roundIntervalSeconds || 5) * 1000);
      }
      try { onLike(id, accountKey, selectedTarget); } catch (error) { /* Daily report must not stop liking. */ }
      update(runComplete
        ? (unlimitedMode
          ? `不限速 · 本组已确认 ${runCount} 个点赞，继续`
          : `本次 ${runPlan?.rounds || 1} 轮已完成，确认 ${runCount} 个点赞`)
        : `${unlimitedMode ? '不限速 · ' : ''}第 ${completedRounds + 1}/${runPlan?.rounds || 1} 轮，本次确认 ${runCount}/${runPlan?.total || 30} 个点赞`);
    }

    async function waitForPath(test, timeout = 9000) {
      const end = Date.now() + timeout;
      while (active() && Date.now() < end) {
        await clearViewsDialog();
        if (test(win.location.pathname) && tweets().length) return true;
        await wait(300);
      }
      return false;
    }

    async function returnHome() {
      if (!active() || /^\/(?:home)?\/?$/u.test(win.location.pathname)) return;
      await waitForInteraction();
      if (!active()) return;
      await clearViewsDialog();
      const home = doc.querySelector('a[data-testid="AppTabBar_Home_Link"], a[href="/home"]');
      if (!home) throw new Error('找不到首页入口，自动点赞已停止');
      home.click();
      if (!await waitForPath((path) => path === '/home' || path === '/')) {
        throw new Error('返回首页超时，自动点赞已停止');
      }
      await wait(700);
    }

    async function processThread(link, rootId) {
      await waitForInteraction();
      if (!active()) return;
      await clearViewsDialog();
      if (!active() || link.isConnected === false || linkId(link) !== rootId) return;
      link.click();
      if (!await waitForPath((path) => statusId(path) === rootId)) {
        throw new Error('帖子评论页加载超时，自动点赞已停止');
      }
      await wait(700);
      let stalled = 0;
      let previousSize = -1;
      const threadSeen = new Set();
      const expanded = new WeakSet();
      while (active() && stalled < 3) {
        await waitForInteraction();
        if (!active()) break;
        const moreReplies = [...(primary()?.querySelectorAll('button, [role="button"]') || [])]
          .filter((button) => !expanded.has(button) && /^(?:Show (?:\d+ )?more replies|Show additional replies(?:,.*)?|显示(?:\d+条)?更多回复|查看更多回复|展开更多回复)$/iu.test((button.textContent || '').trim()))
          .slice(0, 2);
        moreReplies.forEach((button) => { expanded.add(button); button.click(); });
        if (moreReplies.length) await wait(500);
        for (const article of tweets()) {
          if (!active()) break;
          const id = tweetId(article);
          if (!id || threadSeen.has(id)) continue;
          threadSeen.add(id);
          if (id !== rootId) await like(article, id);
        }
        if (threadSeen.size === previousSize && !moreReplies.length) stalled += 1;
        else stalled = 0;
        previousSize = threadSeen.size;
        await waitForInteraction();
        if (!active()) break;
        win.scrollBy(0, Math.max(700, win.innerHeight || 700));
        await wait(900);
      }
      await returnHome();
    }

    async function run() {
      if (!/^\/(?:home)?\/?$/u.test(win.location.pathname)) throw new Error('请在首页启动自动点赞');
      await loadHistory();
      await readCooldown();
      let stalled = 0;
      while (running && !stopping) {
        if (runComplete) {
          if (unlimitedMode) {
            cycleUntil = 0;
            update(`不限速 · 已确认 ${count} 个点赞，立即开始下一组`);
          } else {
            if (cycleUntil <= now()) cycleUntil = now() + (loopApi?.randomCycleDelayMs?.(Math.random, pace) || 30 * 60000);
            update(cooldownUntil > now()
              ? '本次点赞已结束，X 限制冷却中；等待其他任务运行'
              : `本次 ${runPlan?.rounds || 1} 轮已完成，等待下次排班`);
            while (running && !stopping && cycleUntil > now()) await wait(Math.min(1000, cycleUntil - now()));
            if (!running || stopping) break;
            cycleUntil = 0;
          }
          runPlan = newRunPlan();
          runCount = 0;
          completedRounds = 0;
          roundWaitUntil = 0;
          runComplete = false;
          update(unlimitedMode ? '不限速 · 新一组点赞开始' : '新的一次点赞计划开始');
        }
        try {
          await waitForCooldown();
          if (!active()) break;
          await clearViewsDialog();
          if (!/^\/(?:home)?\/?$/u.test(win.location.pathname)) await returnHome();
          let found = false;
          for (const article of tweets()) {
            if (!active()) break;
            const id = tweetId(article);
            if (!id || seen.has(id)) continue;
            const link = selectedTarget === 'posts' ? null : tweetLink(article, id);
            if (selectedTarget === 'replies' && !link) continue;
            found = true;
            if (selectedTarget !== 'replies') await like(article, id);
            if (!active()) {
              if (runComplete) { posts += 1; await markSeen(id); }
              break;
            }
            if (link && link.isConnected !== false && linkId(link) === id) {
              update(`正在查看第 ${posts + 1} 个帖子的评论`);
              await processThread(link, id);
            }
            if (!active()) {
              if (runComplete) { posts += 1; await markSeen(id); }
              break;
            }
            posts += 1;
            await markSeen(id);
            update(`已确认 ${count} 个点赞，已查看 ${posts} 个帖子${unconfirmed ? ` · ${unconfirmed} 个未确认已跳过` : ''}`);
            if (selectedTarget !== 'posts') break; // 返回首页后，旧的 article 节点已失效。
          }
          stalled = found ? 0 : stalled + 1;
          if (stalled >= 5) {
            update('首页暂时没有新帖子，稍后继续扫描');
            await wait(4000);
            stalled = 0;
          }
          await waitForInteraction();
          if (!active()) {
            if (runComplete) continue;
            break;
          }
          win.scrollBy(0, Math.max(700, win.innerHeight || 700));
          await wait(1000);
        } catch (error) {
          if (error?.xrcViewsDialog) {
            runComplete = true;
            cycleUntil = now() + 60000;
            update('Views 弹窗暂时无法关闭，已让出本次点赞任务；稍后再试');
            continue;
          }
          if (error?.xrcRateLimit) {
            await coolDownAfterRestriction('rate');
            stalled = 0;
            continue;
          }
          if (error?.xrcAutomationLimit) {
            await coolDownAfterRestriction('automation');
            stalled = 0;
            continue;
          }
          stalled = 0;
          update('页面暂时没有准备好，2 秒后继续扫描');
          await wait(2000);
        }
      }
    }

    function start() {
      if (work) return work;
      runPlan = newRunPlan();
      runCount = 0;
      completedRounds = 0;
      roundWaitUntil = 0;
      cycleUntil = 0;
      runComplete = false;
      running = true;
      stopping = false;
      update(unlimitedMode ? '不限速 · 正在读取首页帖子…' : '正在读取首页帖子…');
      work = run().catch((error) => update(error?.message || '自动点赞异常，已停止'))
        .finally(() => { running = false; stopping = false; work = null; onUpdate(snapshot()); });
      return work;
    }

    function stop() {
      if (!running) return;
      stopping = true;
      running = false;
      update('已停止自动点赞');
    }

    function startNow() {
      if (!running || stopping || cooldownUntil <= now()) return false;
      cooldownUntil = 0;
      update('手动开始，正在继续检查点赞任务');
      return true;
    }

    return { start, stop, startNow, snapshot, pauseForInteraction };
  }

  const api = { createController, tweetId, likeButton, dismissViewsDialog, restrictionVisible, restrictionKind };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.XInteractionAutoLike = api;
})(typeof globalThis === 'object' ? globalThis : this);
