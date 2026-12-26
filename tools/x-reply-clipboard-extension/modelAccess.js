// 平台共用的模型与邀请码入口。
// 默认全部跟随统一设置：邀请码存在 xrcCommunityReport.secret，模型存在 xrcAiSettings。
// 掘金、小红书、CSDN、GitHub、知乎、今日头条可在 xrcModelOverrides 里单独设置；留空的字段仍沿用统一设置。
(function initModelAccess(root) {
  "use strict";

  const SHARED_KEY = "xrcCommunityReport";
  const AI_SETTINGS_KEY = "xrcAiSettings";
  const OVERRIDES_KEY = "xrcModelOverrides";
  const PLATFORM_KEYS = Object.freeze({ juejin: "jjiaCommunityReport", xhs: "xhsiaCommunityReport", csdn: "csdniaCommunityReport", github: "ghiaCommunityReport", zhihu: "zhiaCommunityReport", toutiao: "tiaCommunityReport" });
  const OVERRIDABLE = Object.freeze(Object.keys(PLATFORM_KEYS));
  const PLATFORM_LABELS = Object.freeze({ x: "X", juejin: "掘金", xhs: "小红书", csdn: "CSDN", github: "GitHub", zhihu: "知乎", toutiao: "今日头条" });
  const STATUS_MESSAGE = "xrc-model-status";
  const OVERRIDE_MESSAGE = "xrc-model-override";

  function storage() {
    return root.chrome?.storage?.local || null;
  }

  function clean(value, limit = 400) {
    return String(value || "").trim().slice(0, limit);
  }

  function normalizeBaseUrl(value) {
    const raw = clean(value).replace(/\/+$/u, "").replace(/\/chat\/completions$/u, "");
    return /^https?:\/\/[^\s/]+/iu.test(raw) ? raw : "";
  }

  function normalizePlatform(platform) {
    const key = String(platform || "").toLowerCase();
    return PLATFORM_LABELS[key] ? key : "x";
  }

  function normalizeOverride(value = {}) {
    const source = value && typeof value === "object" ? value : {};
    const modelMode = ["default", "custom"].includes(source.modelMode) ? source.modelMode : "inherit";
    return {
      enabled: source.enabled === true,
      secret: clean(source.secret, 200),
      modelMode,
      customBaseUrl: clean(source.customBaseUrl),
      customModel: clean(source.customModel, 120),
      customApiKey: clean(source.customApiKey)
    };
  }

  async function readOverrides() {
    const local = storage();
    if (!local) return {};
    const stored = await local.get(OVERRIDES_KEY);
    const raw = stored?.[OVERRIDES_KEY] && typeof stored[OVERRIDES_KEY] === "object" ? stored[OVERRIDES_KEY] : {};
    const result = {};
    for (const platform of OVERRIDABLE) result[platform] = normalizeOverride(raw[platform]);
    return result;
  }

  async function readOverride(platform) {
    const key = normalizePlatform(platform);
    if (!OVERRIDABLE.includes(key)) return normalizeOverride({});
    return (await readOverrides())[key];
  }

  async function saveOverride(platform, patch = {}) {
    const key = normalizePlatform(platform);
    if (!OVERRIDABLE.includes(key)) throw new Error("X 平台就是统一设置，不需要单独设置");
    const local = storage();
    if (!local) return normalizeOverride(patch);
    const stored = await local.get(OVERRIDES_KEY);
    const raw = stored?.[OVERRIDES_KEY] && typeof stored[OVERRIDES_KEY] === "object" ? stored[OVERRIDES_KEY] : {};
    const next = normalizeOverride({ ...normalizeOverride(raw[key]), ...patch });
    await local.set({ [OVERRIDES_KEY]: { ...raw, [key]: next } });
    return next;
  }

  // 统一邀请码。旧版本各平台各存一份；统一位置为空时，取第一份非空旧值迁移过来。
  async function readSharedSecret() {
    const local = storage();
    if (!local) return "";
    const keys = [SHARED_KEY, ...Object.values(PLATFORM_KEYS)];
    const stored = await local.get(keys);
    const shared = clean(stored?.[SHARED_KEY]?.secret, 200);
    if (shared) return shared;
    for (const key of Object.values(PLATFORM_KEYS)) {
      const legacy = clean(stored?.[key]?.secret, 200);
      if (!legacy) continue;
      const fresh = await local.get(SHARED_KEY);
      const current = fresh?.[SHARED_KEY] && typeof fresh[SHARED_KEY] === "object" ? fresh[SHARED_KEY] : {};
      if (!clean(current.secret, 200)) await local.set({ [SHARED_KEY]: { ...current, secret: legacy } });
      return clean(current.secret, 200) || legacy;
    }
    return "";
  }

  async function readSecret(platform) {
    const override = await readOverride(platform);
    if (override.enabled && override.secret) return override.secret;
    // 首次启动时，后台可能还在从安装包初始化统一邀请码。
    const pending = root.XrcCommunityReceipt?.bundledReady?.();
    const shared = await readSharedSecret();
    if (shared || !pending) return shared;
    await pending;
    return readSharedSecret();
  }

  // 保存邀请码：平台开了单独设置就写到该平台，否则写统一位置，并清掉各平台旧副本，
  // 免得旧副本在统一邀请码清空后又被迁移回来。
  async function saveSecret(platform, secret) {
    const key = normalizePlatform(platform);
    const value = clean(secret, 200);
    const override = await readOverride(key);
    if (override.enabled) {
      await saveOverride(key, { secret: value });
      return value;
    }
    const local = storage();
    if (!local) return value;
    const keys = [SHARED_KEY, ...Object.values(PLATFORM_KEYS)];
    const stored = await local.get(keys);
    const shared = stored?.[SHARED_KEY] && typeof stored[SHARED_KEY] === "object" ? stored[SHARED_KEY] : {};
    const patch = { [SHARED_KEY]: { ...shared, secret: value } };
    for (const legacyKey of Object.values(PLATFORM_KEYS)) {
      const legacy = stored?.[legacyKey];
      if (legacy && typeof legacy === "object" && legacy.secret) patch[legacyKey] = { ...legacy, secret: "" };
    }
    await local.set(patch);
    return value;
  }

  // 插件包自带的邀请码只补统一位置的空缺，不覆盖站长已经填过的值。
  async function adoptBundledSecret(secret) {
    const local = storage();
    const value = clean(secret, 200);
    if (!local || !value) return "";
    const stored = await local.get(SHARED_KEY);
    const shared = stored?.[SHARED_KEY] && typeof stored[SHARED_KEY] === "object" ? stored[SHARED_KEY] : {};
    if (clean(shared.secret, 200)) return clean(shared.secret, 200);
    await local.set({ [SHARED_KEY]: { ...shared, secret: value } });
    return value;
  }

  async function readGlobalSettings() {
    const local = storage();
    if (!local) return {};
    const stored = await local.get(AI_SETTINGS_KEY);
    return stored?.[AI_SETTINGS_KEY] && typeof stored[AI_SETTINGS_KEY] === "object" ? stored[AI_SETTINGS_KEY] : {};
  }

  function modelFromSettings(settings = {}) {
    if (settings?.modelMode === "custom") {
      const baseUrl = normalizeBaseUrl(settings.customBaseUrl);
      const model = clean(settings.customModel, 120);
      const apiKey = clean(settings.customApiKey);
      return { mode: "custom", baseUrl, model, apiKey, label: model || "自定义模型" };
    }
    return { mode: "default", baseUrl: "", model: "", apiKey: "", label: "默认模型" };
  }

  // 平台生效的模型设置：没开单独设置或模型选「跟随统一」时用 xrcAiSettings；
  // 单独设置的自定义模型，留空的接口地址、模型名、密钥沿用统一设置里的值。
  function effectiveSettings(globalSettings = {}, override = normalizeOverride({})) {
    if (!override.enabled || override.modelMode === "inherit") return globalSettings;
    if (override.modelMode === "default") return { ...globalSettings, modelMode: "default" };
    return {
      ...globalSettings,
      modelMode: "custom",
      customBaseUrl: override.customBaseUrl || globalSettings.customBaseUrl,
      customModel: override.customModel || globalSettings.customModel,
      customApiKey: override.customApiKey || globalSettings.customApiKey
    };
  }

  function readiness(model, secret) {
    if (model.mode === "custom") {
      const missing = [!model.baseUrl && "接口地址", !model.model && "模型名"].filter(Boolean);
      return missing.length ? { ready: false, reason: `自定义模型缺少${missing.join("和")}` } : { ready: true, reason: "" };
    }
    return secret ? { ready: true, reason: "" } : { ready: false, reason: "默认模型需要社区邀请码" };
  }

  // 给定平台的完整模型配置：{ platform, mode, ready, reason, label, secret, baseUrl, model, apiKey, source }
  async function resolve(platform, { settings } = {}) {
    const key = normalizePlatform(platform);
    const [globalSettings, override] = await Promise.all([
      settings ? Promise.resolve(settings) : readGlobalSettings(),
      readOverride(key)
    ]);
    const model = modelFromSettings(effectiveSettings(globalSettings, override));
    const secret = await readSecret(key);
    const { ready, reason } = readiness(model, secret);
    return {
      platform: key,
      ...model,
      ready,
      reason,
      secret,
      source: override.enabled ? "platform" : "shared",
      override
    };
  }

  function maskKey(key) {
    if (!key) return "";
    return key.length >= 10 ? `••••${key.slice(-4)}` : "••••";
  }

  async function saveModelKey(platform, raw, previous) {
    const value = String(raw || "").trim();
    const state = await status(platform);
    if (state.source !== previous.source || state.mode !== previous.mode || state.override.modelMode !== previous.override.modelMode) {
      throw new Error("模型设置已变更，请按 Esc 后重新修改");
    }
    const custom = platform !== "x" && state.mode === "custom";
    if (!value || value.includes("••••") || value.length > (custom ? 400 : 200)) throw new Error("请输入有效的新 Key");
    const local = storage();
    if (!local) throw new Error("无法访问扩展存储");
    if (!custom) await saveSecret(platform, value);
    else if (state.source === "platform" && state.override.modelMode === "custom") {
      await saveOverride(platform, { customApiKey: value });
    } else {
      const settings = await readGlobalSettings();
      await local.set({ [AI_SETTINGS_KEY]: { ...settings, customApiKey: value } });
    }
  }

  // 给面板看的状态，不带任何密钥原文。
  async function status(platform) {
    const config = await resolve(platform);
    const override = config.override;
    const key = config.mode === "custom" ? config.apiKey : config.secret;
    return {
      ok: config.ready,
      platform: config.platform,
      mode: config.mode,
      ready: config.ready,
      reason: config.reason,
      label: config.label,
      source: config.source,
      keyScope: config.mode === "custom" && override.modelMode === "inherit" ? "shared" : config.source,
      maskedKey: maskKey(key),
      maskedSecret: maskKey(config.secret),
      hasSecret: Boolean(config.secret),
      override: {
        enabled: override.enabled,
        hasSecret: Boolean(override.secret),
        modelMode: override.modelMode,
        customBaseUrl: override.customBaseUrl,
        customModel: override.customModel,
        hasApiKey: Boolean(override.customApiKey)
      }
    };
  }

  function statusText(result) {
    if (!result) return "模型状态读取中";
    const source = result.source === "platform" ? "本平台单独设置" : "统一设置";
    return result.ready ? `${result.label}就绪 · ${source}` : `${result.reason || "模型未就绪"} · ${source}`;
  }

  const api = {
    SHARED_KEY,
    AI_SETTINGS_KEY,
    OVERRIDES_KEY,
    PLATFORM_KEYS,
    PLATFORM_LABELS,
    STATUS_MESSAGE,
    OVERRIDE_MESSAGE,
    normalizeBaseUrl,
    normalizeOverride,
    modelFromSettings,
    effectiveSettings,
    readiness,
    readOverride,
    readOverrides,
    saveOverride,
    readSharedSecret,
    readSecret,
    saveSecret,
    saveModelKey,
    adoptBundledSecret,
    resolve,
    status,
    statusText
  };
  root.XrcModelAccess = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
