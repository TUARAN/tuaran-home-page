---
title: 如何评估新模型：六家团队的四条最佳实践
category: topics
date: 2026-12-18
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Claude, Anthropic, 模型评测, evals, effort 设置, Optiver, Rogo, Deloitte, Walleye Capital, Factory, Box]
summary: Anthropic 汇总 Optiver、Rogo、Deloitte、Walleye Capital、Factory、Box 六家团队评测新模型的做法：用真实工作构造评测并按自家标准打分，新模型上线时重测每一档 effort 设置，在通过率之外同时统计速度、成本与一致性，并持续检查评测本身是否还能区分模型，附一份下次做模型评测的清单。
tldr: 公开基准仍有参考价值，但先进模型已开始让许多基准饱和，分数差距有时来自基础设施噪声。六家团队的共同做法是四条：从真实任务和自家标准出发构造评测；新模型到来时扫一遍所有 effort 档位，常能发现更低档位就能追平旧模型的高档位；把耗时、成本、多次运行的方差与漏报、误报一起计入评分；评测接近饱和时淘汰人人都能通过的任务、补上更难的任务。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

公开基准是了解模型能力的有用起点。但正如我们在介绍 [Claude Opus 5.5](https://www.anthropic.com/claude-opus-5-5) 时所说，以今天的能力水平，单看基准上的分差已经讲不全整个故事。先进模型开始让许多基准饱和。例如在 SWE-bench Pro 的一个子集上，[Claude Opus 5.5 解出了 89.9% 的任务，Claude Fable 5.2 解出了 93%](https://assets.claude.com/27d60918d218125e7504bc7354c4b4626ec56b11.pdf)。而且有时这种小差距来自[基础设施噪声](https://www.anthropic.com/engineering/infrastructure-noise)，与性能无关。

我们的[AI 智能体评测指南](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)讲了评分器、试验和通过率这些机制。不过，要了解评测在实践中是什么样，我们去看了六家团队（一家交易公司、一家对冲基金、一家咨询公司，以及三家软件公司）如何拿自己实际做的工作来测试新模型。

这些团队用真实工作构造评测，跑遍每一档 effort 设置，在准确率之外同时给速度、成本和一致性打分，并持续检查评测本身。他们具体怎么做，又有哪些经验可以借鉴。

## 1. 用真实工作构造评测

要了解模型在你的工作上会表现如何，就用真实任务来构造评测，并按你自己的人被要求达到的标准来打分。Rogo 和 Walleye Capital 就是这样设计评测的：由真正做这些工作的领域专家来编写任务、参考答案和评分细则。

### Rogo：用分析师的同一标准要求模型

Rogo 为投资银行、私募股权公司和其他金融机构运营一个 AI 平台。

公开的金融基准通常只测某一项子技能，或者在把原文交给模型的情况下测一个最终数字。“金融业对自己人的要求更高，”Rogo 的 Applied AI 成员 Alex Wang 说。“金融判断在核心分析开始之前就已经在发挥作用：从确定合适的来源（申报文件、电话会议记录还是市场数据），到厘清每家公司或每笔交易特有的细微差别。”

为了复现金融工作，Rogo 构建了 BigFinance Bench，其中有 928 个由金融专业人士编写的开放式研究任务。任务涵盖估值、可比公司、并购、盈利质量和筛选。在 Rogo 的评测里，模型可以查阅资料、使用工具，和金融从业者的工作方式一样。

围绕这套基准，Rogo 制定了 15,656 条单独的评分标准，由 52 位金融专业人士编写，并经 12 位资深评审独立审核。每个任务平均有 17 条带权重的标准，评估的是底层研究的质量、金融概念的运用和分析的严谨程度，而不只是最终答案对不对。通过对每一步打分，Rogo 能更清楚地看到模型的真实表现。

“答案错了但推导干净，一分钟就能修好；答案对了却没有推导，就无法信任，也就无法使用，”Wang 说。

### Walleye Capital：在工作实际发生的地方测试

对冲基金 Walleye Capital 的评测基于研究员日常处理的同类任务，并在他们使用的同一环境里运行。“公开基准在这里帮不上多少忙，因为它们不会跑在我们的数据、我们的代码或我们的惯例上，”Walleye Capital 中央股票量化研究工程负责人 Frank Corrao 说。

任务从日常数据分析，到 alpha 建模和投资组合优化都有。智能体在 Walleye 真实检出的代码副本中工作，并能访问真实的市场数据。

这些评测帮助 Walleye 团队弄清工作流中哪些环节可以放心交给模型，哪些环节仍需要人更深入地参与。它们也帮助 Walleye 判断模型周围的指令、工具和 harness 该如何改进。

## 2. 新模型到来时，重测每一档 effort

新模型到来时，你需要重新审视 effort 设置。effort 决定模型在作答前做多少推理、检查和探索。effort 越高，通常消耗的 token 越多，所以为你的工作找到合适的默认档位，就是在质量和成本之间取得平衡。

Optiver、Deloitte 和 Factory 都发现，新模型在较低 effort 档位上的表现，能追平甚至超过旧模型在较高档位上的表现。（关于如何[选择模型和 effort 设置](https://claude.com/resources/articles/claude-model-and-effort-level-in-claude-code)，我们写过不少。）

### Optiver：同样的准确率，一半的推理预算

除其他评测外，全球交易公司 Optiver 还会用给交易实习生的考试来测试新模型：88 道题，涵盖市场机制、衍生品定价，以及风险与对冲。Optiver 让每个模型在每一档 effort（从 low 到 extra-high）下完整做五遍这套考试，不使用工具。

| Effort | Claude Opus 5.5 | Claude Opus 5 |
| --- | --- | --- |
| Low | 74.3% | 68.4% |
| Medium | 75.7% | 72.0% |
| High | 75.9% | 73.4% |
| Extra-high | 76.8% | 75.0% |

*Optiver 对 Opus 系列模型的内部测试结果，2026 年 9 月*

在比较 Opus 系列模型时，Optiver 发现 Opus 5.5 在 medium effort 下得分为 75.7%，而 Opus 5 在 extra-high effort 下为 75.0%，并且 Opus 5.5 的输出 token 少用了 53%。新模型在更低的 effort 档位上追平了旧模型 extra-high 档位的得分，推理预算大约只花了一半。

在 Optiver 的智能体编程测试套件上，各次运行之间的结果波动更大，Opus 5.5 同样在同一档位下用更少的消耗做到了更多。两个模型都在 high effort 下运行，Opus 5.5 达到了与 Opus 5 相当的评审质量，智能体轮次少了 31%，输出 token 少了 21%。

### Deloitte：找到能稳定达标的最低档位

Deloitte 在顾问经常做的两类工作上测试 Opus 5.5。一类是审查代码中的 bug，另一类是分析业务问题并给出行动建议。对每项任务，Deloitte 都会设定质量标准，并找出能稳定达到该标准的最低 effort 档位。“我们看平均水平，也看模型错在哪里。漏掉一个 bug，或者算错一次，都可能很要紧，”Deloitte Consulting LLP 首席信息官 Carl Bennett 说。

在代码审查中，Opus 5.5 在最低 effort 档位下找出了 72% 的已知 bug，而 Opus 5 在 high effort 下为 56%。对于业务分析，Deloitte 会问三个问题：

- 计算对吗？
- 证据说明了什么、模型做了哪些假设，是否清楚？
- 分析是否支撑了建议？

在 Deloitte 测试的许多任务上，Opus 5.5 在 low effort 下就达到了这一标准。每遇到一类新的工作，Deloitte 都会重新做一次评估。

Deloitte 还会统计人们审查和修正这些工作所花的时间。“如果我们为一个答案付的钱少了，却不得不重跑，或者花更多时间去修，那这件事的总成本仍可能更高，”Bennett 说。

### Factory：回报是一个新的默认档位

Factory 为企业开发 AI 编程智能体，effort 设置会影响客户付多少钱、等多久。“我们默认采用在成本和结果之间平衡得最好的推理档位，”Factory 的技术团队成员 Zimu Li 说。

这个默认档位历来是 high effort，但 Factory 发现，在内部评测中，medium 档位的 Opus 5.5 追平了 high 档位的 Opus 5，同时输出 token 少用 20% 到 25%，这使它成为 Factory 愿意默认用 medium effort 的第一个 Anthropic 模型。

## 3. 评分不止看通过与否

选对 effort 档位，意味着在质量和成本之间找到合适的平衡，因此评分必须超出简单的通过率。Box 和 Deloitte 会衡量模型花了多长时间、工作成本多少、结果能否复现，以及过程中出了什么错。

### Box：重复运行暴露一致性

在模型评估中，Box（一个智能内容管理平台）用专家编写的测试用例来给 AI 智能体产出的成果打分，不使用真实的客户内容。

专家为每个任务编写一套带权重的评分标准，其中包含一些“陷阱”，用来惩罚模型自信地说出文档并不支持的内容。在同一次运行中，Box 会记录 token、成本、完成时间和调用的工具。Box 还会衡量多次重复运行之间的一致性，因为客户往往会把同一个任务套用到每一份合同或每一张发票上。

“跑一次告诉你模型能做到什么，重复跑告诉你它会做到什么，”Box 的 AI 产品副总裁 Yashodha Bhavnani 说。“不一致的代价不只是那一份糟糕的成果，还会让你没法信任那些好的成果。”

在 Box 的评估中，要达到同等质量，Opus 5.5 只用了 Opus 5 三分之一的 token。

### Deloitte：漏报和误报一起算

评估代码审查时，Deloitte 会构造带有已知缺陷的用例，从而看出模型找出了哪些 bug、漏掉了哪些，以及它多久会报出一个其实并不存在的问题。

“如果只统计找出的 bug 数量，就可能奖励那种把所有可能的问题都提出来的模型。如果只统计误报，一个几乎什么都不说的模型也可能显得不错，却漏掉了重要缺陷，”Bennett 说。

Deloitte 发现，Opus 5.5 找出了更多已知 bug，同时留给评审人员处理的噪声更少。

## 4. 检查评测本身，而不只是模型

评测和其他工具一样需要维护。看看模型如何处理你最难的任务，就能判断评测是否仍在衡量你当初想衡量的东西，以及什么时候该提高标准。

### Optiver：此前没有模型发现的陷阱

Optiver 的市场数据评测会给模型来自多个数据源的成交消息，并询问哪些值得合并。这些消息带有纳秒级时间戳，分析时必须不损失精度。人和模型都常常把这些时间戳转换成标准的浮点数据类型，结果造成舍入，并在后续分析中引入一个并不真实的时间规律，使分析失真。

Opus 5.5 注意到第一次计算得出的规律异常规整。它回头检查了原始时间戳，发现了舍入问题，并以完整精度重新做了比较。它拿到了 96.3% 的可得分数，Opus 5 为 93.2%，输出 token 少用了 39%，在 Optiver 测试的八个模型中排名第一。

“我们知道这是一个具体的考点，此前没有任何模型在任何一次评测中发现过它，所以看到有模型找到它并正确处理，既有意思，也让人兴奋，”Optiver 的高级 AI 工程师 Rohan Mirchandani 说。

这个陷阱是其分析评测中模型一直稳定失败的最后几项之一，所以这套基准现在已接近饱和。Optiver 计划在同一领域构建一套更难的评测。

### Rogo：淘汰每个模型都能通过的任务

Rogo 的做法类似：产品每新增一项能力，就加入能验证这项能力的任务，并淘汰那些现在每个模型都能通过的任务。“要把评测当作一个产品来对待，别当成一次性报告，”Wang 说。

## 下次做模型评测的清单

纵观这些团队，同样的最佳实践一再出现：

1. 从真实工作的输入和标准出发。
2. 扫遍每一档 effort，设定默认档位，并在每个新模型到来时重新审视。
3. 评分不止看任务通过率，还要包括延迟、成本和方差。
4. 当评测接近饱和时，淘汰旧任务，构建更难的任务。

“对于任何做 AI 的公司，评测都应该成为一件念念不忘的事，”Rogo 的 Alex Wang 说。

要构建你的第一套评测，可以观看我们的点播课程 [Evals for AI agents](https://claude.com/resources/webinars/evals-for-ai-agents-how-product-builders-get-the-most-out-of-every-new-model)。

## 来源

- 来源：转译自 Claude 博客文章 [How to evaluate new models: four best practices from six teams](https://claude.com/blog/how-teams-evaluate-new-models)（列表页标题 How six teams evaluate new models；副题 Optiver, Rogo, Deloitte, Walleye Capital, Factory, and Box on building evals from real work and finding the right balance between quality and cost；作者 Sara Mote），2026-12-17 发表于 Claude by Anthropic。非站内原创。
- 原文正文没有配图，仅有一张 effort 与得分对照表，已按原表译出表头。模型名、公司名、effort 档位名、基准名与链接保持原文；页末相关资源卡片与“Keep exploring”推荐未译入。
- 资料截至 2026-12-18。英文正文、测试数字或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
