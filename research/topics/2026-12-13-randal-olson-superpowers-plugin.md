---
title: Superpowers 插件很可能正在让你的 AI 编码智能体变差
category: topics
date: 2026-12-13
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Superpowers, 编码智能体, Codex, 插件, 技能, AGENTS.md, 基准测试, Randal Olson]
summary: Randal Olson 用 42 个真实编码问题，在 Codex 上对比了 Sol、Terra、Luna 三个模型装与不装 Superpowers 插件的表现。装上 Superpowers 后，Sol 和 Terra 解决的问题变少，Luna 解决的问题变多；三个模型的中位运行时间和中位 token 成本都上升，Sol 每个问题的中位估算成本从 0.75 美元涨到 2.19 美元。作者由此认为，模型变强后可能已经不需要别人教它怎么做，升级模型时应重新测试自己积累的指令和技能。
tldr: 测试覆盖 Longtail-SWE hard split 的 30 个问题和 SWE-bench-Live 的 12 个问题，每个补丁必须通过全部必需检查才算解决。合并解决率方面，Sol 从 65.5% 降到 54.8%，Terra 从 56.0% 降到 53.6%，Luna 从 27.4% 升到 34.5%。作者没有单独测试 Superpowers 的每个步骤，因此无法判断是哪些步骤造成了变慢和解决率下降；他推测插件规定了智能体「怎么做」，压缩了智能体寻找更好解法的空间。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

以前有人建议[每当新模型发布，就删掉你的智能体指令和技能](https://www.youtube.com/watch?v=qyPCVqFUyDo&t=412s)，我总会对此不以为然。`AGENTS.md` 和技能告诉 AI 智能体你喜欢它怎样工作。如果一个插件能让我的编码智能体先写计划、测试代码、审查补丁，然后再交还给我，我凭什么想要更少的这类东西？

[Superpowers](https://github.com/obra/superpowers) 是一个流行的插件，适用于 Codex 和 Claude Code 这类 AI 编码智能体。它给编码智能体提供一组技能，并要求它遵循特定的开发流程。比如，智能体在开始写代码之前，要先写一份说明要做什么的规格，以及一份说明怎么做的实施计划。

Superpowers 长期以来一直是我最喜欢的插件，我想看看这份额外的结构到底有没有帮助。于是我用 42 个真实的编码问题测试了它。

## 我是怎么测试 Superpowers 插件的

首先，我需要一些贴近真实的编码难题来测试 Codex。我从 [Longtail-SWE](https://github.com/SWE-rebench/LongTail-SWE) 的 hard split 里挑了 30 个问题，这个数据集覆盖的是编码基准中较少出现的编程语言。我想要的是强智能体有时能解决、有时会漏掉的问题，因为许多编码基准的[前沿分数已经接近 100%](https://arxiv.org/html/2610.24206#S4)。我又从 [SWE-bench-Live](https://github.com/microsoft/SWE-bench-Live) 加入了 12 个 Python、TypeScript 和 Go 的问题，看看这些工作流在更常见的语言上表现如何。我在 Codex 里用 Sol、Terra 和 Luna 跑了全部 42 个问题，每种都分别测试装与不装 Superpowers 的情况。每个补丁都必须通过全部必需检查，才算解决。

[基准仓库](https://github.com/rhiever/superpowers-benchmark)里有结果、方法和重新运行这次对比的说明。

## Superpowers 让 Codex 变慢，也降低了解决问题的可能性

跑完所有基准之后，结果让我相当意外。

![合并解决率：Sol 从 65.5% 降到 54.8%，Terra 从 56.0% 降到 53.6%，Luna 从 27.4% 升到 34.5%。](/research-media/2026-12-13-randal-olson-superpowers-plugin/superpowers-issues-solved.png)

装上 Superpowers 插件后，Sol 和 Terra 解决的问题都变少了，Luna 解决的问题则变多了。这指向一个结论：Superpowers 可能更适合较小、性能较弱的 AI 编码模型；如果你的预算允许用 Sol 级别或更强的模型来写代码，它最好先放在一边。

![每个问题合并运行时间（分钟）的箱线图：三个模型装上 Superpowers 后，中位运行时间都上升了。](/research-media/2026-12-13-randal-olson-superpowers-plugin/superpowers-runtime.png)

Superpowers 会拖慢 AI 编码智能体，这一点也许并不意外。Superpowers 强制执行严格的开发实践，会让编码智能体花大量时间写文档、做测试和做审查。

如果你不熟悉箱线图：中间那条线是中位数（典型运行时间），带底色的箱子表示每种模型组合运行时间的典型范围。

![以美元计的估算 token 成本（含子智能体）：三个模型装上 Superpowers 后，中位成本都上升了。](/research-media/2026-12-13-randal-olson-superpowers-plugin/superpowers-cost-usd.png)

对 Superpowers 插件来说，这也许是最麻烦的发现。使用 Sol 时，每个问题的中位估算 token 成本从 0.75 美元涨到了 2.19 美元。三个模型的中位估算 token 成本都上升了，统计范围包括主会话和子智能体。

这些发现和我一直以来对 Superpowers 插件的看法正好相反。我长期以来相信，严格的开发实践能让我的编码智能体构建出更好的软件，哪怕要多花时间和成本。对于前沿编码模型，情况似乎已经不同了。

## 新模型发布时，重新测试你的指令

我的最佳猜测是，Superpowers 工作流里有一部分在教更强的模型做一些它们本来就能自己决定的事。我没有单独测试其中的每一步，所以无法判断是哪些步骤造成了变慢，或者造成了 Sol 解决率的下降。

更关键的一点是，模型可能会「长大」、超出原有指令的适用范围，这个想法现在对我来说更说得通了。Anthropic [报告称，它为更新的模型删掉了 Claude Code 系统提示词的 80% 以上](https://claude.dev/blog/unhobbling-agent-harnesses/)，编码评测上没有出现可测量的损失。这让我想去测试自己在技能和 `AGENTS.md` 文件里积累下来的规则。

我还怀疑，Superpowers 插件之所以有这么明显的负面效果，是因为它告诉编码智能体*怎么做某件事*，却没有告诉它*需要做什么*。如果你的指令锁定了 AI 智能体解决问题的方式，就几乎没有给它留下空间，去寻找将来可能更好的解法。反过来，如果你的指令聚焦于需要完成什么、什么叫「好」，我猜想随着模型变强，这类指令会更经得起时间考验。

升级模型时，不要假定你一直依赖的指令和技能仍然有帮助。重新测试它们。

## 来源

- 来源：转译自 Dr. Randal S. Olson 的 [The Superpowers plugin is probably making your AI coding agent worse](https://www.randalolson.com/2026/12/12/superpowers-plugin-coding-agent/)，原页日期 2026-12-12，发表于 randalolson.com。非站内原创。
- 正文三张图表来自原文页面，已存于本站 `/research-media/2026-12-13-randal-olson-superpowers-plugin/`。插件名、模型名、命令、文件名与基准名保持原文；原页的标签、作者介绍和相关文章列表未译入。
- 资料截至 2026-12-13。英文正文、数字或基准结果若有更新，以原页与[基准仓库](https://github.com/rhiever/superpowers-benchmark)为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
