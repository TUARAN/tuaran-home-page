// Public, read-only discovery. No cookies, tokens or write endpoints.
(function () {
  "use strict";
  const STAR = "repo-star", ISSUE = "issue-create";
  const interval = 30 * 60000;
  const keyFor = (login, task) => "ghiaDiscover:" + login.toLowerCase() + ":" + task;
  const inFlight = new Map();
  let blockedUntil = 0;
  async function get(path) {
    if (Date.now() < blockedUntil) throw new Error("GitHub 限流，稍后再试");
    const response = await fetch("https://api.github.com" + path, {
      credentials: "omit", redirect: "error", signal: AbortSignal.timeout(6500)
    });
    if (response.status === 404) return null;
    if (response.status === 403 || response.status === 429) {
      blockedUntil = Math.max(Date.now() + 60000, Number(response.headers.get("x-ratelimit-reset")) * 1000 || 0);
      throw new Error("GitHub 限流，稍后再试");
    }
    if (!response.ok) throw new Error("GitHub 读取失败，请稍后重试");
    return response.json();
  }

  function eligible(row, login, task) {
    return /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(row.full_name) && !/\/\.{1,2}$/.test(row.full_name)
      && row.full_name.split("/")[0].toLowerCase() !== login.toLowerCase()
      && row.private === false && !row.archived && !row.disabled && !row.fork
      && Number.isInteger(row.stargazers_count) && row.stargazers_count >= 0 && row.stargazers_count <= 100
      && (task !== ISSUE || row.has_issues === true);
  }

  // Only consider simple, relative Markdown document links outside code samples.
  function documentLink(markdown) {
    const plain = markdown.replace(/^`{3}[^]*?^`{3}.*$|^~~~[^]*?^~~~.*$|`[^`\n]*`/gm, "");
    return plain.match(/(?:^|[^!])\[[^\]\n]+\]\((?:\.\/)?([\w-]+(?:\/[\w-]+)*\.md)(?:#[\w-]+)?\)/im)?.[1];
  }

  async function inspect(repo) {
    const base = "/repos/" + repo;
    const file = await get(base + "/readme");
    if (!file?.content || file.encoding !== "base64" || !/^readme\.md$/i.test(file.path) || file.size > 150000) return;
    const text = new TextDecoder().decode(Uint8Array.from(atob(file.content), char => char.charCodeAt(0)));
    const path = documentLink(text);
    if (!path || await get(base + "/contents/" + path) !== null) return;
    const query = encodeURIComponent('repo:' + repo + ' is:issue in:title,body "' + path + '"');
    const matches = await get("/search/issues?per_page=1&q=" + query);
    if (matches?.incomplete_results !== false || matches.total_count !== 0) return;
    const zh = /[\u4e00-\u9fff]{8}/.test(text);
    return {
      title: zh ? "README 中的 " + path + " 链接打不开" : "Broken README link to " + path,
      body: zh ? "在默认分支的 " + file.path + " 中点击 `" + path + "`，目标文件返回 404。请核对文件路径或更新链接。"
        : "On the default branch, following the link to `" + path + "` in " + file.path + " returns 404. Could you check the path or update the link?"
    };
  }

  // Both tasks start together. Share the public search, never the account-specific selection.
  let batch;
  function repositories() {
    if (batch && Date.now() < batch.until) return batch.request;
    const q = "is:public fork:false archived:false stars:0..100 size:>10";
    const page = 1 + Math.floor(Math.random() * 10);
    const request = get("/search/repositories?q=" + encodeURIComponent(q) + "&sort=updated&per_page=30&page=" + page);
    batch = { request, until: Date.now() + 10000 };
    return request;
  }

  async function starred(repo, isStarred) {
    if (!isStarred) return false;
    try { return await isStarred(repo); } catch { return false; }
  }

  async function find(login, task, seen, { isStarred } = {}) {
    const data = await repositories();
    if (!Array.isArray(data?.items)) throw new Error("未读到 GitHub 搜索结果");
    const pool = data.items.filter(row => eligible(row, login, task) && row.description && row.language
      && !seen.includes(row.full_name.toLowerCase()));
    const describe = row => ({ repo: row.full_name, stars: row.stargazers_count,
      language: row.language, description: row.description.slice(0, 150) });
    const checked = [];
    while (pool.length && checked.length < 8) {
      const row = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const repo = row.full_name;
      checked.push(repo.toLowerCase());
      if (task === STAR && await starred(repo, isStarred)) continue;
      const issue = task === ISSUE ? await inspect(repo) : null;
      if (task === ISSUE) {
        if (issue) return { checked, candidate: { ...describe(row), ...issue }, pool: [] };
        continue;
      }
      return { checked, candidate: describe(row), pool: pool.map(describe) };
    }
    return { checked, candidate: null };
  }

  async function discover({ login, task, enabled, force }) {
    if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(login || "") || ![STAR, ISSUE].includes(task)) throw new Error("请先登录 GitHub");
    const key = keyFor(login, task);
    const read = async () => (await chrome.storage.local.get(key))[key] || { enabled: true, seen: [] };
    const state = await read();
    if (typeof enabled === "boolean") {
      state.enabled = enabled;
      await chrome.storage.local.set({ [key]: state });
    }
    if (!force && (!state.enabled || (task === ISSUE && state.candidate) || state.next > Date.now())) return;
    if (inFlight.has(key)) return inFlight.get(key);
    if (force && state.pool?.length && task === STAR) {
      const pool = state.pool.slice();
      const [candidate] = pool.splice(Math.floor(Math.random() * pool.length), 1);
      await chrome.storage.local.set({ [key]: { ...state, candidate, pool, error: "", seen: [...state.seen, candidate.repo.toLowerCase()].slice(-120) } });
      return;
    }
    if (force && state.last > Date.now() - 10000) throw new Error("刚刚查找过，请稍等 10 秒");
    const work = (async () => {
      const now = Date.now();
      let patch;
      try {
        const isStarred = typeof GhiaGhCli !== "undefined"
          ? repo => GhiaGhCli.isStarred(repo).catch(() => false) : null;
        const { candidate, checked, pool = [] } = await find(login, task, state.seen, { isStarred });
        patch = { candidate, pool, seen: [...state.seen, ...checked].slice(-120), error: "" };
      } catch (err) {
        patch = { error: err.message.startsWith("GitHub") ? err.message : "读取失败，请稍后重试" };
      }
      const latest = await read();
      if (!force && !latest.enabled) return;
      await chrome.storage.local.set({ [key]: { ...latest, ...patch, last: now, next: now + interval } });
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, work);
    return work;
  }
  globalThis.GhiaDiscovery = { discover, keyFor, eligible, documentLink, find };
})();
