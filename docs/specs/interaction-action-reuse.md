# 大互动任务动作复用

本文件记录「动作 × 平台适配器 × 策略」的复用契约与整改阶段。平台账号、页面操作和平台额度属于各自适配器；点赞、评论、关注等动作的语义、任务契约、目标校验、重试时间和共享任务定义由公共层维护。Issue: #1316。

## 分层

| 层 | 负责 | 位置 |
| --- | --- | --- |
| 动作契约 | 动作 ID、七类归属、目标类型（内容 / 账号 / 仓库 / 受众 / 无） | `actionTaxonomy.js` 的 `ACTIONS` |
| 平台任务规格 | 该平台每个动作的任务 id、回执 id、标签、规则链接、类型（文章 / 沸点等）、日上限、间隔/频率模式 | `actionTaxonomy.js` 的 `FEED_ACTION_SPECS` |
| 平台适配器 | 当前账号识别、页面定位、点击/接口、确认成功、平台特有的错误或额度限制 | `zhihu/`、`toutiao/`、`csdn/`、`juejin/`、`xhs/`、`github/`、X 脚本 |
| 策略与调度 | 是否到期、今日次数、失败重试、冷却、排班、页签、回执与日报 | `feedPlatform.js`、`csdn/core.js`、`juejin/core.js`、`platformScheduler.js`、`platformReceipt.js` |

## 已登记的 feed 动作（第一阶段）

共享 `FEED_ACTION_SPECS` 目前覆盖：

| 平台 | 点赞 | 评论 | 关注 |
| --- | --- | --- | --- |
| 知乎 | `like`（10/天，10 分钟） | `comment`（10/天，10 分钟） | `follow`（5/天，30 分钟） |
| 今日头条 | `like`（10/天，10 分钟） | `comment`（10/天，10 分钟） | `follow`（5/天，30 分钟） |
| CSDN | `article-like`（50/天，按速度档） | `article-comment`（50/天，按速度档） | `follow`（5/天，30 分钟） |
| 掘金 | `articleLike`、`pinLike`（各 10/天，10 分钟） | `articleComment`、`pinComment`（各 10/天，10 分钟） | `follow`（5/天，30 分钟） |

CSDN 群发与掘金签到、沸点、文章仍保留各自平台任务，但在同一 `actionTaxonomy` 文件中登记动作类型与目标校验。平台页面循环、入口 URL、登录阻断和平台额度判断未统一，避免为了抽象改变现有行为。

## 已复用的能力

- `buildActionTasks(platform, ...)`：由动作表生成任务对象，保留既有 id/回执/标签/分类/`ruleId`/`hasPace`；知乎、今日头条、CSDN、掘金已接入。
- `taskPolicy(platform, task)`：统一读取日上限与间隔，平台核心保留旧常量作为兼容回退。
- `validateActionTarget(platform, task, account, targetId)`：统一定义空目标、账号自助限制与 CSDN 的博主/文章目标格式；feedPlatform 与 CSDN 后台已共用。
- `retryAt(now, errorCode)`：普通失败 15 分钟、额度/受限 6 小时，feedPlatform 与 CSDN 共用。
- `actionOf(platform, task)`：按任务 id 或回执 id 查到规范动作（含 X 分类映射），供后续迁移和测试使用。

## 后续阶段（未在本次改动）

- X：点赞、评论、关注/回关的循环与专门任务（`likes-posts`、`timeline`、`mutual-*`）仍由 `content.js` / `mutual.js` / `loop.js` 分别实现；下一阶段先统一动作策略与目标/回执校验，不合并内容流与关注页的页面适配。
- 小红书、GitHub：目前只登记动作分类与目标；发布笔记、私信群发、Star/Issue 的专用流程仍在各平台脚本，后续再替换共享执行器。
- 页面自动化的适配接口（定位目标、执行、确认、恢复）尚未下沉为统一 runner，先完成动作任务契约和策略复用，避免一次性大改 7 个平台。

## 记录

- 2026-12-27：完成第一阶段整理；`actionTaxonomy.js` 成为动作目录、平台动作任务与校验的唯一正本；`feedPlatform.js`、`csdn/core.js`、`csdn/background.js`、`juejin/core.js` 改用共享契约；回归测试覆盖 action 映射、政策值、目标校验和重试时间，不改平台限额与安全边界。
