// 七类动作：所有平台的任务都按这里归类。插件面板、x.2aran.com 和测试共用这一份。
// 只负责归类与名称。任务 id、存储键、消息类型和日上限由各平台自己维护。
(function initInteractionTaxonomy(root) {
  "use strict";

  const CATEGORIES = Object.freeze([
    { id: "sense", label: "感知", icon: "◎", actions: ["浏览", "停留", "搜索", "看主页"], meaning: "先了解对方，再决定要不要互动" },
    { id: "express", label: "表态", icon: "♥", actions: ["点赞", "收藏", "点踩", "投票", "Star", "打赏"], meaning: "我看见了，我的态度是这样" },
    { id: "talk", label: "对话", icon: "✎", actions: ["评论", "回复", "私信", "@"], meaning: "我有话对你说" },
    { id: "spread", label: "传播", icon: "⇄", actions: ["转发", "引用", "分享到站外"], meaning: "我用自己的信誉推荐你" },
    { id: "connect", label: "连接", icon: "↗", actions: ["关注", "订阅", "加入社群", "拉列表"], meaning: "以后还想继续来往" },
    { id: "create", label: "创作", icon: "▣", actions: ["发帖", "写文章", "直播", "合作发布", "提 Issue"], meaning: "给别人一个来互动的理由" },
    { id: "close", label: "收束", icon: "✧", actions: ["取关", "删帖", "拉黑", "屏蔽", "改可见范围"], meaning: "划边界，清理关系" },
  ].map((item) => Object.freeze({ ...item, actions: Object.freeze(item.actions) })));

  // 签到只维护自己的账号，没有互动对象，单列在七类之外。
  const MAINTAIN = Object.freeze({ id: "maintain", label: "维护", icon: "◷", actions: Object.freeze(["签到", "补签"]), meaning: "保持账号可用，没有互动对象" });

  const byTask = (groups) => Object.freeze(Object.fromEntries(
    Object.entries(groups).flatMap(([category, tasks]) => tasks.map((task) => [task, category])),
  ));

  // 同一任务在面板模式和社区回执里可能叫不同的名字，两种都登记。
  const TASKS = Object.freeze({
    x: byTask({
      express: ["likes-posts", "likes-replies", "post-like", "reply-like"],
      talk: ["timeline", "notifications", "reply-dm", "kol", "community-copy", "timeline-reply", "notification-reply", "kol-reply"],
      spread: ["site-forward", "community-share"],
      connect: ["mutual-followBack", "mutual-targetFollow", "mutual-searchFollow", "mutual-follow-back", "mutual-target-follow", "mutual-search-follow"],
      create: ["poster", "poster-en", "poster-premium", "poster-x", "poster-mutual", "poster-xhs", "article", "tweet-post", "article-draft"],
      close: ["mutual-unfollow", "mutual-unfollowNonSc", "prune-posts", "prune-replies", "mutual-unfollow-non-sc", "post-prune", "reply-prune"],
    }),
    juejin: byTask({
      express: ["articleLike", "pinLike", "feed-article-like", "feed-pin-like"],
      talk: ["articleComment", "pinComment", "feed-article-comment", "feed-pin-comment"],
      connect: ["follow", "user-follow"],
      create: ["pin", "article", "pin-post", "article-post"],
      maintain: ["checkin", "makeupCheckin", "daily-checkin", "checkin-makeup"],
    }),
    xiaohongshu: byTask({
      talk: ["comment", "recommend-comment"],
      create: ["poster", "note-post"],
      close: ["private"],
    }),
    csdn: byTask({
      express: ["article-like"],
      talk: ["broadcast", "fan-broadcast", "article-comment"],
      connect: ["follow", "follow-blogger"],
    }),
    github: byTask({
      express: ["repo-star"],
      create: ["issue-create"],
    }),
    zhihu: byTask({
      express: ["like", "zhihu-like"],
      talk: ["comment", "zhihu-comment"],
      connect: ["follow", "zhihu-follow"],
    }),
    toutiao: byTask({
      express: ["like", "toutiao-like"],
      talk: ["comment", "toutiao-comment"],
      connect: ["follow", "toutiao-follow"],
    }),
  });

  const ALL = Object.freeze([...CATEGORIES, MAINTAIN]);
  const category = (id) => ALL.find((item) => item.id === id) || null;
  /** 未登记的任务返回 null，由调用方决定怎么显示，不猜类别。 */
  const platformKey = (platform) => platform === "xhs" ? "xiaohongshu" : platform;
  const categoryOf = (platform, task) => {
    const tasks = TASKS[platformKey(platform)];
    return tasks && Object.hasOwn(tasks, task) ? category(tasks[task]) : null;
  };
  const labelOf = (platform, task) => categoryOf(platform, task)?.label || "";

  // Canonical action contracts shared by platform task definitions and core policy.
  // Platform adapters still own page/API differences; this table owns what an action means.
  const ACTIONS = Object.freeze({
    like: Object.freeze({ id: "like", categoryId: "express", label: "点赞", targetType: "content" }),
    comment: Object.freeze({ id: "comment", categoryId: "talk", label: "评论", targetType: "content" }),
    follow: Object.freeze({ id: "follow", categoryId: "connect", label: "关注", targetType: "account" }),
    followBack: Object.freeze({ id: "followBack", categoryId: "connect", label: "回关", targetType: "account" }),
    star: Object.freeze({ id: "star", categoryId: "express", label: "Star", targetType: "repo" }),
    post: Object.freeze({ id: "post", categoryId: "create", label: "发布", targetType: "none" }),
    article: Object.freeze({ id: "article", categoryId: "create", label: "写文章", targetType: "none" }),
    checkin: Object.freeze({ id: "checkin", categoryId: "maintain", label: "签到", targetType: "none" }),
    broadcast: Object.freeze({ id: "broadcast", categoryId: "talk", label: "群发", targetType: "audience" }),
    prune: Object.freeze({ id: "prune", categoryId: "close", label: "清理", targetType: "content" }),
    unfollow: Object.freeze({ id: "unfollow", categoryId: "close", label: "取关", targetType: "account" }),
    issue: Object.freeze({ id: "issue", categoryId: "create", label: "提 Issue", targetType: "repo" }),
  });

  // Action/task definitions for the reusable feed actions (like/comment/follow).
  // Values stay aligned with the existing per-platform limits; no policy is tightened or relaxed here.
  const FEED_ACTION_SPECS = Object.freeze({
    zhihu: Object.freeze([
      { id: "like", action: "like", label: "点赞内容", receipt: "zhihu-like", ruleId: "zhihu-like", hasPace: false, dailyLimit: 10, intervalMs: 10 * 60 * 1000 },
      { id: "comment", action: "comment", label: "评论内容", receipt: "zhihu-comment", ruleId: "zhihu-comment", hasPace: false, dailyLimit: 10, intervalMs: 10 * 60 * 1000 },
      { id: "follow", action: "follow", label: "关注作者", receipt: "zhihu-follow", ruleId: "zhihu-follow", hasPace: false, dailyLimit: 5, intervalMs: 30 * 60 * 1000 },
    ].map(Object.freeze)),
    toutiao: Object.freeze([
      { id: "like", action: "like", label: "点赞内容", receipt: "toutiao-like", ruleId: "toutiao-like", hasPace: false, dailyLimit: 10, intervalMs: 10 * 60 * 1000 },
      { id: "comment", action: "comment", label: "评论内容", receipt: "toutiao-comment", ruleId: "toutiao-comment", hasPace: false, dailyLimit: 10, intervalMs: 10 * 60 * 1000 },
      { id: "follow", action: "follow", label: "关注作者", receipt: "toutiao-follow", ruleId: "toutiao-follow", hasPace: false, dailyLimit: 5, intervalMs: 30 * 60 * 1000 },
    ].map(Object.freeze)),
    csdn: Object.freeze([
      { id: "broadcast", action: "broadcast", label: "群发粉丝私信", receipt: "fan-broadcast", ruleId: "csdn-broadcast", hasPace: false, dailyLimit: Infinity },
      { id: "article-like", action: "like", label: "点赞文章", receipt: "article-like", ruleId: "csdn-article-like", hasPace: true, defaultPace: "medium", dailyLimit: 50, targetPattern: /^\d+$/, targetError: "目标文章无效" },
      { id: "article-comment", action: "comment", label: "评论文章", receipt: "article-comment", ruleId: "csdn-article-comment", hasPace: true, defaultPace: "medium", dailyLimit: 50, targetPattern: /^\d+$/, targetError: "目标文章无效" },
      { id: "follow", action: "follow", label: "关注博主", receipt: "follow-blogger", ruleId: "csdn-follow-blogger", hasPace: false, dailyLimit: 5, intervalMs: 30 * 60 * 1000, targetPattern: /^[a-z0-9_-]{1,80}$/i, targetError: "目标博主无效", selfFollowError: "不能关注自己" },
    ].map(Object.freeze)),
    juejin: Object.freeze([
      { id: "articleLike", action: "like", kind: "post", label: "首页文章点赞", receipt: "feed-article-like", ruleId: "juejin-feed-article-like", hasPace: false, dailyLimit: 10, intervalMs: 10 * 60 * 1000 },
      { id: "articleComment", action: "comment", kind: "post", label: "首页文章评论", receipt: "feed-article-comment", ruleId: "juejin-feed-article-comment", hasPace: false, dailyLimit: 10, intervalMs: 10 * 60 * 1000 },
      { id: "pinLike", action: "like", kind: "pin", label: "首页沸点点赞", receipt: "feed-pin-like", ruleId: "juejin-feed-pin-like", hasPace: false, dailyLimit: 10, intervalMs: 10 * 60 * 1000 },
      { id: "pinComment", action: "comment", kind: "pin", label: "首页沸点评论", receipt: "feed-pin-comment", ruleId: "juejin-feed-pin-comment", hasPace: false, dailyLimit: 10, intervalMs: 10 * 60 * 1000 },
      { id: "follow", action: "follow", kind: "post", label: "关注作者", receipt: "user-follow", ruleId: "juejin-user-follow", hasPace: false, dailyLimit: 5, intervalMs: 30 * 60 * 1000 },
    ].map(Object.freeze)),
  });

  const EXTRA_ACTION_TASKS = Object.freeze({
    x: {
      like: ["post-like", "reply-like", "likes-posts", "likes-replies"],
      comment: ["timeline-reply", "notification-reply", "kol-reply", "timeline", "notifications", "kol", "reply-dm"],
      follow: ["mutual-target-follow", "mutual-search-follow", "mutual-targetFollow", "mutual-searchFollow"],
      followBack: ["mutual-follow-back", "mutual-followBack"],
      post: ["tweet-post", "poster", "poster-en", "poster-premium", "poster-x", "poster-mutual", "poster-xhs", "community-share", "community-copy", "site-forward"],
      article: ["article-draft", "article"],
      prune: ["post-prune", "reply-prune", "prune-posts", "prune-replies"],
      unfollow: ["mutual-unfollow", "mutual-unfollow-non-sc", "mutual-unfollowNonSc"],
    },
    xiaohongshu: {
      comment: ["comment", "recommend-comment"],
      post: ["note-post", "poster"],
      prune: ["private"],
    },
    github: {
      star: ["repo-star"],
      issue: ["issue-create"],
    },
  });

  const actionTaskIndex = {};
  for (const [platform, specs] of Object.entries(FEED_ACTION_SPECS)) {
    const index = {};
    for (const spec of specs) {
      index[spec.id] = spec;
      index[spec.receipt] = spec;
    }
    actionTaskIndex[platform] = index;
  }
  for (const [platform, groups] of Object.entries(EXTRA_ACTION_TASKS)) {
    const index = actionTaskIndex[platform] ||= {};
    for (const [action, tasks] of Object.entries(groups)) {
      for (const task of tasks) {
        if (!index[task]) index[task] = { id: task, action };
      }
    }
  }
  for (const index of Object.values(actionTaskIndex)) Object.freeze(index);
  Object.freeze(actionTaskIndex);

  const actionDefinition = (action) => ACTIONS[String(action || "")] || null;
  const actionOf = (platform, task) => {
    const index = actionTaskIndex[platform] || null;
    return index && Object.hasOwn(index, task) ? index[task].action : "";
  };
  // 看板和规则目录共用这层名称。执行器可以复用同一个发布/评论接口，
  // 但问候、分享、私信等动作对用户的含义不同，仍要分开说明。
  const TASK_FAMILIES = Object.freeze([
    ["like", "点赞", "express", "likes"],
    ["star", "Star 仓库", "express", "github-star"],
    ["comment", "评论", "talk", "agent-comments"],
    ["reply", "回复评论", "talk", "reply-notifications"],
    ["dm", "回复私信", "talk", "reply-dm"],
    ["broadcast", "群发粉丝私信", "talk", "csdn-broadcast"],
    ["greeting", "社群问候", "talk", "community-copy"],
    ["forward", "转发文章", "spread", "site-forward"],
    ["share", "分享帖子", "spread", "community-share"],
    ["follow", "关注", "connect", "mutual-rules"],
    ["followBack", "回关", "connect", "mutual-followback"],
    ["post", "发布动态", "create", "poster"],
    ["article", "写文章草稿", "create", "write-article"],
    ["issue", "提 Issue", "create", "github-issue"],
    ["unfollow", "取关", "close", "cleanup-relations"],
    ["prune", "清理内容", "close", "clean"],
    ["visibility", "调整可见范围", "close", "xhs-private"],
    ["checkin", "签到与补签", "maintain", "juejin-checkin"],
  ].map(([id, label, categoryId, anchor]) => Object.freeze({ id, label, categoryId, anchor })));

  const familyOverrides = {
    x: { notifications: "reply", "notification-reply": "reply", "reply-dm": "dm",
      "community-copy": "greeting", "site-forward": "forward", "community-share": "share" },
    xiaohongshu: { private: "visibility" },
    juejin: { pin: "post", "pin-post": "post", article: "article", "article-post": "article",
      checkin: "checkin", makeupCheckin: "checkin", "daily-checkin": "checkin", "checkin-makeup": "checkin" },
  };
  const taskFamily = (platform, task) => {
    const key = platformKey(platform);
    const group = categoryOf(key, task);
    if (!group) return null;
    const id = familyOverrides[key]?.[task] || actionOf(key, task);
    return TASK_FAMILIES.find(item => item.id === id && item.categoryId === group.id) || null;
  };

  const taskSpec = (platform, task) => {
    const specs = FEED_ACTION_SPECS[platform] || [];
    return specs.find((spec) => spec.id === task) || null;
  };
  const taskPolicy = (platform, task) => {
    const spec = taskSpec(platform, task);
    if (!spec) return null;
    return Object.freeze({
      action: spec.action,
      dailyLimit: spec.dailyLimit,
      intervalMs: spec.intervalMs || 0,
      hasPace: Boolean(spec.hasPace),
      defaultPace: spec.defaultPace || "",
    });
  };

  function buildActionTasks(platform, { fallbackSpecs = null, filter = null, labels = null, receipts = null } = {}) {
    const specs = FEED_ACTION_SPECS[platform] || fallbackSpecs || [];
    return specs.filter((spec) => typeof filter !== "function" || filter(spec)).map((spec) => {
      const action = actionDefinition(spec.action);
      const receipt = receipts?.[spec.action] || spec.receipt;
      return {
        id: spec.id,
        category: labelOf(platform, receipt) || category(action?.categoryId)?.label || "",
        label: labels?.[spec.action] || spec.label || action?.label || spec.id,
        ruleId: spec.ruleId || `${platform}-${spec.id}`,
        hasPace: Boolean(spec.hasPace),
        ...(spec.defaultPace ? { defaultPace: spec.defaultPace } : {}),
        ...(spec.kind ? { kind: spec.kind } : {}),
        receipt,
        action: spec.action,
      };
    });
  }

  function validateActionTarget(platform, task, account, rawTarget) {
    const spec = taskSpec(platform, task);
    const action = actionOf(platform, task);
    const target = String(rawTarget || "").trim().slice(0, 120);
    if (!target) return { ok: false, error: spec?.targetError || "目标内容无效" };
    if (spec?.targetPattern && !spec.targetPattern.test(target)) return { ok: false, error: spec.targetError || "目标内容无效" };
    const self = String(account || "").replace(/^@+/u, "").trim().toLowerCase();
    if (["follow", "followBack", "unfollow"].includes(action) && self && target.toLowerCase() === self) {
      return { ok: false, error: spec?.selfFollowError || "不能关注自己" };
    }
    return { ok: true, target };
  }

  function retryAt(now = Date.now(), errorCode = "", { retryMs = 15 * 60000, limitRetryMs = 6 * 60 * 60000 } = {}) {
    const code = String(errorCode || "").toLowerCase();
    return now + (code === "quota" || code === "limited" ? limitRetryMs : retryMs);
  }

  // 三站旧版的“停止全部”会把清单里每一项都写成 false。单项偏好不再用于筛选。
  function scheduleDefaults(tasks, raw) {
    const scheduleEnabled = typeof raw?.scheduleEnabled === "boolean" ? raw.scheduleEnabled
      : !tasks.every(({ id }) => raw?.enabled?.[id] === false);
    return { scheduleEnabled, enabled: Object.fromEntries(tasks.map(({ id }) => [id, scheduleEnabled])) };
  }

  const api = Object.freeze({
    CATEGORIES, MAINTAIN, TASKS, category, categoryOf, labelOf, TASK_FAMILIES, taskFamily,
    ACTIONS, FEED_ACTION_SPECS, actionDefinition, actionOf, taskSpec, taskPolicy,
    buildActionTasks, validateActionTarget, retryAt, scheduleDefaults,
  });
  root.InteractionTaxonomy = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
