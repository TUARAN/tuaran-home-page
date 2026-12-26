(function (root) {
  "use strict";
  const feed = root.XrcFeedPlatform || (typeof require === "function" ? require("../feedPlatform.js") : null);
  if (!feed) throw new Error("feedPlatform.js 没有加载");
  const core = feed.createCore({
    platform: "toutiao",
    prefix: "tia",
    name: "今日头条",
    feedUrl: "https://www.toutiao.com/",
    labels: { like: "点赞内容", comment: "评论内容", follow: "关注作者" },
    receipts: { like: "toutiao-like", comment: "toutiao-comment", follow: "toutiao-follow" },
    commentScene: "今日头条文章或微头条。站在读者角度，针对内容里一个具体做法、结论或边界补一句自然的中文评论。像头条读者留言，短、口语、有信息量；没有新内容就跳过。",
    receiptGlobal: "ToutiaoCommunityReceipt"
  });
  root.ToutiaoInteractionCore = core;
  if (typeof module === "object" && module.exports) module.exports = core;
})(typeof globalThis !== "undefined" ? globalThis : this);
