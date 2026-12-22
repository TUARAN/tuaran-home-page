// One managed GitHub tab. Public discovery is separate from the confirmed action queue.
(function () {
  "use strict";
  const KEY = "ghiaQueueV1", ALARM = "ghia-run";
  const receipt = createPlatformReceipt("github", "ghia", ["repo-star", "issue-create"]);
  const read = async () => (await chrome.storage.session.get(KEY))[KEY] || { jobs: [] };
  const save = state => chrome.storage.session.set({ [KEY]: state });
  const history = async () => (await chrome.storage.local.get("ghiaHistory")).ghiaHistory || {};
  const path = job => "/" + job.repo + (job.task === "issue-create" ? "/issues/new" : "");

  async function recordMetric(login, metric, id = crypto.randomUUID()) {
    const records = await history();
    const totals = PlatformBoard.record(records, { id, metric, account: login });
    await chrome.storage.local.set({ ghiaHistory: { ...records, ...totals } });
  }

  async function executeStar({ login, repo, confirmed }, state) {
    const repoName = String(repo || "").trim();
    if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(login || "")) throw new Error("请先登录 GitHub");
    if (!/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(repoName) || /\/\.{1,2}$/.test(repoName)) {
      throw new Error("仓库无效");
    }
    if (repoName.split("/")[0].toLowerCase() === login.toLowerCase()) throw new Error("不能 Star 自己的仓库");
    let ghLogin;
    try {
      ghLogin = await GhiaGhCli.whoami();
    } catch {
      // Only a manual confirmation may use the signed-in tab. Never replay a CLI write.
      if (!confirmed) throw new Error("GitHub CLI 不可用，请点「立即确认」用网页登录态执行");
      if (state.jobs.some(row => row.tabId)) throw new Error("执行页正忙，请稍后重试");
      await schedule(state, { login, repo: repoName, task: "repo-star" }, true);
      await tick();
      return { pending: true, status: "请查看下方网页执行记录" };
    }
    if (ghLogin.toLowerCase() !== login.toLowerCase()) {
      throw new Error("gh 登录为 @" + ghLogin + "，与当前 GitHub 页面 @" + login + " 不一致");
    }
    if (await GhiaGhCli.isStarred(repoName)) return { status: "此前已 Star", duplicate: true };
    await GhiaGhCli.star(repoName, login);
    if (!await GhiaGhCli.isStarred(repoName)) throw new Error("Star 后回查失败");
    const eventId = crypto.randomUUID();
    if (confirmed) await recordMetric(login, "star-confirmed", eventId + ":confirm");
    await recordMetric(login, "repo-star", eventId);
    void receipt.accept({ accountHandle: login, task: "repo-star", result: "success", targetId: repoName }).catch(() => {});
    return { status: "已 Star" };
  }

  async function schedule(state, input, immediate = false) {
    const repo = input.repo.trim();
    const { login, task } = input;
    if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(login || "")) throw new Error("请先登录 GitHub");
    if (!/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i.test(repo) || /\/\.{1,2}$/.test(repo)) throw new Error("请填写 owner/repo");
    if (!["repo-star", "issue-create"].includes(task)) throw new Error("未知任务");
    const issue = task === "issue-create";
    const title = issue ? input.title.trim() : "";
    const body = issue ? input.body.trim() : "";
    if (issue && (!title || !body || repo.split("/")[0].toLowerCase() === login.toLowerCase())) throw new Error("请指定他人仓库，并填写标题和正文");
    const key = JSON.stringify([login, repo, task, title]).toLowerCase();
    if (immediate) state.jobs = state.jobs.filter(job => job.key !== key || !job.result);
    if (state.jobs.some(job => job.key === key) || (await history()).submitted?.[key]) throw new Error("该任务已排班或已提交，请核对记录");
    const job = { id: crypto.randomUUID(), key, login, repo, task, title, body, due: Date.now() + (immediate ? 0 : 60000) };
    if (immediate) state.jobs.unshift(job);
    else state.jobs.push(job);
    if (!await chrome.alarms.get(ALARM)) await chrome.alarms.create(ALARM, { periodInMinutes: 1 });
    await save(state);
  }

  async function finish(state, job, result, status) {
    const tabId = job.tabId;
    delete job.tabId;
    delete job.body;
    job.status = status;
    job.result = result;
    await save(state);
    if (tabId && result === "success") {
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      const expected = "https://github.com/" + job.repo.toLowerCase();
      const actual = tab?.url?.toLowerCase();
      const matched = job.task === "repo-star" ? actual === expected
        : actual?.startsWith(expected + "/issues/") && /\/issues\/\d+$/.test(actual);
      if (matched && !tab.active) {
        await chrome.tabs.remove(tabId).catch(() => {});
      }
    }
    if (job.task === "repo-star" && result === "success") {
      await clearCandidate(job.login, job.repo);
      if (status === "此前已 Star") return;
      await recordMetric(job.login, "star-confirmed", job.id + ":confirm");
    }
    const records = await history();
    const totals = PlatformBoard.record(records, { id: job.id, metric: result === "success" ? job.task : "failed", account: job.login });
    await chrome.storage.local.set({ ghiaHistory: { ...records, ...totals } });
    void receipt.accept({ accountHandle: job.login, task: job.task, result, targetId: job.repo }).catch(() => {});
  }

  async function clearCandidate(login, repo) {
    const key = GhiaDiscovery.keyFor(login, "repo-star");
    const saved = (await chrome.storage.local.get(key))[key];
    if (saved?.candidate?.repo === repo) await chrome.storage.local.set({ [key]: { ...saved, candidate: null } });
  }

  async function tick() {
    const state = await read();
    const active = state.jobs.find(row => row.tabId);
    if (active) {
      if (Date.now() - active.started >= 90000) await finish(state, active, "failed", "执行超时，请核对页面，未重试");
      return;
    }
    const job = state.jobs.find(row => row.due && row.due <= Date.now());
    if (!job) {
      if (!state.jobs.some(row => row.due)) await chrome.alarms.clear(ALARM);
      return;
    }
    job.due = 0;
    job.started = Date.now();
    job.status = "执行中";
    try {
      const tab = await chrome.tabs.create({ active: false, url: "about:blank" });
      job.tabId = tab.id;
      await save(state);
      await chrome.tabs.update(tab.id, { url: "https://github.com" + path(job) });
    } catch { await finish(state, job, "failed", "无法打开执行页"); }
  }

  async function handle(msg, sender) {
    if (!sender.url?.startsWith("https://github.com/") || sender.frameId !== 0) throw new Error("页面无权访问");
    const state = await read();
    const job = state.jobs.find(row => row.tabId && row.tabId === sender.tab?.id);
    if (msg.type === "ghia-ready") {
      if (!job) return {};
      if (job.sent && job.task === "issue-create") return { verify: true, job };
      if (job.claimed || new URL(sender.url).pathname.toLowerCase() !== path(job).toLowerCase()) {
        await finish(state, job, "failed", "页面跳转或需要选择模板，请手动核对");
        return {};
      }
      job.claimed = true;
      await save(state);
      return { job };
    }
    if (msg.type === "ghia-before-click") {
      if (!job || job.id !== msg.id || !job.claimed || job.sent || job.login !== msg.login) throw new Error("账号或任务已变更");
      if (job.task === "issue-create") {
        const records = await history();
        if (records.submitted?.[job.key]) throw new Error("请核对已提交记录");
        await chrome.storage.local.set({ ghiaHistory: { ...records, submitted: { ...records.submitted, [job.key]: true } } });
      }
      job.sent = true;
      await save(state);
      return { ok: true };
    }
    if (msg.type === "ghia-done" && job && job.id === msg.id) {
      await finish(state, job, msg.ok ? "success" : "failed", msg.status);
    }
    if (msg.type === "ghia-record-metric") {
      if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(msg.login || "")) throw new Error("请先登录 GitHub");
      if (!msg.metric) throw new Error("缺少统计项");
      await recordMetric(msg.login, msg.metric, msg.id);
      return { ok: true };
    }
    if (msg.type === "ghia-star") {
      const key = GhiaDiscovery.keyFor(msg.login, "repo-star");
      const saved = (await chrome.storage.local.get(key))[key];
      if (!saved?.candidate || saved.candidate.repo !== msg.repo || saved.enabled === false) throw new Error("候选已变更或已暂停");
      if (!msg.confirmed && saved.candidate.manualOnly) throw new Error("请手动确认");
      if (state.jobs.some(row => row.login === msg.login && row.repo === msg.repo && !row.result && row.task === "repo-star")) throw new Error("正在通过网页执行");
      // Persist before dispatch so refreshes and other tabs cannot restart this countdown.
      await chrome.storage.local.set({ [key]: { ...saved, candidate: { ...saved.candidate, manualOnly: true } } });
      try {
        const result = await executeStar(msg, state);
        if (!result.pending) await clearCandidate(msg.login, msg.repo);
        return { ok: true, ...result };
      } catch (error) {
        await recordMetric(msg.login, "failed");
        throw error;
      }
    }
    if (msg.type === "ghia-add") {
      if (msg.task === "repo-star") throw new Error("Star 请用倒计时确认，不再加入排班队列");
      await schedule(state, msg);
      const key = GhiaDiscovery.keyFor(msg.login, msg.task);
      const saved = (await chrome.storage.local.get(key))[key];
      if (saved?.candidate?.repo === msg.repo) await chrome.storage.local.set({ [key]: { ...saved, candidate: null } });
      void receipt.heartbeatFromBackground(msg.login).catch(() => {});
    }
    if (msg.type === "ghia-remove") {
      state.jobs = state.jobs.filter(row => row.id !== msg.id || row.tabId || row.login !== msg.login);
      await save(state);
    }
    return { jobs: state.jobs.filter(row => row.login === msg.login).map(({ id, repo, task, due, status, result }) => ({ id, repo, task, due, status, result })) };
  }

  let tail = Promise.resolve();
  function serial(fn) {
    const next = tail.then(fn);
    tail = next.catch(() => {});
    return next;
  }
  chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === ALARM) return serial(tick);
  });
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg?.type?.startsWith("ghia-")) return false;
    if (msg.type === "ghia-discover" && sender.url?.startsWith("https://github.com/") && sender.frameId === 0) {
      GhiaDiscovery.discover(msg).then(() => reply({ ok: true }), error => reply({ error: error.message }));
      return true;
    }
    serial(() => handle(msg, sender)).then(reply, error => reply({ error: error.message }));
    return true;
  });
})();
