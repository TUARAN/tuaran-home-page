---
title: Copilot Fusion：编码智能体第一，成本约三分之一
category: topics
date: 2026-12-08
time: 10:20
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [GitHub Copilot, Copilot Fusion, Project HydraFusion, 编码智能体, Artificial Analysis, Terminal-Bench, 多模型编排, 提示缓存]
summary: GitHub Copilot Fusion 在智能体编码任务的每一轮自动选择工作流、模型与推理力度；在 Artificial Analysis Coding Agent Index 上排名第一，单任务成本约为 Claude Code 配 Claude Opus 5.5（max）的三分之一。
tldr: Copilot Fusion 为每轮智能体编码任务选定一套方案：工作流模式，以及其中每个角色使用的模型与推理力度。Single 由单一模型处理；Cascade 先用高效模型尝试，只读评判模型按 1 到 5 分打分，3 分及以上采纳草稿，否则交给更强模型修复；Critique 由一模型起草、至多三个来自不同模型族的批评者审阅、原模型修订。Fusion Standard / High / Max 分别约束可用方案空间；在 Artificial Analysis Coding Agent Index v2.1 上，Copilot Fusion Max 以 60 分居 17 个智能体之首，单任务成本 4.13 美元，为前五最低；相较 Claude Code 配 Claude Opus 5.5（max）单任务成本低约 67%。设计强调单一根模型持有会话以稳定提示缓存；在指数评测中 Fusion Max 缓存命中率 95%。Terminal-Bench 4.1 官方榜 71.2% 决议率领先 5.4 个百分点。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

![Copilot CLI 的模型选择器里出现 Copilot Fusion 及其三档推理力度。](https://blog.github.com/media/blog/copilot-fusion-1-among-coding-agents-at-one-third-the-cost/header.png)

一小时长的编码任务可能触发数百次模型调用。其中大多数是例行操作：读文件、跑测试、改 import。少数几次决定任务能否成功。每一轮都交给最强模型，例行调用会花冤枉钱；每一轮都只交给高效模型，难的那几步可能失败。工程上的难题，是在每一轮把两者区分开，且别让「做选择」本身比省下的钱还贵。

GitHub Copilot Fusion 就是为解决这个问题而建的。在独立的 Artificial Analysis Coding Agent Index 上，Copilot Fusion Max 排名第一，单任务成本约为 Claude Code 配 Claude Opus 5.5（max）的三分之一。在 Terminal-Bench 4.1 上，Copilot Fusion Max 决议率 71.2%，领先前沿模型 Opus 5.5 与 Fable 5.2 共 5.4 个百分点，成本则比 Fable 5.2 低 88%，比 Opus 5.5 低 57%。

Copilot Fusion 源自研究预览 Project HydraFusion，现已向全部 Copilot 方案正式发布。你选择力度档位（Standard、High 或 Max）。每一轮，Copilot Fusion 决定用哪些模型、它们如何协作、以及各自要「想」多深。

该选哪一档？日常小改、提问和快修用 Fusion Standard；多数功能开发与调试用 Fusion High。Fusion Max 留给长而多步的工作，例如大规模重构、迁移或棘手的终端任务，此时做对比省钱更重要。无论选哪一档，Copilot Fusion 仍会按轮适配，简单步骤保持低价。

## 每一轮一套工作流

智能体编码里，某个问题的最佳答案可能不止一个模型。Copilot Fusion 不会为每条提示只挑一个模型，而是挑一套方案：一种工作流模式，以及模式中每个角色对应的模型与推理力度。

- Single：单一模型处理这一轮。大多数轮次落在这里。
- Cascade：高效模型先尝试，再由只读评判模型给结果打 1 到 5 分。3 分及以上采纳草稿；更低则把工作交给更强模型修复。
- Critique：一模型起草，至多三个来自不同模型族的批评者审阅草稿，原模型据此修订。

按角色计模型与推理力度，可能的方案数以万计。力度档位让这个空间可控。每一档是一套成本权重加一组允许的方案：Fusion Standard 只允许少数高效方案，Fusion High 取中间，Fusion Max 开放 150 套以上，包括最强模型在最高推理力度下的组合。在同一档内，Copilot Fusion 根据本轮需求打分，再按有序决策表选出方案。

![图 1. Copilot Fusion 的工作方式：路由为本轮需求打分，力度档位的决策表选定工作流、模型与各角色推理力度。](https://blog.github.com/media/blog/copilot-fusion-1-among-coding-agents-at-one-third-the-cost/diagram.png)

图 1. Copilot Fusion 的工作方式：路由为本轮需求打分，力度档位的决策表选定工作流、模型与各角色推理力度。

## 换模型有代价

提供商会对每个模型已处理的对话做缓存，缓存读取计费约为全新输入的十分之一。把长会话换到另一个模型，会按该模型的费率对整个历史重新计费。

多模型系统里，隐性成本在提示缓存。早期遥测显示，对某一模型族而言，大约只有十分之一的同族轮次以完整缓存命中起步；该模型单独跑时，这一比例接近十分之九。原因是工作在角色之间移动时，对话前缀会变化。于是缓存稳定性成为设计约束：

- 单一根模型持有会话。评判者与批评者读取工作并返回反馈，不会接管主上下文。
- 默认保持。后续轮次优先选能保留当前根模型与工作流形态的最接近方案。在线实验中，默认保持根模型把根模型切换比例从 52% 降到 37%。
- 只在划算时切换。切换成本随历史长度和当前模型缓存热度上升。任务确实变了（例如从快修变成跨模块重构）时才重新路由，否则维持原方案。

依据整段会话而不只是最后一条消息做路由，效果不同。在 Copilot CLI 的在线路由实验中，结合用户近期消息在会话中重新评估任务，相较每个会话只路由一次，用户流失低 10.5%，成本高约 7%。

Copilot Fusion Max 在 Artificial Analysis 指数上 95% 的缓存命中率，与前五智能体中的最佳持平，尽管它会在模型之间分配工作。

## 为生产环境打造

路由策略必须在真实、大规模工作负载上站得住。几项选择让 Copilot Fusion 可依赖：

- 策略即数据。每个力度档位的决策表是版本化文件，启动时对照已知能力维度、阈值、模式与模型校验。可无代码变更发布或回滚策略变更；每次路由决策都有标签，便于看清触发了哪条规则。
- 健康感知的方案。方案下发前，检查其中每个模型是否满足用户访问权、端点可用性，以及错误率、容量等实时健康信号。Cascade 或 Critique 中某模型不健康时，请求会回退到由精调排序器选出的单一健康模型，按任务需求与各模型强项、成本权衡，而不是直接失败。
- 管理员控制。管理员决定 Copilot Fusion 可用哪些模型，每个方案都遵守该列表。
- 可观察的回退。每次跳过的模型与每次回退都会记录并计数，降级对我们可见，即使用户无感。

## 构建 Copilot Fusion 的经验

每个设计决策都建立在测量之上：在编码任务上、在不同方案下采集数万次智能体运行，记录任务是否解决及花费；也用真实 Copilot 流量的回放理解规模化成本。每个力度档位都必须在质量与成本上优于上一版策略。三点体会最突出：

- 工作流在长且可验证的任务上胜出。在长、多步的终端任务上，我们测到的每一个成本—质量最优配置都是多模型工作流。在多轮对话任务上，没有工作流能打败最好的单模型。因此 Copilot Fusion 大多数轮次走 Single，把 Cascade 与 Critique 留给「有一次检查就能改变结果」的工作。
- 学习在规则供给不足时收益最大。学习型规划器主要在规则把任务交给过弱模型的场景里击败手写规则。这既指明了该改哪些规则，也标出了下一步学习最值得投入的地方。
- 优化用户实际体验。某个离线表现很强的学习型路由器，上线后参与度下降，因为其奖励忽略了配额效应。如今每个候选策略都必须在真实流量上扛住。

## 独立测评数字

Artificial Analysis 在其自有基础设施上，用各智能体公开客户端，评测完整的编码智能体（模型加固件）。Coding Agent Index v2.1 对 Terminal-Bench 4.1、FrontierCode-AA 2.0、SWE-Atlas-QnA-AA 等权，并在分数旁报告单任务成本（按标价 API 价，含缓存）、token 与耗时。对编排器很重要：一个调用多个模型的系统很容易用额外花费买质量。

Copilot Fusion Max 在 17 个智能体中排名第一，指数 60，单任务成本为前五最低。

| Agent | Index | Cost per task | Tokens per task | Time per task |
| --- | --- | --- | --- | --- |
| GitHub Copilot Fusion Max | 60 | $4.13 | 7.7M | 30 min |
| Antigravity CLI, Gemini 4 Neon (xhigh) | 59 | $6.86 | 13.8M | 31 min |
| Claude Code, Claude Fable 5.2 (xhigh) | 58 | $15.47 | 9.8M | 53 min |
| Devin Fusion, Claude Opus 5.5 (max) + GPT-6 Luna (high) | 58 | $8.75 | 12.4M | 55 min |
| Claude Code, Claude Opus 5.5 (max) | 58 | $12.61 | 15.9M | 66 min |

表 1. Artificial Analysis Coding Agent Index v2.1 前五名。来源：Artificial Analysis，2026-12-04。

![图 2. Coding Agent Index 对单任务成本。Copilot Fusion Max 得分最高且位于帕累托前沿。来源：Artificial Analysis，2026-12-04。](https://blog.github.com/media/blog/copilot-fusion-1-among-coding-agents-at-one-third-the-cost/AA.png)

图 2. Coding Agent Index 对单任务成本。Copilot Fusion Max 得分最高且位于帕累托前沿。来源：Artificial Analysis，2026-12-04。

相较 Claude Code 配 Claude Opus 5.5（max），Copilot Fusion Max 单任务成本低 67%，token 约减半，耗时不到一半。优势主要来自终端类工作——长、多步、可验证，正是设计瞄准的任务类型。

在 Terminal-Bench 4.1 官方榜上，它以 71.2% 居首，领先 Claude Code 配 Claude Opus 5.5（max）或 Claude Fable 5.2（max）5.4 个百分点；总评测成本 2.0k 美元，对照 4.7k 与 16.5k。

![Terminal-Bench 4.1 官方榜前十，按决议率排列，并给出总 token 与评测成本。来源 tbench.ai，2026-12-04。](https://blog.github.com/media/blog/copilot-fusion-1-among-coding-agents-at-one-third-the-cost/TerminalBench.png)

效率也延续到生产环境：

> "GitHub Copilot Fusion Standard 在 AT&T 全线提升了 token 效率：自动为任务选对模型，减少不必要支出，把容量留给更高价值的工作。"
>
> – Hari Pokhrel，Principal Software Engineer，AT&T

## 试用 Copilot Fusion

Copilot Fusion 向全部 Copilot 方案开放。更新 Copilot 客户端，在模型选择器里选 Copilot Fusion，并选力度档位。最难的任务可试 Fusion Max。

计费按 Copilot Fusion 实际调用的每个模型、各模型标准费率计。截至 2026-12-31，付费 Copilot 方案享受这些模型费用 30% 折扣。

管理员可控制 Copilot Fusion 可用模型，并设为默认。细节见 Copilot Fusion 文档。

欢迎在 GitHub Community 讨论中分享 Copilot Fusion 使用体验。

Artificial Analysis 结果反映截至 2026-12-04 的 Coding Agent Index v2.1，在 GitHub Copilot CLI 的 Copilot Fusion Max 上评测。Terminal-Bench 4.1 结果反映截至 2026-12-04 的 tbench.ai 榜单。成本按标价 API 计价，不含促销折扣与订阅方案。在线实验结果来自 GitHub Copilot 上的对照实验。随 Copilot Fusion 持续改进，结果、模型与产品行为可能变化。

## 致谢

感谢 Artificial Analysis 的独立评测，感谢 Terminal-Bench 团队维护开放榜单，以及 GitHub 与 Microsoft 中把 Copilot Fusion 从研究预览推进到正式发布的研究、工程、产品与设计同事。

## 团队

Aashna Garg，Principal Applied Scientist，Code AI

Shengyu Fu，Partner Applied Science Manager，Code AI

Carlos Castro，Partner Architect，GitHub Copilot

Siddharth Singha Roy，Research Scientist II，Code AI

Andy Salerno，Principal Software Engineer，GitHub Copilot

## 来源

- 来源：转译自 GitHub 的 [Copilot Fusion: #1 among coding agents, at one-third the cost](https://blog.github.com/ai-and-ml/copilot-fusion-1-among-coding-agents-at-one-third-the-cost/)，2026-12-07。非站内原创。
- 文中 Agent 名、基准名、表格数字与产品档位名保持原文。文首预览图见 [Copilot Fusion header](https://blog.github.com/media/blog/copilot-fusion-1-among-coding-agents-at-one-third-the-cost/header.png)。
- 资料截至 2026-12-08。英文正文、指数、榜单或定价若有更新，以原页与 Artificial Analysis、Terminal-Bench 官方数据为准。
- 版权归 GitHub 所有。中文稿供阅读与讨论，不替代原文授权。