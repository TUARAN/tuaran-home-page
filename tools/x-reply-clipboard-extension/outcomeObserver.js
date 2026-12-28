(function (root) {
  "use strict";

  // #939 动作效果回查：只读当前已经打开的页面，不点击、不滚动、不跳转。
  // - 自己主页 /<me>：粉丝数、关注数（完整数字优先；超过一万后 X 只显示「10.7K」「1.2万」等缩写，按约数采集并标记）。
  // - 自己的粉丝列表 /<me>/followers、/<me>/verified_followers：页面上加载出来的粉丝账号。
  // - 任何页面上出现的自己评论（插件发出、已知 id 的那些）：回复数和点赞数。
  // 读数交给后台暂存，随下一次回执上报。

  const SCAN_MS = 4000;
  const KNOWN_REFRESH_MS = 5 * 60 * 1000;
  const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
  const RESERVED = new Set(["home", "explore", "notifications", "messages", "i", "settings", "search", "compose", "login", "logout", "tos", "privacy"]);

  function textOf(node) {
    return String(node?.innerText || node?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function lower(value) {
    return String(value || "").replace(/^@+/u, "").trim().toLowerCase();
  }

  function currentAccountHandle(doc) {
    const account = doc.querySelector?.('[data-testid="SideNav_AccountSwitcher_Button"]');
    const match = textOf(account).match(/@([A-Za-z0-9_]{1,15})/);
    if (match) return lower(match[1]);
    const href = doc.querySelector?.('[data-testid="AppTabBar_Profile_Link"], a[aria-label="Profile"], a[aria-label="个人资料"]')?.getAttribute?.("href") || "";
    return lower(href.match(/^\/([A-Za-z0-9_]{1,15})(?:\/|$)/)?.[1] || "");
  }

  /** 只收完整整数（可带千分位）；与 approximateCount 分开，完整整数可直接比较。 */
  function exactCount(text) {
    const match = String(text || "").replace(/\s+/g, " ").trim().match(/^([\d,，]+)(?![\d.,，KkMmBb万亿])/u);
    if (!match) return null;
    const digits = match[1].replace(/[,，]/g, "");
    if (!/^\d{1,9}$/.test(digits)) return null;
    return Number(digits);
  }

  /** 解析 X 的缩写数字（如 10.7K、1.2万），返回四舍五入后的整数；无法识别返回 null。 */
  function approximateCount(text) {
    const raw = String(text || "").replace(/\s+/g, " ").trim();
    const match = raw.match(/^([\d,，]+(?:\.\d+)?)\s*([KkMmBb万亿])(?![A-Za-z0-9.,，KkMmBb万亿])/u);
    if (!match) return null;
    const base = Number(match[1].replace(/[,，]/g, ""));
    const scale = { k: 1e3, m: 1e6, b: 1e9, 万: 1e4, 亿: 1e8 }[match[2].toLowerCase()];
    if (!Number.isFinite(base) || !scale) return null;
    const value = Math.round(base * scale);
    if (!Number.isSafeInteger(value) || value < 0 || value > 1e9) return null;
    return value;
  }

  function readCount(text) {
    const exact = exactCount(text);
    if (exact != null) return { value: exact, approximate: false };
    const approximate = approximateCount(text);
    if (approximate != null) return { value: approximate, approximate: true };
    return null;
  }

  function profileCounts(doc, me) {
    const linkCount = (paths) => {
      for (const path of paths) {
        for (const link of Array.from(doc.querySelectorAll?.(`a[href]`) || [])) {
          if (lower(link.getAttribute("href")) !== `/${me}/${path}`) continue;
          const value = readCount(textOf(link));
          if (value) return value;
        }
      }
      return null;
    };
    const followers = linkCount(["verified_followers", "followers"]);
    if (!followers) return null;
    const following = linkCount(["following"]);
    const counts = { count: followers.value, following: following?.value ?? null };
    if (followers.approximate) counts.followersApproximate = true;
    if (following?.approximate) counts.followingApproximate = true;
    return counts;
  }

  function profileIdentity(doc, me) {
    const user = doc.querySelector?.('[data-testid="UserName"]');
    const nameText = textOf(user);
    const displayName = (nameText.split("\n")[0] || nameText).replace(/@[A-Za-z0-9_]{1,15}.*/, "").trim().slice(0, 60);
    const avatarUrl = doc.querySelector?.('a[href="/' + me + '/photo"] img, [data-testid="UserAvatar-Container-' + me + '"] img, [data-testid^="UserAvatar-Container"] img')?.src || "";
    const bio = textOf(doc.querySelector?.('[data-testid="UserDescription"]')).slice(0, 160);
    return { displayName, avatarUrl, bio };
  }

  function followerHandles(doc, me) {
    const handles = new Set();
    for (const cell of Array.from(doc.querySelectorAll?.('[data-testid="UserCell"]') || [])) {
      const match = textOf(cell).match(/@([A-Za-z0-9_]{1,15})/);
      const handle = lower(match?.[1]);
      if (handle && handle !== me) handles.add(handle);
    }
    return [...handles];
  }

  function pageKind(pathname, me) {
    const parts = String(pathname || "").split("/").filter(Boolean).map(lower);
    if (!me || !parts.length || parts[0] !== me) return "";
    if (parts.length === 1) return "profile";
    if (parts.length === 2 && (parts[1] === "followers" || parts[1] === "verified_followers")) return "followers";
    return "";
  }

  function readOwnReplies(doc, me, known, now) {
    const read = root.XrcPrunePosts?.readPostMetrics;
    if (typeof read !== "function" || !known.size) return [];
    const posts = [];
    for (const article of Array.from(doc.querySelectorAll?.('article[data-testid="tweet"]') || [])) {
      const metrics = read(article, me, now);
      if (!metrics?.own || !known.has(metrics.id) || metrics.replies == null || metrics.likes == null) continue;
      posts.push({ id: metrics.id, postedAt: metrics.at || 0, replies: metrics.replies, likes: metrics.likes, observedAt: now });
    }
    return posts;
  }

  function createOutcomeObserver({ doc = root.document, location = root.location, send, clock = () => Date.now() } = {}) {
    let known = new Set();
    let knownFor = "";
    let knownAt = 0;
    const sentSightings = new Set();
    const sentPosts = new Map();
    let lastFollowers = "";
    let scope = "";

    async function refreshKnown(me, now) {
      if (knownFor === me && now - knownAt < KNOWN_REFRESH_MS) return;
      knownFor = me;
      knownAt = now;
      try {
        const response = await send({ type: "xrc-outcome-known-results", accountHandle: me });
        known = new Set(Array.isArray(response?.ids) ? response.ids.map(String) : []);
      } catch (error) {
        known = new Set();
      }
    }

    async function scan() {
      const me = currentAccountHandle(doc);
      if (!HANDLE_RE.test(me) || RESERVED.has(me)) return null;
      const expected = new URLSearchParams(location?.search || "").get("xrcOutcomeReadOnly");
      if (expected && me !== expected) return null;
      const now = clock();
      const nextScope = `${me}:${Math.floor((now + 8 * 3600000) / 86400000)}`;
      if (nextScope !== scope) {
        scope = nextScope; lastFollowers = ""; sentSightings.clear(); sentPosts.clear();
      }
      const observation = { accountHandle: me };
      const kind = pageKind(location?.pathname, me);

      if (kind === "profile") {
        const counts = profileCounts(doc, me);
        if (counts) {
          const identity = profileIdentity(doc, me);
          const profile = {
            ...identity,
            profileUrl: `https://x.com/${me}`,
            followers: counts.count,
            following: counts.following,
            observedAt: now
          };
          if (counts.followersApproximate) profile.followersApproximate = true;
          if (counts.followingApproximate) profile.followingApproximate = true;
          observation.profile = profile;
          const key = `${counts.count}:${counts.following}:${counts.followersApproximate ? 1 : 0}:${counts.followingApproximate ? 1 : 0}`;
          if (key !== lastFollowers) observation.followers = { ...counts, observedAt: now };
        }
      }
      if (kind === "followers") {
        const fresh = followerHandles(doc, me).filter((handle) => !sentSightings.has(handle));
        if (fresh.length) {
          observation.sightings = fresh.map((handle) => ({ handle, seenAt: now }));
        }
      }

      await refreshKnown(me, now);
      const posts = readOwnReplies(doc, me, known, now)
        .filter((post) => sentPosts.get(post.id) !== `${post.replies}:${post.likes}:${Math.floor(now / 3600000)}`);
      if (posts.length) {
        observation.posts = posts;
      }

      if (!observation.followers && !observation.sightings && !observation.posts) return null;
      try {
        const ack = await send({ type: "xrc-outcome-observation", observation });
        if (!ack?.ok) return null;
        if (observation.followers) {
          lastFollowers = `${observation.followers.count}:${observation.followers.following}:${observation.followers.followersApproximate ? 1 : 0}:${observation.followers.followingApproximate ? 1 : 0}`;
        }
        for (const item of observation.sightings || []) sentSightings.add(item.handle);
        for (const post of observation.posts || []) sentPosts.set(post.id, `${post.replies}:${post.likes}:${Math.floor(now / 3600000)}`);
      } catch (error) {
        return null;
      }
      return observation;
    }

    return { scan };
  }

  function install() {
    const chrome = root.chrome;
    if (!chrome?.runtime?.sendMessage || !root.document || root.__xrcOutcomeObserverInstalled) return;
    root.__xrcOutcomeObserverInstalled = true;
    const send = (message) => new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          void chrome.runtime.lastError;
          resolve(response || null);
        });
      } catch (error) {
        resolve(null);
      }
    });
    const observer = createOutcomeObserver({ send });
    let running = false;
    root.setInterval(() => {
      // 执行标签页常在后台，照样读；浏览器会把后台定时器放慢，开销很小。
      if (running) return;
      running = true;
      observer.scan().catch(() => null).finally(() => { running = false; });
    }, SCAN_MS);
  }

  const api = { createOutcomeObserver, exactCount, approximateCount, pageKind, followerHandles, profileCounts };
  root.XrcOutcomeObserver = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else install();
})(typeof globalThis !== "undefined" ? globalThis : this);
