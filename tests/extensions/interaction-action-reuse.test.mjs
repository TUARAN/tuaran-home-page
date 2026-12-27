import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const taxonomy = require(path.join(root, "tools/x-reply-clipboard-extension/actionTaxonomy.js"));
const feedPlatform = require(path.join(root, "tools/x-reply-clipboard-extension/feedPlatform.js"));
const csdnCore = require(path.join(root, "tools/x-reply-clipboard-extension/csdn/core.js"));
const juejinCore = require(path.join(root, "tools/x-reply-clipboard-extension/juejin/core.js"));

test("动作定义统一到规范动作且保留既有七类归属", () => {
  assert.equal(taxonomy.actionDefinition("like").categoryId, "express");
  assert.equal(taxonomy.category(taxonomy.actionDefinition("comment").categoryId).label, "对话");
  assert.equal(taxonomy.actionDefinition("followBack").categoryId, "connect");
  assert.equal(taxonomy.actionDefinition("article").categoryId, "create");
  assert.equal(taxonomy.actionOf("x", "likes-posts"), "like");
  assert.equal(taxonomy.actionOf("x", "mutual-follow-back"), "followBack");
  assert.equal(taxonomy.actionOf("x", "post-prune"), "prune");
  assert.equal(taxonomy.actionOf("github", "repo-star"), "star");
  assert.equal(taxonomy.actionOf("x", "not-a-task"), "");
});

test("feed 平台从共享规格生成任务并保留原有序号、标签和节奏", () => {
  const zhihu = feedPlatform.createCore({
    platform: "zhihu", prefix: "zhihu", name: "知乎", labels: { like: "点赞", comment: "评论", follow: "关注" },
    receipts: { like: "like", comment: "comment", follow: "follow" },
  });
  assert.deepEqual(zhihu.TASKS.map((task) => task.id), ["like", "comment", "follow"]);
  assert.deepEqual(zhihu.TASKS.map((task) => task.action), ["like", "comment", "follow"]);
  assert.equal(zhihu.dailyLimit("like"), 10);
  assert.equal(zhihu.dailyLimit("follow"), 5);
  assert.equal(zhihu.intervalFor("follow"), 30 * 60000);

  const csdn = csdnCore.TASKS.map((task) => [task.id, task.action, task.ruleId, task.receipt]);
  assert.deepEqual(csdn, [
    ["broadcast", "broadcast", "csdn-broadcast", "fan-broadcast"],
    ["article-like", "like", "csdn-article-like", "article-like"],
    ["article-comment", "comment", "csdn-article-comment", "article-comment"],
    ["follow", "follow", "csdn-follow-blogger", "follow-blogger"],
  ]);
  assert.equal(csdnCore.dailyLimit("article-like"), 50);
  assert.equal(csdnCore.dailyLimit("article-comment"), 50);
  assert.equal(csdnCore.dailyLimit("follow"), 5);
  assert.equal(csdnCore.dailyLimit("broadcast"), Infinity);

  assert.deepEqual(juejinCore.FEED_TASKS.map((task) => [task.id, task.kind, task.action, task.ruleId]), [
    ["articleLike", "post", "like", "juejin-feed-article-like"],
    ["articleComment", "post", "comment", "juejin-feed-article-comment"],
    ["pinLike", "pin", "like", "juejin-feed-pin-like"],
    ["pinComment", "pin", "comment", "juejin-feed-pin-comment"],
    ["follow", "post", "follow", "juejin-user-follow"],
  ]);
  assert.equal(juejinCore.dailyLimit("articleLike"), 10);
  assert.equal(juejinCore.dailyLimit("follow"), 5);
  assert.equal(juejinCore.feedInterval("follow"), 30 * 60000);
});

test("目标校验和重试时间由公共策略统一提供", () => {
  assert.deepEqual(taxonomy.validateActionTarget("zhihu", "like", "writer", ""),
    { ok: false, error: "目标内容无效" });
  assert.deepEqual(taxonomy.validateActionTarget("zhihu", "follow", "writer", "Writer"),
    { ok: false, error: "不能关注自己" });
  assert.deepEqual(taxonomy.validateActionTarget("zhihu", "follow", "writer", "Reader"),
    { ok: true, target: "Reader" });
  assert.deepEqual(taxonomy.validateActionTarget("csdn", "follow", "writer", ""),
    { ok: false, error: "目标博主无效" });
  assert.deepEqual(taxonomy.validateActionTarget("csdn", "follow", "writer", "bad name"),
    { ok: false, error: "目标博主无效" });
  assert.deepEqual(taxonomy.validateActionTarget("csdn", "article-like", "writer", "abc"),
    { ok: false, error: "目标文章无效" });
  assert.deepEqual(csdnCore.validateTarget("follow", "writer", "reader"),
    { ok: true, target: "reader" });

  assert.equal(taxonomy.retryAt(1000, "network", { retryMs: 900000, limitRetryMs: 21600000 }), 901000);
  assert.equal(taxonomy.retryAt(1000, "quota", { retryMs: 900000, limitRetryMs: 21600000 }), 21601000);
  assert.equal(feedPlatform.retryAt(1000, "limited"), 1000 + 6 * 60 * 60000);
  assert.equal(csdnCore.retryAt(1000, "api-error"), 1000 + csdnCore.RETRY_MS);
});
