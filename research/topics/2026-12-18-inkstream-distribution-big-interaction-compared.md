---
title: 墨川 inkstream、东尼分发与大互动智能体：三方能力边界与可借鉴点
category: topics
date: 2026-12-18
time: 12:00
tags: [墨川, inkstream, 东尼分发, 大互动, 浏览器扩展, 多平台发布, 社区运营, 产品边界]
summary: 三方都在浏览器里操作内容平台，但主链路不同：墨川是本地采集—编辑—推草稿；东尼分发是站内工单化多平台发稿与成稿验收；大互动智能体是 X 与掘金的排班互动与社区回执。下文对照架构、默认发布策略与 2aran 耦合度，并给出分场景选型与可迁移的工程点。
tldr: 墨川服务「本机写稿/采稿、多站草稿」；东尼分发服务「站内文章/观点、十站级真发布与台账」；大互动服务「账号日更互动、效果回执与理论闭环」。掘金上三者可并存，应对外区分维护、全站发稿与本机写作三条入口，不宜合并为单一扩展或单一任务类型。
topic_type: product
subjects: [creator_economy]
content_type: build_log
assistance: cursor
model: composer-2.5
show_assistance: false
review_ready: false
ad_eligible: false
auto_images: false
pv: 0
---

> 适用范围：讨论的是站长在本站已落地的「东尼分发」「大互动智能体」与第三方开源项目「墨川 inkstream」的产品边界与工程借鉴，基于公开仓库说明、本仓源码与 2026-12-18 对墨川仓库的本地 `npm test`（157 项通过）。不构成对任何第三方产品的采购建议，也不改变各产品现有的风控与用户协议。

## 一、先给结论

三方都依赖 Chrome 系浏览器里的登录态与页面 DOM，但**要回答的问题不同**：

- **墨川 inkstream**（[Quick-Z/inkstream](https://github.com/Quick-Z/inkstream)）：采集 → 编辑 → 推送，数据在 IndexedDB，**默认只到草稿**；自动发布需在设置里按平台单独打开。
- **东尼分发 Skill + 分发任务台**（本仓 `lib/distribution/`、`/admin/article-distribution`）：从站内 `contentKey` 建任务，智能体按 harness 手册（当前 **1.21.0**）在调度电脑或访客浏览器执行，**以成稿链回报**为目标。
- **大互动智能体**（本仓 `tools/x-reply-clipboard-extension/`，manifest **5.26.3**）：X 评论/点赞/互关/发帖等排班任务 + 掘金签到/沸点/文章维护；通过 `community-actions` API 回执，与 `x.2aran.com` 工作台、日历、读本联动。

**选型口诀（站长侧）：** 全站长文发稿用东尼分发；X 与掘金日更互动用大互动；离线写作、采集素材、多站只存草稿可参考墨川。访客自备账号发稿可走东尼 Skill 或墨川类本机扩展，与大互动排班无关。

**工程上值得互借的：** 墨川的推送按钮透明回执与平台 STATUS 页；大互动的日上限、心跳与告警上云；东尼的 per-platform 内容 prep 与 `articleUrl` 验收。不建议把三套排班/任务/adapter 合并成一个扩展 ID。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 300" role="img" aria-label="三方数据流：墨川本机闭环，东尼分发经 D1 任务，大互动经社区回执上云">
<rect x="20" y="40" width="200" height="72" rx="8" class="sem-surface" stroke-width="1"/>
<text x="120" y="72" text-anchor="middle" font-size="13" font-weight="600">墨川</text>
<text x="120" y="92" text-anchor="middle" font-size="11">本机稿 → 平台草稿</text>
<rect x="260" y="40" width="200" height="72" rx="8" class="sem-surface" stroke-width="1"/>
<text x="360" y="72" text-anchor="middle" font-size="13" font-weight="600">东尼分发</text>
<text x="360" y="92" text-anchor="middle" font-size="11">D1 任务 → 成稿 URL</text>
<rect x="500" y="40" width="200" height="72" rx="8" class="sem-surface" stroke-width="1"/>
<text x="600" y="72" text-anchor="middle" font-size="13" font-weight="600">大互动</text>
<text x="600" y="92" text-anchor="middle" font-size="11">排班 → 回执 / 效果</text>
<path d="M 120 112 L 120 140 L 360 140 L 360 112" fill="none" stroke-width="1.2" marker-end="url(#arrow)" class="sem-edge"/>
<text x="240" y="132" text-anchor="middle" font-size="10">均无强耦合</text>
<path d="M 360 112 L 360 180 L 600 180 L 600 112" fill="none" stroke-width="1.2" stroke-dasharray="4 3" class="sem-edge"/>
<text x="480" y="168" text-anchor="middle" font-size="10">文章页脚本可触达 X</text>
<defs>
<marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
<path d="M0,0 L8,4 L0,8 z" class="sem-core"/>
</marker>
</defs>
</svg>
<figcaption>图 1：墨川与 2aran 无账号耦合；东尼分发与大互动共用站点 API，但任务模型与验收标准不同</figcaption>
</figure>

## 二、事实层

### 2.1 墨川 inkstream

| 项 | 可核对事实 |
|---|---|
| 许可与形态 | GitHub 开源；Chrome MV3 扩展，README 写明无需构建即可加载源码目录 |
| 流水线 | 采集（多平台单条 + 批量）、长文/图文/视频编辑、推送约 18 个平台；详见上游 [README](https://github.com/Quick-Z/inkstream/blob/main/README.md) 与 [STATUS.md](https://github.com/Quick-Z/inkstream/blob/main/STATUS.md) |
| 发布默认 | **只点保存类按钮**；`shared/auto-publish.js` 维护可选自动发布白名单，默认全关 |
| 自动化 | 确定性 adapter + `shared/msg-guard.js`（一次性密钥、来源校验）；非 LLM 驱动推送主路径 |
| Agent | MCP 连接器（`connector/`）主要服务**采集**，不是多平台发稿工单 |
| 本地验证 | 2026-12-18 在本机 clone 后 `npm ci && npm test`：**157 测试通过** |

### 2.2 东尼分发

| 项 | 可核对事实 |
|---|---|
| 正本 | `lib/distribution/harness.js`（`HARNESS_VERSION` **1.21.0**）、`playbooks.js` 平台手册；Skill 由 `skill.js` 生成，勿手改 `codex-skills` 副本 |
| 可执行平台 | 长文 **10**：掘金、知乎、X、微博、CSDN、小红书、头条、51CTO、思否、微信公众号；观点 **5**：掘金、X、知乎、微博、头条（`platformCatalog.js` 清单含更多占位形态） |
| 任务模型 | `jobs.js`：建任务时 Markdown/rich paste/XHS tiptap 等预处理；一次性 token 领取；逐平台 `action:result`；`resultRules.js` 约束 `articleUrl` |
| 执行者 | 调度电脑浏览器 + 智能体（Skill）；访客自备账号与 ego lite 为另一路径 |
| 后台 | `/admin/article-distribution`：建任务、任务台、执行者、复盘、批量取消等 |

### 2.3 大互动智能体

| 项 | 可核对事实 |
|---|---|
| 品牌与 IA | [docs/specs/big-interaction-multi-platform.md](../../docs/specs/big-interaction-multi-platform.md)（2026-12-18）：对外「大互动 / 大互动智能体」；`x.2aran.com` 先选平台（首期 X、掘金）再看账号 |
| 扩展 | 单包单版本号；X 侧 `content.js` 任务队列；掘金 `juejin/`：签到、补签、沸点、文章/草稿 |
| 站点 API | `lib/community/communityActions.js`：`COMMUNITY_ACTION_TASKS` 登记任务类型；回执 URL `https://2aran.com/api/community-actions/report`；默认模型可走 `model-chat` |
| 与发稿关系 | 含 `article-draft`、`site-forward`、`community-share` 等 X 任务，**不是**东尼式十站长文分发 prep + 成稿验收 |
| 风控 | 日计划、节奏、冷却、限流回执；部分工具明确「填入发帖框，不发送」 |

### 2.4 能力对照（摘要）

| 能力 | 墨川 | 东尼分发 | 大互动 |
|---|:---:|:---:|:---:|
| 多平台长文推送 | ✅ 广 | ✅ 深（10 站手册） | ⚠️ X Articles / 掘金维护级 |
| 观点/沸点 | ✅ | ✅ `short` | ✅ 掘金沸点任务 |
| 评论/点赞/互关排班 | ❌ | ❌ | ✅ |
| 采集/素材库 | ✅ | ❌ | ⚠️ 归档/盘点类 |
| 站内文章管线（作者块、短链、富文本粘贴包） | ❌ | ✅ | ⚠️ 读文章页辅助 X |
| 云端任务台账 | ❌ | ✅ D1 | ⚠️ 回执 + 监控，非分发工单 |
| 默认终点 | 草稿 | 成稿/收稿 | 混合（排班可发；盘点可不发送） |

## 三、结构分析

### 3.1 自动化范式：脚本、智能体、排班引擎

墨川把「填编辑器、传图、点保存」写成 **adapter 状态机**，用测试锁住 richtext 降级、标题上限、沸点 1000 字等边界。优势是行为可重复、成本低；劣势是平台改版后需跟进 adapter，与东尼 playbook 维护类似，但东尼还依赖 LLM 读手册补偏差。

东尼分发把「怎么做」放在 **playbook + harness 自然语言规则**，由 Playwright 智能体执行。优势是复杂页面（富文本粘贴、图床替换、核对 API）可写成分步手册；劣势是单次任务 token 与耗时长，需要任务台、执行者建议（如多平台拆批）和复盘闭环。

大互动把「今天做什么」交给 **taskEngine 排班**，用模型生成回复与规划（`agentPlanner.js`），用社区回执证明「做过」。优势是贴近账号运营与效果回查（outcome、实验分组）；劣势是领域窄，不宜承接跨十站的长文发稿 SLA。

### 3.2 发布哲学与责任边界

墨川 README 写明：**发不发布不是工具该替用户决定的事**——与东尼「平台收稿即记 published、但不代等审核」不同，与东尼「智能体可能点发布」的风险点也不同。大互动在「互动数据盘点」等场景采用 **只填框不发送**，与墨川草稿默认同族；但排班里的发帖、评论仍可能真发出，靠日上限与站长勾选货架约束。

对本站而言，**东尼分发承担「内容出厂」责任**，成稿链错报会直接影响站内品牌；墨川可作为站长个人写作台，默认可不碰「已发布」状态；大互动承担 **关系与频次** 责任，与文章真伪和跨站一致性分开。

### 3.3 与 2aran 的耦合

- **东尼分发**：深度耦合 `contentKey`、文章后台、`distribution-jobs`；是内容生产工作区的一部分。
- **大互动**：耦合 `community-actions`、`interaction/daily-top`、x 子域读本与日历；是内容运营工作区的一部分。
- **墨川**：零耦合；若站长使用，属于个人工具链，不写入 D1 除非人工导入。

掘金是**三线交汇点**：墨川可推长文/沸点草稿；东尼可走完整发布核对；大互动负责签到/沸点/低频文章维护（规范写明掘金默认自动排班强度低于 X）。对外话术应区分三条入口，避免用户以为「装一个扩展就够」。

## 四、外部研判

一种可能的产品解读是：墨川代表 **「本地 CMS + 确定性 RPA」** 的开源范式，适合不愿把稿子上云的作者；东尼分发代表 **「 редак部 + 外勤发行」** 的私有化 ERP；大互动代表 **「社媒运营驾驶舱 + 效果数据闭环」**。三者叠加覆盖「写 — 发 — 养号」，但重叠功能（如掘金沸点）应通过**默认强度与验收标准**分层，而不是功能删除。

对东尼分发 roadmap，墨川最值得抄的是 **可观测性**（每次推送列出点击的按钮、STATUS 页平台健康），而不是抄扩展架构。对大互动，墨川的 **标题超限预检与短标题建议** 可统一到发帖/发文 UI。对墨川自身（若跟踪上游），东尼的 **per-platform 正文变体** 深度可作为「开头结尾」之上的进阶需求。

合并单扩展或让大互动排班驱动东尼十站发布，会把 **风控模型、发版节奏、法律责任** 绑在一起，短期省界面、长期放大故障半径。保持三个产品边界，用文档和调研固定「选型口诀」，比代码合并更符合当前组织约束。

## 五、分场景选型与可借鉴清单

| 场景 | 建议优先 |
|---|---|
| 译稿/原创长文一发多站，要台账与 `articleUrl` | 东尼分发任务台 |
| X 多账号评论、点赞、互关、定时帖、社群转发 | 大互动智能体 |
| 从公众号/小红书采素材，本地写 Markdown，多站草稿 | 墨川 |
| 掘金签到 + 沸点 + 日更维护 | 大互动（已与 X 单包，见 v5.26.x 发版说明） |
| 访客用自己的平台账号发稿 | 东尼自备账号 Skill 或墨川类本机工具 |

**可迁移工程点（按优先级）：**

1. 东尼：回报 `notes` 增加「本步点击的按钮文案」字段；任务台链到「平台健康」页（playbook `verifiedAt` + 已知失效）。
2. 东尼：可选 **draft-only** harness 档位，与 `published` 并存，试运行平台用。
3. 东尼：从墨川测试用例摘录边界（沸点字数、发布成功提示误判、Reddit 草稿不存图等）写入对应 `verify`/`success`。
4. 大互动：标题超限与发帖前拦截 UX 对齐墨川 `title-limits` 思路。
5. 大互动 / 东尼：长时间 `claimed` 无回报可借鉴 community-actions 心跳告警模式（分发 Issue 池里已有相关增强方向）。

## 六、信息来源与持续验证

**主要来源（截至 2026-12-18）：**

- 墨川：[github.com/Quick-Z/inkstream](https://github.com/Quick-Z/inkstream)（README、STATUS.md、`shared/auto-publish.js`、`shared/msg-guard.js`）；本机 `npm test` 输出。
- 东尼分发：本仓 `lib/distribution/*`、`app/(admin)/admin/article-distribution/`、生成 Skill `HARNESS_VERSION` 1.21.0。
- 大互动：本仓 `tools/x-reply-clipboard-extension/manifest.json` 5.26.3、`docs/specs/big-interaction-multi-platform.md`、`lib/community/communityActions.js`。

**持续验证（会改变选型结论时更新）：**

- 墨川商店版与开发者版能力裁剪差异是否影响「只推草稿」对比口径。
- 大互动掘金 `article-post` 与东尼掘金手册在「成稿认定」上是否需在站内写死互斥说明。
- 墨川若增加分发类 MCP 工具，是否与本站 Skill 路径重叠——届时重审「访客发稿」章节。