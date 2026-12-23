---
title: 为 AI 智能体带来实时安全监督
category: topics
date: 2026-12-23
time: 10:40
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Google DeepMind, AI 智能体, 安全, 提示注入, 安全监督智能体, Google Antigravity]
summary: Google DeepMind 介绍内置的安全监督智能体：它把 AI 推理、传统安全规则和 Google 安全生态工具结合起来，在自主智能体执行动作之前检查这些动作，防范提示注入攻击。文章给出线上部署、对抗测试和第三方评估的结果，说明它在纵深防御体系中的位置，并解释由确定性检查、大模型评审、附加检查和持续状态跟踪组成的混合评估流程。
tldr: 安全监督智能体在智能体行动之前审查其动作，日常操作静默放行，检测到的威胁会被自动拦截，高风险操作会暂停等待批准或直接阻止。它已经保护 Google 内部数千万次开发者操作，并开始面向 Google Antigravity Auto 模式的个人用户以及 Gemini 应用中的代码执行初步推出。对抗测试中，攻击成功次数比纯 AI 监控少 4 倍；第三方评估中，提示注入攻击成功次数减少近 3 倍；Google 内部线上工作流中近 99% 的动作无需打断即可通过。
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

把 AI 推理、传统安全规则和 Google 安全生态工具结合起来，保护智能体的动作

和传统聊天机器人不同，自主 AI 智能体会采取真实的动作：运行命令、读取外部内容，并在多步骤的工作流中访问文件。这就带来了一个新的攻击面。攻击者可以把恶意指令藏在智能体接触到的普通内容里，比如一个网页、一份文档或一个代码仓库，诱使它滥用自己的权限，把数据偷出去，或者运行未经授权的代码。

固定的安全规则很难应付开放式的任务，单独使用的 AI 监控器本身也可能被骗过。所以，要保护智能体，就需要一种混合方案：把基于规则的代码和安全工具，与有选择地使用的 AI 推理搭配起来。

因此，今天我们分享对 Google DeepMind 内置安全监督智能体的早期评估，同时发布一份技术白皮书，说明它如何防御提示注入攻击（把恶意指令藏进智能体读取的内容里，让它偏离原本的任务）。

安全监督智能体与 Google DeepMind 现有的模型层和系统层防护措施协同工作。它是一种主动防御，在自主智能体行动之前就管控它要做什么：检查多步骤工作流中的真实动作，而不只是检查提示词和输出。

日常操作会静默通过；检测到的威胁按设计会被自动拦截；高风险的动作，比如把数据发送到陌生网站，或删除未保存的工作，按设计会暂停下来等待批准，或者直接停止。

它已经在保护 Google 内部数千万次真实的开发者操作。我们也开始面向 Google Antigravity [Auto 模式](https://antigravity.google/docs/cli/modes/#automatically-evaluate-commands-with-auto-mode)的个人用户初步推出，先覆盖运行命令、访问网页链接等关键动作；Gemini 应用中的代码执行也在初步推出范围内。

## 主要结果

在线上部署、对抗测试和第三方评估中，安全监督智能体减少了攻击成功的次数，同时让工作流继续运转：

- **攻击次数比纯 AI 监控少 4 倍：** 当一个对抗性智能体借助外部开源攻击框架直接攻击该系统时，攻击成功的频率比使用纯 AI 监控时低 4 倍。
- **第三方测试中攻击次数减少近 3 倍：** 在针对使用 Gemini 3.8 Flash 的智能体进行的 [Gray Swan AI 评估](https://grayswan.ai/hazards/arena/ipi-black-2026)中，把它与现有防护措施搭配使用，提示注入攻击成功的次数比只使用这些防护措施时减少了近 3 倍。
- **对自动化红队攻击的抵御能力增强：** 在基于[我们近期红队研究](https://arxiv.org/abs/2611.11861)的测试中，多组 AI 智能体协同配合，构造间接提示注入攻击。加入安全监督智能体后，针对某个智能体的攻击成功次数减半。
- **线上工作流中打断很少：** 在帮助发现攻击的同时，该系统让 Google 内部线上工作流中近 99% 的动作无需打断即可通过。

## 推进纵深防御体系中的一个关键组成部分

早在引入这个安全监督智能体之前，Google 就已经在 AI Control Roadmap 的指引下，为 AI 智能体构建了一系列纵深防御保护措施。在我们的各类智能体系统中，这些防御层包括模型层防护、跨多个层级的 AI 监控、隔离与沙箱、数据丢失防护策略，以及身份与访问控制，并针对每个产品的架构做了调整。

这项工作推进的是这套体系中的一个特定层级。如上面的结果所示，它增强了我们发现并拦截高风险智能体动作的能力，同时减少了不必要的打断，让我们更接近这样一个目标：人们可以安全地信赖自主智能体，同时让人类保持掌控。

![面向 AI 智能体的多层防御示意图：四层依次为账号安全、威胁情报与安全运营，智能体层防护（包含行为监控和安全监督智能体两个标签），模型对齐与防护，以及基础设施安全](/research-media/2026-12-23-deepmind-real-time-security-oversight/01-multi-layered-defense.png)

## 工作原理：一种混合的、在执行时生效的防御

固定的安全规则能清楚地处理定义明确的风险，却难以应对开放式的动作；单独使用的 AI 监控器推理起来更灵活，但仍然可能出错，在长任务中丢失上下文，或者被隐藏的指令误导。

安全监督智能体背后的关键进展，是有选择地调用 AI。它没有把端到端的安全决策交给一个单一的、大一统的 AI 监控器，只在需要时调用 AI 处理特定任务，大部分决策则由代码做出，这样决策更可靠，也更难被绕过。

在需要时，安全监督智能体还会调用持续更新的 Google 工具，比如 [Open Source Insights](https://deps.dev/)，帮助在已知的恶意代码运行之前将其拦截。它还能在一次会话中追踪文件和数据的来源，帮助发现多步骤攻击；也能防范日常失误，比如误删项目文件，或运行难以撤销的命令。

这些检查合在一起，构成了更广义的安全监督智能体。它在我们的测试中接受了端到端评估，目前正在部分内部和外部产品中逐步推出。

![安全监督智能体的混合评估流程图：提议的动作依次经过确定性检查、大模型评审和附加检查，持续状态跟踪为各环节提供输入，最终得出允许、询问或拒绝的结论](/research-media/2026-12-23-deepmind-real-time-security-oversight/02-hybrid-evaluation-flowchart.png)

## 下一步

没有任何单一防护措施能阻止所有攻击，加强这些防御仍然是一个活跃的研究领域。我们将继续在 Google Antigravity 和 Gemini 应用中逐步扩展安全监督，敬请关注后续进展。完整的架构、基准测试结果和开放的研究问题，可以在我们的[白皮书](https://deepmind.google/documents/63/SecurityOversightAgent.pdf)中阅读。

## 致谢

这项工作由 Laurent Simon、Krishnamurthy (Dj) Dvijotham 和 Kamalika Chaudhuri 共同牵头。感谢安全监督智能体核心团队成员 Niklas Lauffer、Shuo Li、Julien Piet、Mayank Rathee、Francesco Pinto、Pramod Kaushik Mudrakarta 和 Ruben Brunk，并感谢 Jen Ozmen、Lesly Miculicich、Long T Le 和 Patrick Kon 做出的重要贡献。我们也感谢产品与工程合作伙伴 Michael Li、Rahul Sridhar、Nihal Balani 和 Youssef Khalil 的协作。本项目由 Pushmeet Kohli、Raluca Ada Popa 和 Four Flynn 提供支持和指导。

## 来源

- 来源：转译自 Google DeepMind 博客 [Bringing real-time security oversight to AI agents](https://deepmind.google/blog/bringing-real-time-security-oversight-to-ai-agents/)，作者 Pushmeet Kohli 和 Raluca Ada Popa，2026-12-21 发表，栏目为 Responsibility & Safety。导语为 “Securing agent actions by combining AI reasoning, classic security rules, and Google security ecosystem tools”。技术白皮书：[SecurityOversightAgent.pdf](https://deepmind.google/documents/63/SecurityOversightAgent.pdf)。非站内原创。
- 原文正文有 2 张图：“Multi-layered defense for AI agents” 多层防御图，以及展示混合评估流程、结论为 Allow / Ask / Deny 的流程图。本站收录这 2 张图的浅色版本（原为 JPEG，转为 PNG），图中文字保留英文，分别放在“推进纵深防御体系中的一个关键组成部分”一节之后和“工作原理”一节之后，与原页位置一致。两张图各有一个深色模式版本，内容相同，未单独收录。页头装饰图（alt 为 header_blog_Security Oversight）是抽象玻璃方块图案，不属于正文内容，未收录。正文没有视频。文末相关文章、订阅框和页脚未译入。链接保持原文。媒体文件存于本站 /research-media/2026-12-23-deepmind-real-time-security-oversight/。
- 资料截至 2026-12-23。英文正文、图表或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
