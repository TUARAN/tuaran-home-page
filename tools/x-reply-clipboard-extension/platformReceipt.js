// 掘金、小红书、CSDN、GitHub 共用的社区回执。各平台只提供平台名、存储前缀和任务清单。
// X 的回执带账号事实与远程指令，继续使用 receipt.js。
(function (root) {
  "use strict";

  const ID_RE = /^[A-Za-z0-9_-]{8,80}$/;

  function createId() {
    if (root.crypto?.randomUUID) return root.crypto.randomUUID();
    return `evt-${Date.now()}-${Math.random().toString(16).slice(2, 12)}`;
  }

  function cleanHandle(value) {
    const handle = String(value || "").replace(/[\u0000-\u001f]/g, "").trim().replace(/^@+/u, "").replace(/\s+/g, "").slice(0, 80);
    return /^(default|unknown|null|undefined|0)$/i.test(handle) ? "" : handle;
  }

  // beforeReport 在页面上报前运行，可以补充账号或先记本机统计。
  function createPlatformReceipt(PLATFORM, prefix, tasks, { beforeReport } = {}) {
    const STORAGE_KEY = prefix + "CommunityReport";
    const EVENT_MESSAGE = prefix + "-community-event";
    const HEARTBEAT_MESSAGE = prefix + "-community-heartbeat";
    const ALARM_NAME = HEARTBEAT_MESSAGE;
    const REPORT_URL = "https://2aran.com/api/community-actions/report";
    const PROFILE_REFRESH_MS = 24 * 60 * 60 * 1000;
    const TASKS = new Set(tasks);
    const RESULTS = new Set(["success", "failed", "skipped", "limited"]);
    let chain = Promise.resolve();

    function cleanCode(value) {
      return String(value || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
    }

    function normalizeProfile(raw) {
      if (!raw || typeof raw !== "object") return null;
      const count = (value) => value === null || value === undefined || value === "" ? null : (Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : null);
      const followers = count(raw.followers);
      const following = count(raw.following);
      const displayName = String(raw.displayName || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);
      const profileUrl = String(raw.profileUrl || "").trim().slice(0, 300);
      const avatarUrl = String(raw.avatarUrl || "").trim().slice(0, 500);
      const bio = String(raw.bio || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 160);
      if (!displayName && !/^https?:\/\//i.test(profileUrl) && !/^https?:\/\//i.test(avatarUrl) && !bio && followers === null && following === null) return null;
      return { displayName, profileUrl: /^https?:\/\//i.test(profileUrl) ? profileUrl : "", avatarUrl: /^https?:\/\//i.test(avatarUrl) ? avatarUrl : "", bio, followers, following };
    }

    function normalizeEvent(raw) {
      const task = String(raw?.task || "");
      const result = String(raw?.result || "");
      if (!TASKS.has(task) || !RESULTS.has(result)) return null;
      const suppliedId = String(raw?.id || "");
      return {
        id: ID_RE.test(suppliedId) ? suppliedId : createId(),
        task,
        result,
        targetId: String(raw?.targetId || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80),
        accountHandle: cleanHandle(raw?.accountHandle),
        errorCode: cleanCode(raw?.errorCode),
        occurredAt: Date.now()
      };
    }

    async function storageGet() {
      const chrome = root.chrome;
      if (!chrome?.storage?.local) return {};
      const stored = await chrome.storage.local.get(STORAGE_KEY);
      const config = stored?.[STORAGE_KEY];
      return config && typeof config === "object" ? config : {};
    }

    async function storageSet(config) {
      const chrome = root.chrome;
      if (!chrome?.storage?.local) return;
      // 邀请码统一存在 XrcModelAccess；平台副本不再写，避免旧值和统一设置分叉。
      const toStore = root.XrcModelAccess ? { ...config, secret: "" } : config;
      await chrome.storage.local.set({ [STORAGE_KEY]: toStore });
    }

    async function readSharedSecret(stored) {
      if (root.XrcModelAccess) return root.XrcModelAccess.readSecret(PLATFORM);
      const chromeApi = root.chrome;
      const own = String(stored.secret || "").trim();
      if (own || !chromeApi?.storage?.local) return own;
      const xStored = await chromeApi.storage.local.get("xrcCommunityReport");
      return String(xStored?.xrcCommunityReport?.secret || "").trim();
    }

    async function ensureConfig() {
      const stored = await storageGet();
      const deviceId = ID_RE.test(String(stored.deviceId || "")) ? String(stored.deviceId) : createId();
      const config = {
        ...stored,
        secret: await readSharedSecret(stored),
        deviceId,
        queue: Array.isArray(stored.queue) ? stored.queue.slice(-40) : []
      };
      if (deviceId !== stored.deviceId || !Array.isArray(stored.queue)) await storageSet(config);
      return config;
    }

    function enqueue(work) {
      const run = chain.then(work);
      chain = run.catch(() => {});
      return run;
    }

    async function postCurrent(accountHandle = "", profile = null, attention = "") {
      const config = await ensureConfig();
      if (!config.secret || (!accountHandle && !config.queue.length && !attention)) return { ok: true, skipped: true };
      const version = root.chrome?.runtime?.getManifest?.().version || "";
      const profileKey = String(accountHandle || "").toLowerCase();
      let accountProfile = normalizeProfile(profile);
      const profileSignature = accountProfile ? JSON.stringify(accountProfile) : "";
      if (accountProfile && config.profileAt && String(config.profileHandle || "").toLowerCase() === profileKey
        && config.profileSignature === profileSignature && Date.now() - Number(config.profileAt) < PROFILE_REFRESH_MS) accountProfile = null;
      let response;
      try {
        response = await fetch(REPORT_URL, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-community-action-secret": config.secret
          },
          body: JSON.stringify({
            deviceId: config.deviceId,
            platform: PLATFORM,
            extensionVersion: version,
            accountHandle,
            pool: await root.XrcTaskPool?.heartbeatReport?.(PLATFORM, accountHandle) || undefined,
            accountProfile,
            attention: String(attention || ""),
            events: config.queue.slice(0, 20)
          })
        });
      } catch (error) {
        return { ok: false, error: "network" };
      }
      if (!response.ok) return { ok: false, error: `HTTP_${response.status}` };
      if (accountProfile) {
        config.profileAt = Date.now();
        config.profileHandle = profileKey;
        config.profileSignature = profileSignature;
      }
      // The report endpoint accepts at most 20 events. Preserve the unsent
      // tail for the next heartbeat, including its original account and IDs.
      config.queue = config.queue.slice(20);
      await storageSet(config);
      return { ok: true };
    }

    function report(event) {
      const payload = normalizeEvent(event);
      const chrome = root.chrome;
      if (!payload || !chrome?.runtime?.sendMessage) return;
      try {
        beforeReport?.(payload);
        chrome.runtime.sendMessage({ type: EVENT_MESSAGE, event: payload }, () => {
          void chrome.runtime.lastError;
        });
      } catch (error) {}
    }

    function heartbeat(accountHandle, profile = null, attention = "") {
      if (!cleanHandle(accountHandle) && !attention) return;
      const chrome = root.chrome;
      if (!chrome?.runtime?.sendMessage) return;
      try {
        chrome.runtime.sendMessage({
          type: HEARTBEAT_MESSAGE,
          accountHandle: cleanHandle(accountHandle),
          profile: normalizeProfile(profile),
          attention: String(attention || "")
        }, () => {
          void chrome.runtime.lastError;
        });
      } catch (error) {}
    }

    function accept(event) {
      const payload = normalizeEvent(event);
      if (!payload) return Promise.resolve({ ok: false, error: "invalid" });
      return enqueue(async () => {
        const config = await ensureConfig();
        config.queue = [...config.queue, payload].slice(-40);
        await storageSet(config);
        return postCurrent();
      });
    }

    function heartbeatFromBackground(accountHandle, profile = null, attention = "") {
      const handle = cleanHandle(accountHandle);
      if (!handle && !attention) return Promise.resolve({ ok: true, skipped: true });
      return enqueue(() => postCurrent(handle, profile, attention));
    }

    async function saveSecret(secret) {
      const value = String(secret || "").trim();
      const access = root.XrcModelAccess;
      if (access) await access.saveSecret(PLATFORM, value);
      const config = await ensureConfig();
      if (!access) {
        config.secret = value;
        await storageSet(config);
        const chrome = root.chrome;
        if (chrome?.storage?.local) {
          const stored = await chrome.storage.local.get("xrcCommunityReport");
          const shared = stored?.xrcCommunityReport && typeof stored.xrcCommunityReport === "object" ? stored.xrcCommunityReport : {};
          await chrome.storage.local.set({ xrcCommunityReport: { ...shared, secret: value } });
        }
      }
      if (config.secret) await enqueue(() => postCurrent());
      return config.secret;
    }

    async function readSecret() {
      const config = await ensureConfig();
      return config.secret;
    }

    function loadBundledSecret() {
      const chrome = root.chrome;
      if (!chrome?.runtime?.getURL) return Promise.resolve("");
      return enqueue(async () => {
        const config = await ensureConfig();
        if (config.secret) return config.secret;
        try {
          const response = await fetch(chrome.runtime.getURL("community-secret.local"));
          if (!response.ok) return "";
          const data = await response.json();
          const secret = String(data?.secret || "").trim();
          if (!secret) return "";
          if (root.XrcModelAccess) config.secret = await root.XrcModelAccess.adoptBundledSecret(secret) || secret;
          else {
            config.secret = secret;
            await storageSet(config);
          }
          await postCurrent();
          return config.secret;
        } catch (error) {
          return "";
        }
      });
    }

    function install() {
      const chrome = root.chrome;
      if (install.bound) return;
      install.bound = true;
      loadBundledSecret().catch(() => {});
      // 旧版后台定时器无法确认页面是否仍登录。
      chrome?.alarms?.clear?.(ALARM_NAME);
    }

    const api = {
      PLATFORM,
      REPORT_URL,
      EVENT_MESSAGE,
      HEARTBEAT_MESSAGE,
      normalizeEvent,
      report,
      heartbeat,
      accept,
      heartbeatFromBackground,
      saveSecret,
      readSecret,
      install
    };
    return api;
  }

  createPlatformReceipt.createId = createId;
  createPlatformReceipt.cleanHandle = cleanHandle;
  root.createPlatformReceipt = createPlatformReceipt;
  if (typeof module === "object" && module.exports) module.exports = createPlatformReceipt;
})(typeof globalThis !== "undefined" ? globalThis : this);
