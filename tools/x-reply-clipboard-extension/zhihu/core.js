(function (root) {
  "use strict";
  const feed = root.XrcFeedPlatform || (typeof require === "function" ? require("../feedPlatform.js") : null);
  if (!feed) throw new Error("feedPlatform.js 没有加载");
  const core = feed.createCore({
    platform: "zhihu",
    prefix: "zhia",
    name: "知乎",
    feedUrl: "https://www.zhihu.com/",
    labels: { like: "点赞内容", comment: "评论内容", follow: "关注作者" },
    receipts: { like: "zhihu-like", comment: "zhihu-comment", follow: "zhihu-follow" },
    commentScene: "知乎问答、文章或想法。站在读者角度，针对回答里一个具体做法、结论或边界补一句自然的中文评论。像知乎读者留言，短、口语、有信息量；没有新内容就跳过。",
    receiptGlobal: "ZhihuCommunityReceipt"
  });
  root.ZhihuInteractionCore = core;
  if (typeof module === "object" && module.exports) module.exports = core;
})(typeof globalThis !== "undefined" ? globalThis : this);
