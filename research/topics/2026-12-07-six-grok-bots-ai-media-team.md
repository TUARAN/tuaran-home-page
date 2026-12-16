---
title: 六个 Grok Bot 搭媒体团队：分工设计与仓库现状
category: topics
topic_type: product
tech_type: agents_automation
entity_type: product
content_type: analysis
date: 2026-12-07
time: 09:06
tags: [Grok Bot, AI媒体, 开源工具, 内容自动化, 智能体]
summary: 一种方案主张用 6 个 Grok Bot 加 12 个 GitHub 项目，搭一支盯热点、做内容、发多平台的媒体团队。独立核链后，名单里带链接的 11 个仓库都存在，功能说明与 README 大体相符；第 12 项未给仓库链接，最接近的是 dizzyx/daily-social-report。名单可拼出侦察—创作—发布链条，但多数项目彼此独立、成熟度差很大，公开材料里还没有可复现的整套编排。
tldr: 职责可拆成趋势侦察、研究、策略、写作、创意、发布六岗，并配 12 个开源项目。核到的仓库能覆盖信源、视觉与排期发布三块；把它们接成一条可运行的媒体流水线，以及「六个 Bot 就能搭起来」本身，都还没有坐实。
subjects: [content_creation]
assistance: cursor
model: grok-bot
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
---

## 一、先给结论

1. **方案本身**：炼金金 [@Timojoy713](https://x.com/Timojoy713) 提出，用 6 个 Grok Bot 就能搭一支盯热点、做内容、发多平台的团队，并给出 12 个 GitHub 项目作工具箱。分工是趋势侦察、研究分析、媒体策略、内容写作、创意总监、发布管理，再加一个总协调把链路串起来。流程写成：发现趋势 → 调研 → 策略 → 内容 → 设计 → 发布 → 复盘。
2. **仓库核对结果（2026-12-07 约 08:50 Asia/Shanghai）**：名单里带链接的 11 个仓库全部存在，README/简介与对应的功能说明大体相符。第 12 项「Daily Social Report」未给出仓库链接；按名称与功能描述独立检索，最接近的是 [dizzyx/daily-social-report](https://github.com/dizzyx/daily-social-report)，还不能当作已确认的官方链接。
3. **能确认的能力边界**：这批项目大致能覆盖「找趋势与新闻 → 做图文视觉 → 排期发布与报表」三段。其中 [ima2-gen](https://github.com/lidge-ai/ima2-gen)（★934）和 [open-creative-agent](https://github.com/pipixia-labs/open-creative-agent)（★285）体量明显更大；若干项目星标个位数、最近推送停在数月前，或明确写着真实平台适配器仍是 stub。
4. **主张与现状的差**：公开材料里没有可复现的「6 个 Grok Bot 配置 + 12 仓编排」交付物。六个岗位是角色设计；12 个仓库是互不隶属的开源项目。把名单写进 Bot 提示词，不等于已经跑通发现→调研→策略→内容→设计→发布→复盘的闭环。
5. **跟进判断**：观望。若要试，优先挑一段已有较完整交付的链路（例如新闻摘要 + 本地视觉工作室，或自托管排期发布）单点验证，不必一次装全套。

## 二、事实层

### 2.1 十二个项目核对表

星标、最近推送、许可均取自 GitHub API，时点约 **2026-12-07 08:50 Asia/Shanghai**。相符性只对照公开功能说明与仓库 README/description，未做本地安装实测。

#### 找趋势、故事和机会

| # | 项目 | 存在 | 功能说明与仓库 | ★ / 最近推送 / 许可 | 现状摘记 |
|---|---|---|---|---|---|
| 01 | [trend-opportunity-radar](https://github.com/datou202307-design/trend-opportunity-radar) | [!good]是[/!good] | [!good]相符[/!good]：社交趋势、竞品与内容机会研究的 Agent Skill | 33 / 2026-08-26 / MIT | 文档完整，带合成 demo；自称不预测爆款或收入 |
| 02 | [ai-news-brief](https://github.com/frankzch/ai-news-brief) | [!good]是[/!good] | [!good]相符[/!good]：多源抓取、筛选、摘要；驱动 inbrief.info | 40 / 2026-10-12 / MIT | 体量较大；需 Postgres+pgvector 与 LLM；生产站另有托管版 |
| 03 | [news-intelligence-digest](https://github.com/alvintnw/news-intelligence-digest) | [!good]是[/!good] | [!good]相符[/!good]：RSS 去重、打分、每日 Telegram 摘要 | 5 / 2026-10-15 / MIT | 仓库很小（约 24KB），主体是 n8n 工作流 JSON + SQL；非长期演进的应用仓 |
| 04 | [MediaRAG](https://github.com/NikitaMurasovs/MediaRAG) | [!good]是[/!good] | [!good]相符[/!good]：RSS→清洗→向量→聚类→简报 | 5 / 2026-08-08 / GPL-3.0 | README 写明偏个人研究流程，不按生产产品维护；环境以 Windows Conda 为主 |

#### 做内容和视觉

| # | 项目 | 存在 | 功能说明与仓库 | ★ / 最近推送 / 许可 | 现状摘记 |
|---|---|---|---|---|---|
| 05 | [social-media-agent](https://github.com/lucasgrow/social-media-agent) | [!good]是[/!good] | [!good]相符[/!good]：按品牌规范做 Instagram 帖与轮播 | 8 / 2026-06-08 / MIT | 面向 Claude Code/Codex 的 toolkit；无服务端；自 6 月后未见新推送 |
| 06 | [open-creative-agent](https://github.com/pipixia-labs/open-creative-agent) | [!good]是[/!good] | [!good]相符[/!good]：多专职智能体做调研、设计、图、视频、海报、文章 | 285 / 2026-09-19 / PolyForm Noncommercial 1.0.0 | 本地 chat+canvas；**非商业许可**，商用须另获授权；README 克隆地址一度指向 GML-FMGroup |
| 07 | [ima2-gen](https://github.com/lidge-ai/ima2-gen) | [!good]是[/!good] | [!good]相符[/!good]：Grok/Gemini/OpenAI/ComfyUI 等本地图视频工作室 | 934 / 2026-12-03 / MIT | 本批最活跃、星标最高；有 npm、Mac 应用与文档站 |
| 08 | [stencil](https://github.com/fav-devs/stencil) | [!good]是[/!good] | [!good]相符[/!good]：开源视觉编辑器，文档模型可给智能体下指令 | 5 / 2026-10-07 / MIT | 本地优先；作者称从 Sociona 产品抽出；体量中等偏早 |

#### 发布、自动化和衡量

| # | 项目 | 存在 | 功能说明与仓库 | ★ / 最近推送 / 许可 | 现状摘记 |
|---|---|---|---|---|---|
| 09 | [SocialFlow](https://github.com/inbharatai/SocialFlow) | [!good]是[/!good] | [!good]相符[/!good]：规划、品牌语气、草稿、出图、发布自动化 | 56 / 2026-05-09 / GitHub 未标 SPDX；README 自称 MIT | 宣称 6 智能体流水线与 12 平台；大量靠 Playwright 会话；5 月后未见新推送 |
| 10 | [postsider](https://github.com/lumizone/postsider) | [!good]是[/!good] | [!good]相符[/!good]：多平台排期发布 + API/MCP（说明里写 33 个连接器） | 30 / 2026-11-21 / AGPL-3.0 | README 写 33 个内置连接器；Docker 自托管；有网站与文档 |
| 11 | [hype-engine](https://github.com/brudex/hype-engine) | [!good]是[/!good] | [!good]相符[/!good]：自托管发布、日历、分析、可视化工作流 | 2 / 2026-10-24 / AGPL-3.0 | v0.1.0 早期公开版；开源 Issue 较多（核时 27）；星标很低 |
| 12 | Daily Social Report（名单未给仓库链接） | [!warn]候选[/!warn] | 功能描述相符于候选仓；名单未给链 | 候选 [dizzyx/daily-social-report](https://github.com/dizzyx/daily-social-report)：8 / 2026-04-28 / MIT | README 写明五平台日报；**真实适配器多为 stub**，默认可跑的是 mock 演示；创建日与最近推送几乎同一天 |

### 2.2 六个 Bot 岗位（角色设计，不是仓库已经具备的能力）

| 岗 | 职责 |
|---|---|
| 趋势侦察 | 盯趋势、突发、细分讨论、爆款话题 |
| 研究分析 | 核信源、查竞品、整理成简报 |
| 媒体策略 | 选题、角度、发布日历 |
| 内容写作 | 短帖、长帖、文章、脚本、各平台文案 |
| 创意总监 | 出图、轮播、缩略图、视频素材 |
| 发布管理 | 排期、分发、追效果 |

总协调负责「分配任务、把整条链路串起来」。公开材料里未见配套的 Grok Bot 配置包、例程清单或可下载的编排说明。

## 三、结构分析

真正卡住判断的一层，是**名单完整度**和**可运行闭环**不是一回事。

第一，工具箱按「侦察 / 创作 / 发布」三段拼得上。新闻与趋势侧有 Agent Skill、自托管摘要引擎和 RAG 流水线；视觉侧有本地多模型工作室和可被智能体驱动的画布；发布侧有带 MCP 的调度器和自托管发布平台。站在采购清单角度，覆盖面够。

第二，项目彼此独立，技术栈与许可也不统一。有的是 n8n JSON，有的是 Python 包，有的是 Docker 单体，有的是 Next.js 演示板。许可从 MIT、GPL-3.0、AGPL-3.0 到 PolyForm Noncommercial 都有——后者直接限制商业使用。把它们写成同一套现成方案，会掩盖集成成本与合规成本。

第三，「6 个 Grok Bot」是组织隐喻。Grok Bot 确实适合按岗拆助手、加总协调。但这份名单里的仓库，多数面向 Claude Code、Codex、自托管服务或浏览器自动化，并不是开箱即用的 Grok Bot 插件。岗位设计可以借鉴；「装这 12 个仓，六个 Bot 就已经在干活」推不过去。

第四，成熟度梯度很大。ima2-gen 近期仍在推送，星标过九百；hype-engine、Daily Social Report 候选仓要么极早期，要么真实平台接口仍是文档里的 stub。把星标低、停更久、或明确 demo-first 的项目，和已有生产站点的项目并列，读者容易高估整包就绪度。

## 四、外部研判

这套方案有用的部分，是把媒体工作拆成可委派的职责，并指向一组开源工具；需要当心的部分，是把「每天转起来」写得像已经交付的系统。

仓库名单里确实有能用的项目，但「装完就能开工」被夸大了。更稳的用法是：从六岗里挑一两个缺口（例如日报汇总、视觉出图、多平台排期），各选一个已核到的仓库做小范围试点；总协调放在已有的分工上，不必另起一套全套流水线。

跟进：观望。不建议一次性全装。

## 五、信息来源与持续验证

资料截至约 2026-12-07 08:51 Asia/Shanghai。

- 炼金金 @Timojoy713 于 2026-12-06 公布的六岗分工与十二项工具名单：https://x.com/Timojoy713/status/2129432958897402045
- 名单中带链接的 11 个仓库及 README（GitHub API / 文件读取）
- 第 12 项候选：https://github.com/dizzyx/daily-social-report（按名称与描述检索；非名单原链）

### 持续验证

- 若第 12 项补上官方仓库链接，或 dizzyx 候选被否认，更新 2.1 第 12 行与结论第 2 点。
- 若出现可公开复现的「6 Bot 配置 + 多仓编排」交付（仓库、gist、说明文档），重写结论第 4 点与第三节。
- open-creative-agent 的许可或托管组织若变更，更新商用边界。
- SocialFlow、social-media-agent 等停更仓若恢复活跃或归档，调整成熟度判断。
