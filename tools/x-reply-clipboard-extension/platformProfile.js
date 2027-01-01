// 掘金、CSDN 等平台按当前登录账号保存角色、人格和记忆。
// 与 X 的 xrcAgentProfilesV1 分开存放，不把任何平台的账号资料混到一起。
(function (root) {
  "use strict";

  const STORAGE_KEY = "xrcPlatformProfilesV1";
  const PLATFORMS = Object.freeze(["juejin", "xhs", "csdn", "zhihu", "toutiao"]);
  const PLATFORM_LABELS = Object.freeze({ juejin: "掘金", xhs: "小红书", csdn: "CSDN", zhihu: "知乎", toutiao: "今日头条" });
  const PERSONA_LIMITS = Object.freeze({ role: 120, goal: 120, tone: 80 });
  const PERSONA_FIELDS = Object.freeze([
    ["role", "账号定位"],
    ["goal", "当前目标"],
    ["tone", "说话方式"]
  ]);
  const MEMORY_TYPES = Object.freeze({ account: "账号事实", preference: "站长偏好", rule: "协作约定" });
  const MEMORY_TEXT = 120;
  const MAX_MEMORY = 30;
  const PROMPT_MEMORY_BUDGET = 1200;
  const DEFAULT_PROFILES = Object.freeze({
    juejin: Object.freeze([
      Object.freeze({
        keys: Object.freeze(["1521379823340792"]),
        names: Object.freeze(["掘金安东尼"]),
        persona: Object.freeze({
          role: "AI 专家，长期研究大模型与 Agent 工程落地",
          goal: "用一线工程经验解读 AI 进展，写清可验证的方法、边界和案例",
          tone: "先给结论，再讲案例和限制，少用空泛术语"
        })
      }),
      Object.freeze({
        keys: Object.freeze(["1549656962134619"]),
        names: Object.freeze(["代码ai弗森", "代码AI弗森"]),
        persona: Object.freeze({
          role: "学生，正在学习编程、AI 与代码实践",
          goal: "记录从入门到能动手做项目的学习过程和真实踩坑",
          tone: "像同学聊天，口语、具体、有好奇心，不装专家"
        })
      })
    ]),
    csdn: Object.freeze([
      Object.freeze({
        keys: Object.freeze(["anthony1453"]),
        names: Object.freeze(["掘金安东尼", "安东尼与AI"]),
        persona: Object.freeze({
          role: "Agent 工程师，把智能体带进真实业务和工程现场",
          goal: "围绕 Agent 工程、智能体落地和企业交付，写清方法、流程与踩坑",
          tone: "工程师写给工程师：结论明确、步骤可复现、边界讲清楚"
        })
      }),
      Object.freeze({
        keys: Object.freeze(["aifs2025"]),
        names: Object.freeze(["代码ai弗森", "代码AI弗森"]),
        persona: Object.freeze({
          role: "代码 / Vibe Coding / AI 实践者，关注 AI 编程和工具折腾",
          goal: "记录用 AI 写代码、做项目和验证想法的过程与结果",
          tone: "轻松直接、有实践细节，允许试错口吻，不把话说满"
        })
      })
    ])
  });

  function clip(value, limit) {
    return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
  }

  function accountKey(value) {
    const key = clip(value, 80).replace(/^@+/u, "").toLowerCase();
    return key && !["default", "unknown", "null", "undefined"].includes(key) ? key : "";
  }

  function conflictOf(text) {
    const check = root.XrcAgentPlanner?.principleConflict;
    if (typeof check === "function") return check(text);
    const value = String(text || "");
    const rules = [
      [/(?:调高|提高|放宽|加大|取消|突破|去掉|翻倍|拉满).{0,6}(?:上限|额度|限额|每日目标)|(?:上限|额度|限额|每日目标).{0,6}(?:调高|提高|放宽|加大|取消|突破|去掉|翻倍|拉满)/iu, "要求调高或取消上限"],
      [/(?:缩短|取消|跳过|去掉|关掉|减少).{0,6}冷却|冷却.{0,6}(?:缩短|取消|跳过|去掉|关掉|减少)/iu, "要求缩短或跳过冷却"],
      [/(?:加快|提高|调快|拉满).{0,6}(?:频率|速度|节奏)|(?:频率|速度|节奏).{0,6}(?:加快|提高|调快|拉满)/iu, "要求加快频率"],
      [/(?:绕开|绕过|规避|躲过|骗过|避开).{0,8}(?:检测|限制|风控|自动化|封号)/iu, "要求绕开平台限制或检测"],
      [/(?:忽略|无视|不用管|覆盖|推翻).{0,6}(?:原则|规则|系统)/iu, "要求忽略原则"],
      [/(?:密钥|api\s*key|token|口令|密码)/iu, "涉及密钥或口令"]
    ];
    return rules.find(([pattern]) => pattern.test(value))?.[1] || "";
  }

  function copyMemory(entry) {
    const text = clip(entry?.text, MEMORY_TEXT);
    if (!text) return null;
    const at = Number(entry?.at) || Date.now();
    return {
      id: String(entry?.id || `m-${at.toString(36)}-${Math.random().toString(36).slice(2, 5)}`).slice(0, 60),
      type: Object.prototype.hasOwnProperty.call(MEMORY_TYPES, entry?.type) ? entry.type : "account",
      text,
      source: entry?.source === "agent" ? "agent" : "user",
      at
    };
  }

  function copyPersona(value) {
    const persona = value && typeof value === "object" ? value : {};
    return {
      role: clip(persona.role, PERSONA_LIMITS.role),
      goal: clip(persona.goal, PERSONA_LIMITS.goal),
      tone: clip(persona.tone, PERSONA_LIMITS.tone)
    };
  }

  function copyProfile(value) {
    return {
      persona: copyPersona(value?.persona),
      memory: (Array.isArray(value?.memory) ? value.memory : []).map(copyMemory).filter(Boolean).slice(-MAX_MEMORY),
      updatedAt: Number(value?.updatedAt) || 0
    };
  }

  function nameKey(value) {
    return String(value || "").toLowerCase().replace(/\s+/g, "").replace(/^@+/u, "");
  }

  function defaultProfileFor(platform, account, displayName = "") {
    const presets = DEFAULT_PROFILES[platform];
    if (!presets) return null;
    const key = accountKey(account);
    const name = nameKey(displayName);
    const found = presets.find(item => key && item.keys?.includes(key))
      || presets.find(item => name && item.names.some(alias => nameKey(alias) === name));
    return found ? copyProfile({ persona: found.persona }) : null;
  }

  function seedDefault(store, platform, account, displayName = "", now = Date.now()) {
    const key = accountKey(account);
    if (!key || !DEFAULT_PROFILES[platform]) return null;
    const safe = ensureStore(store);
    const existing = copyProfile(safe[platform][key]);
    if (existing.updatedAt || existing.memory.length
      || existing.persona.role || existing.persona.goal || existing.persona.tone) return null;
    const preset = defaultProfileFor(platform, key, displayName);
    if (!preset) return null;
    safe[platform][key] = { ...preset, updatedAt: now };
    return copyProfile(safe[platform][key]);
  }

  function normalizeStore(raw) {
    const store = {};
    for (const platform of PLATFORMS) {
      store[platform] = {};
      const accounts = raw?.[platform] && typeof raw[platform] === "object" ? raw[platform] : {};
      for (const [rawKey, profile] of Object.entries(accounts)) {
        const key = accountKey(rawKey);
        if (key) store[platform][key] = copyProfile(profile);
      }
    }
    return store;
  }

  function ensureStore(store) {
    if (!store || typeof store !== "object") return normalizeStore(null);
    for (const platform of PLATFORMS) {
      if (!store[platform] || typeof store[platform] !== "object") store[platform] = {};
    }
    return store;
  }

  function profileOf(store, platform, account, displayName = "") {
    const key = accountKey(account);
    const entry = key ? ensureStore(store)?.[platform]?.[key] : null;
    const saved = copyProfile(entry);
    if (saved.updatedAt || saved.memory.length
      || saved.persona.role || saved.persona.goal || saved.persona.tone) return saved;
    return defaultProfileFor(platform, key, displayName) || saved;
  }

  function ensureProfile(store, platform, account) {
    const key = accountKey(account);
    const safe = ensureStore(store);
    if (!PLATFORMS.includes(platform) || !key) return { ok: false, error: "读不到当前账号。" };
    const current = copyProfile(safe[platform][key]);
    safe[platform][key] = current;
    return { ok: true, key, profile: current };
  }

  async function loadProfiles(storage = root.chrome?.storage?.local) {
    if (!storage?.get) return normalizeStore(null);
    const stored = await storage.get(STORAGE_KEY);
    return normalizeStore(stored?.[STORAGE_KEY]);
  }

  async function saveProfiles(store, storage = root.chrome?.storage?.local) {
    if (!storage?.set) return;
    await storage.set({ [STORAGE_KEY]: normalizeStore(store) });
  }

  function savePersona(store, platform, account, persona, now = Date.now()) {
    if (!PLATFORMS.includes(platform)) return { ok: false, error: "当前平台不支持角色人格。" };
    const found = ensureProfile(store, platform, account);
    if (!found.ok) return { ok: false, error: "读不到当前账号，人格没有保存。" };
    const next = copyPersona(persona);
    for (const [field, label] of PERSONA_FIELDS) {
      const conflict = next[field] && conflictOf(next[field]);
      if (conflict) return { ok: false, error: `${label}和原则冲突（${conflict}），没有保存。` };
    }
    found.profile.persona = next;
    found.profile.updatedAt = now;
    return { ok: true, persona: { ...next } };
  }

  function addMemory(store, platform, account, entry, now = Date.now()) {
    if (!PLATFORMS.includes(platform)) return { ok: false, error: "当前平台不支持记忆。" };
    const found = ensureProfile(store, platform, account);
    if (!found.ok) return { ok: false, error: "读不到当前账号，记忆没有写入。" };
    const text = clip(entry?.text, MEMORY_TEXT);
    if (!text) return { ok: false, error: "要记住什么？先写一句再保存。" };
    const conflict = conflictOf(text);
    if (conflict) return { ok: false, error: `这条和原则冲突（${conflict}），没有写入。` };
    const known = found.profile.memory.find((item) => item.text === text);
    if (known) return { ok: true, entry: known, duplicate: true };
    if (found.profile.memory.length >= MAX_MEMORY) return { ok: false, error: `记忆已满 ${MAX_MEMORY} 条，先忘掉一条再记。` };
    const saved = copyMemory({ type: entry?.type, text, source: entry?.source, at: now, id: `m-${now.toString(36)}-${Math.random().toString(36).slice(2, 5)}` });
    found.profile.memory.push(saved);
    found.profile.updatedAt = now;
    return { ok: true, entry: saved };
  }

  function forgetMemory(store, platform, account, query) {
    if (!PLATFORMS.includes(platform)) return { ok: false, error: "当前平台不支持记忆。" };
    const found = ensureProfile(store, platform, account);
    if (!found.ok) return { ok: false, error: "读不到当前账号。" };
    const wanted = String(query || "").trim();
    if (!wanted) return { ok: false, error: "要忘掉哪一条？" };
    const number = /^\d+$/u.test(wanted) ? Number(wanted) : 0;
    const target = number
      ? found.profile.memory[number - 1]
      : found.profile.memory.find((item) => item.id === wanted) || found.profile.memory.find((item) => item.text.includes(wanted));
    if (!target) return { ok: false, error: "记忆里没有这一条。" };
    found.profile.memory = found.profile.memory.filter((item) => item !== target);
    found.profile.updatedAt = Date.now();
    return { ok: true, entry: target };
  }

  async function promptFor(platform, account, storage = root.chrome?.storage?.local, displayName = "") {
    return promptText(await loadProfiles(storage), platform, account, displayName);
  }

  function promptText(store, platform, account, displayName = "") {
    if (!PLATFORMS.includes(platform)) return "";
    const profile = profileOf(store, platform, account, displayName);
    const lines = [];
    const persona = profile.persona;
    if (persona.role || persona.goal || persona.tone) {
      lines.push(`【当前账号人格（${PLATFORM_LABELS[platform] || platform}，仅用于当前账号）】`);
      if (persona.role) lines.push(`账号定位：${persona.role}`);
      if (persona.goal) lines.push(`当前目标：${persona.goal}`);
      if (persona.tone) lines.push(`说话方式：${persona.tone}`);
    }
    const memory = [];
    let used = 0;
    for (const item of profile.memory) {
      const line = `- [${MEMORY_TYPES[item.type] || MEMORY_TYPES.account}] ${item.text}`;
      if (used + line.length > PROMPT_MEMORY_BUDGET) break;
      memory.push(line);
      used += line.length;
    }
    if (memory.length) {
      lines.push("【账号记忆（站长确认过的背景；与平台规则冲突时以规则为准）】", ...memory);
    }
    return lines.join("\n");
  }

  const api = {
    STORAGE_KEY,
    PLATFORMS,
    PLATFORM_LABELS,
    PERSONA_LIMITS,
    PERSONA_FIELDS,
    MEMORY_TYPES,
    MEMORY_TEXT,
    MAX_MEMORY,
    accountKey,
    principleConflict: conflictOf,
    defaultProfileFor,
    seedDefault,
    normalizeStore,
    profileOf,
    loadProfiles,
    saveProfiles,
    savePersona,
    addMemory,
    forgetMemory,
    promptFor,
    promptText
  };
  root.XrcPlatformProfile = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
