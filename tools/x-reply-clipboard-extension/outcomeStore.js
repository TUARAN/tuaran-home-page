(function (root) {
  "use strict";

  // #939 动作效果回查：后台暂存插件在页面上顺带读到的粉丝数、粉丝列表和自己评论的数据，
  // 随下一次回执上报站点；站点回 outcomesSaved 后才删掉已送出的部分。
  // 只读当前页面已经加载出来的 DOM，不额外打开页面、不增加任何写操作。

  const STORAGE_KEY = "xrcActionOutcomes:v1";
  const DAY_MS = 24 * 60 * 60 * 1000;
  const RESULT_TTL_MS = 21 * DAY_MS;
  const RESULT_LIMIT = 3000;
  const PENDING_SIGHTINGS_LIMIT = 2000;
  const PENDING_POSTS_LIMIT = 400;
  // 站点每次最多收 200 / 100；插件每次再收紧，给日报、告警和事件留出 20000 字符的余量。
  const REPORT_SIGHTINGS = 120;
  const REPORT_POSTS = 40;
  const HANDLE_RE = /^[a-z0-9_]{1,15}$/;
  const POST_ID_RE = /^\d{5,25}$/;
  const REPLY_TASKS = new Set(["timeline-reply", "kol-reply", "notification-reply"]);

  function handleOf(value) {
    const handle = String(value || "").trim().replace(/^@+/u, "").toLowerCase();
    return HANDLE_RE.test(handle) && handle !== "default" ? handle : "";
  }

  function count(value) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number >= 0 ? number : null;
  }

  function emptyAccount() {
    return { results: [], followers: null, sightings: {}, posts: {} };
  }

  function createOutcomeStore(storage = root.chrome?.storage?.local, clock = () => Date.now()) {
    let chain = Promise.resolve();

    function serial(work) {
      const run = chain.then(work);
      chain = run.catch(() => {});
      return run;
    }

    async function readAll() {
      if (!storage?.get) return {};
      try {
        const stored = await storage.get(STORAGE_KEY);
        const value = stored?.[STORAGE_KEY];
        return value && typeof value === "object" ? value : {};
      } catch (error) {
        return {};
      }
    }

    async function writeAll(value) {
      if (!storage?.set) return;
      await storage.set({ [STORAGE_KEY]: value });
    }

    function account(all, handle) {
      const current = all[handle] && typeof all[handle] === "object" ? all[handle] : emptyAccount();
      return {
        results: Array.isArray(current.results) ? current.results : [],
        followers: current.followers && typeof current.followers === "object" ? current.followers : null,
        sightings: current.sightings && typeof current.sightings === "object" ? current.sightings : {},
        posts: current.posts && typeof current.posts === "object" ? current.posts : {}
      };
    }

    function pruneResults(results, now) {
      return results
        .filter((item) => POST_ID_RE.test(String(item?.id || "")) && now - (Number(item.at) || 0) < RESULT_TTL_MS)
        .slice(-RESULT_LIMIT);
    }

    /** 成功评论带回自己评论的 id，记下来，之后在页面上看到这条评论时读它的回复数。 */
    function rememberResult(event) {
      const handle = handleOf(event?.accountHandle);
      const id = String(event?.resultId || "");
      if (!handle || !POST_ID_RE.test(id) || event?.result !== "success" || !REPLY_TASKS.has(String(event?.task || ""))) {
        return Promise.resolve(false);
      }
      return serial(async () => {
        const all = await readAll();
        const current = account(all, handle);
        const now = clock();
        if (!current.results.some((item) => item.id === id)) {
          current.results.push({ id, at: Number(event.occurredAt) || now });
        }
        current.results = pruneResults(current.results, now);
        all[handle] = current;
        await writeAll(all);
        return true;
      });
    }

    async function knownResultIds(accountHandle) {
      const handle = handleOf(accountHandle);
      if (!handle) return [];
      const all = await readAll();
      return pruneResults(account(all, handle).results, clock()).map((item) => item.id);
    }

    /** 合并一次页面读数。评论只收已知的自己评论 id，避免把别人的帖子写进来。 */
    function recordObservation(raw) {
      const handle = handleOf(raw?.accountHandle);
      if (!handle) return Promise.resolve({ ok: false, error: "account" });
      return serial(async () => {
        const all = await readAll();
        const current = account(all, handle);
        const now = clock();
        let changed = 0;

        const followers = raw?.followers;
        const total = count(followers?.count);
        if (total != null) {
          const following = followers?.following == null ? null : count(followers.following);
          current.followers = {
            count: total,
            following,
            observedAt: Number(followers.observedAt) || now,
            ...(followers?.followersApproximate === true ? { followersApproximate: true } : {}),
            ...(followers?.followingApproximate === true ? { followingApproximate: true } : {}),
          };
          changed += 1;
        }

        for (const item of Array.isArray(raw?.sightings) ? raw.sightings : []) {
          const follower = handleOf(item?.handle);
          if (!follower || follower === handle) continue;
          const seenAt = Number(item?.seenAt) || now;
          const previous = current.sightings[follower];
          current.sightings[follower] = previous
            ? [Math.min(previous[0], seenAt), Math.max(previous[1], seenAt)]
            : [seenAt, seenAt];
          changed += 1;
        }
        const sightingKeys = Object.keys(current.sightings);
        if (sightingKeys.length > PENDING_SIGHTINGS_LIMIT) {
          sightingKeys
            .sort((a, b) => current.sightings[a][1] - current.sightings[b][1])
            .slice(0, sightingKeys.length - PENDING_SIGHTINGS_LIMIT)
            .forEach((key) => { delete current.sightings[key]; });
        }

        for (const post of Array.isArray(raw?.posts) ? raw.posts : []) {
          const result = current.results.find(item => item.id === String(post.id));
          if (result) {
            const age = Number(post.observedAt || now) - result.at;
            if (age >= DAY_MS && age <= 7 * DAY_MS) result.day1 = true;
            if (age >= 6 * DAY_MS && age <= 7 * DAY_MS) result.day7 = true;
          }
        }
        const known = new Set(pruneResults(current.results, now).map((item) => item.id));
        for (const item of Array.isArray(raw?.posts) ? raw.posts : []) {
          const id = String(item?.id || "");
          const replies = count(item?.replies);
          const likes = count(item?.likes);
          if (!known.has(id) || replies == null || likes == null) continue;
          const previous = current.posts[id];
          current.posts[id] = {
            id,
            postedAt: Number(item.postedAt) || Number(previous?.postedAt) || 0,
            replies: Math.max(replies, Number(previous?.replies) || 0),
            likes: Math.max(likes, Number(previous?.likes) || 0),
            observedAt: Math.max(Number(item.observedAt) || now, Number(previous?.observedAt) || 0)
          };
          changed += 1;
        }
        const postKeys = Object.keys(current.posts);
        if (postKeys.length > PENDING_POSTS_LIMIT) {
          postKeys
            .sort((a, b) => current.posts[a].observedAt - current.posts[b].observedAt)
            .slice(0, postKeys.length - PENDING_POSTS_LIMIT)
            .forEach((key) => { delete current.posts[key]; });
        }

        if (changed) {
          all[handle] = current;
          await writeAll(all);
        }
        return { ok: true, changed };
      });
    }

    /** 取一批待上报的读数；没有时返回 null。`scale` 用来在回执超长时减半重试。 */
    async function pendingOutcomes(accountHandle, { scale = 1 } = {}) {
      const handle = handleOf(accountHandle);
      if (!handle) return null;
      const current = account(await readAll(), handle);
      const sightings = Object.entries(current.sightings)
        .sort((a, b) => a[1][1] - b[1][1])
        .slice(0, Math.max(0, Math.floor(REPORT_SIGHTINGS * scale)))
        .map(([follower, [firstSeenAt, lastSeenAt]]) => ({ handle: follower, seenAt: firstSeenAt, lastSeenAt }));
      const posts = Object.values(current.posts)
        .sort((a, b) => a.observedAt - b.observedAt)
        .slice(0, Math.max(0, Math.floor(REPORT_POSTS * scale)))
        .map((post) => ({ ...post }));
      const followers = current.followers ? { ...current.followers } : null;
      if (!followers && !sightings.length && !posts.length) return null;
      return {
        accountHandle: handle,
        ...(followers ? { followers } : {}),
        ...(sightings.length ? { sightings: sightings.map(({ handle: follower, seenAt, lastSeenAt }) => ({ handle: follower, firstSeenAt: seenAt, seenAt: lastSeenAt })) } : {}),
        ...(posts.length ? { posts } : {}),
        _sightingsLastSeen: Object.fromEntries(sightings.map((item) => [item.handle, item.lastSeenAt]))
      };
    }

    /** 站点确认保存后删掉已送出的部分；送出后又有更新的读数保留下次再送。 */
    function ackOutcomes(sent) {
      const handle = handleOf(sent?.accountHandle);
      if (!handle) return Promise.resolve(false);
      return serial(async () => {
        const all = await readAll();
        const current = account(all, handle);
        if (sent.followers && current.followers && current.followers.observedAt === sent.followers.observedAt) {
          current.followers = null;
        }
        const lastSeen = sent._sightingsLastSeen || {};
        for (const item of sent.sightings || []) {
          const pending = current.sightings[item.handle];
          if (pending && pending[1] === lastSeen[item.handle]) delete current.sightings[item.handle];
        }
        for (const post of sent.posts || []) {
          const pending = current.posts[post.id];
          if (pending && pending.observedAt === post.observedAt && pending.replies === post.replies && pending.likes === post.likes) {
            delete current.posts[post.id];
          }
        }
        all[handle] = current;
        await writeAll(all);
        return true;
      });
    }

    /** 上报用：去掉插件内部字段。 */
    function wireOutcomes(pending) {
      if (!pending) return null;
      const { _sightingsLastSeen, ...wire } = pending;
      return wire;
    }

    async function knownResults(handle) { return pruneResults(account(await readAll(), handleOf(handle)).results, clock()); }

    return { knownResults, rememberResult, knownResultIds, recordObservation, pendingOutcomes, ackOutcomes, wireOutcomes };
  }

  const api = { createOutcomeStore, STORAGE_KEY };
  root.XrcOutcomeStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
