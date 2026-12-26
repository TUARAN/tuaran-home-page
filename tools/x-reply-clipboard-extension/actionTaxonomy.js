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
  const categoryOf = (platform, task) => category(Object.hasOwn(TASKS[platform] || {}, task) ? TASKS[platform][task] : "");
  const labelOf = (platform, task) => categoryOf(platform, task)?.label || "";

  const api = Object.freeze({ CATEGORIES, MAINTAIN, TASKS, category, categoryOf, labelOf });
  root.InteractionTaxonomy = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
