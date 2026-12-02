---
title: 任务成功率从 60% 做到 99%：Strands Evals 的运行框架优化
category: topics
date: 2026-12-02
time: 10:40
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Strands Agents, Strands Evals, harness, 运行框架, 优化, Claude Haiku 5.5, τ²-bench, AppWorld, Terminal-Bench]
summary: AWS Strands 团队在 Strands Evals 里加入运行框架（harness）优化：按你自己的任务去调提示、工具描述、技能和设置。在 τ²-bench telecom 上，Claude Haiku 5.5 的任务成功率从 60% 提到 99%，每项任务的 token 成本还降了 16%。
tldr: 同一只模型、同一批任务，换一套运行框架，单任务成本可能差出一倍以上。手工调提示和设置很难，因为改动会互相牵扯，团队通常试不了几个组合。新的 `strands_evals.optimization` 会在你自己的测试任务上搜索更好的配置，可以追求更高通过率，也可以在通过率底线之上把 token 压到最少。候选改动以 diff 形式给出，你确认后才生效。四项公开基准上，τ²-bench telecom 从 59.9% 到 99.1%、token 为原来的 0.84 倍；只改提示、同时考虑奖励和成本时，AppWorld 从 71.6% 到 84.0%，token 为原来的 0.70 倍；Terminal-Bench 2.1 在通过率波动不超过 5 分的约束下，token 降到原来的 0.29 倍。
assistance: 自动译文（每日2篇）助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

运行框架（harness）优化会对照你自己的任务，去调智能体的提示、工具描述、技能和设置。在 τ²-bench telecom 上，它把 Claude Haiku 5.5 的任务成功率从 60% 提到 99%，每项任务的 token 成本还降了 16%。

几周前，我们跑了 9.4 万次试验，想衡量「选哪套运行框架」到底会让成本差多少。同一只模型、同一批任务，单靠换运行框架，一项任务的成本就可能差出一倍甚至更多。我们把学到的东西用到了 Strands 运行框架的默认设置上，希望它们在许多类任务上都还过得去。可你自己的运行框架，往往仍值得按具体用途再调一调：系统提示、工具描述和技能、模型思考多久、如何管理上下文、哪些组件打开，都可以是变量。大多数团队靠手工去调，但很难调好。更好的提示，来自去读失败的对话记录，弄清为什么失败，再写出一条不会把已经能通过的任务弄坏的修改。更好的设置，来自把每种选项都跑一遍，再比较结果。这些改动还会互相影响：某一努力程度下很好用的提示，换一个努力程度就可能不够用。团队很少有时间试过几个选项以上，所以对这个智能体其实最合适的设置，常常根本没被测到。

今天我们在 Strands Evals 里发布运行框架优化，也就是 `strands_evals.optimization` 模块，把这件事变得好做一些。你告诉它要调运行框架的哪些部分、优化目标是什么，它就会在你自己的任务上搜索更好的配置。和手工调参相比，它有五点改进。

- 智能体会在你真正在意的任务上变强。优化器对照你自己的测试用例，去调整整套运行框架，包括指令、技能和设置。
- 你可以在不放弃质量的前提下把成本压下来。既可以要求在通过率不低于某一条线时尽量少用 token，也可以要求在 token 预算内拿到最好的通过率。
- 你拿到的表现是可核对的。优化器会在单独留出的测试任务上，把调好的运行框架和现在这套做对比，并给出置信区间。
- 智能体仍由你做主。每项拟议改动都以 diff 形式给你审，你应用之后才会生效。
- 它能嵌进你现有的工作方式。可以用你习惯的编码智能体，通过一项 skill 来跑优化器，也可以直接用 `strands dev` 环境，或直接调用 Python SDK。

## 开始使用

最省事的办法，是让你的编码智能体去加载 Strands Evals 仓库里的 optimize skill。凡是能加载 skill 的编码智能体都可以用，比如 Claude Code。它会把用 Strands 运行框架搭起来的智能体，放到一个 experiment 上做优化；experiment 就是一组测试用例，再配上给答案打分的评估器。你可以用自己的话提出优化请求，例如：「在 triage 这个 experiment 上，优化我的客服智能体的指令和 effort，每张工单最多 3000 token。」skill 会找到智能体文件和 experiment，再问你可以改什么、要改进什么、哪些限制必须守住。正式跑起来之前，它会出示计划，并估算将要发出的模型调用次数。跑完后，它会报告入选版本和当前智能体在测试任务上的对比，带上置信区间，并把拟议改动留给你决定是否应用。

也可以在 `strands dev` 里做优化。这是 Strands CLI 的一种模式，用来在独立工作区里搭建、测试和改进一套运行框架。在 dev 对话里，`/experiment` 负责创建、运行和查看 experiment，`/optimize` 则对照它来调智能体。`/optimize` 会问用哪个 experiment、可以改什么、要改进什么、哪些必须保持成立，然后给出一份供你批准的计划。跑完后，它会报告入选版本在测试用例上相对当前智能体的得分，并把每项拟议改动以 diff 展示出来，由你选择应用还是搁置（[图 1](https://strandsagents.com/embeds/harness-optimization-strands-dev.html)）。

也可以在命令行用 `strands-evals optimize run` 来跑，或直接用 Python 里的 Strands Evals SDK 来配置：从一个智能体工厂构造 `Optimizer` 对象，并把可调参数用 `@tunable` 标出来。

## 选择优化目标

做任何优化，关键一步都是先想清楚你在优化什么。在 Strands Evals 里，这一点写成一个目标（objective），还可以再加上约束（constraints）。目标是它要去改进的那一个量，比如某个评估器的平均分（越大越好），或智能体每项任务用掉的 token（越少越好）。约束是入选的运行框架必须落在里面的界限，比如每项任务最多 3000 token，或通过率至少 90%。目标决定哪个候选最好，约束决定哪些候选根本有资格被选中。

把目标和约束放在一起，就可以在准确率和成本之间做权衡，而这两者常常是反着走的。如果只最大化通过率、不加约束，优化器可能会选出一套想得更久、token 用得更多、却只换来一点提升的运行框架。有时这样的交换是值得的；可如果你在意成本，就给 token 加上一条约束。若你已经满意智能体现在的表现，只是希望它更省，也可以把问题倒过来：把 token 压到最少，同时用最低通过率作为约束。

```python
# 在 token 预算内拿到最高通过率
optimizer = Optimizer(
    experiment,
    create_agent,
    objective=Maximize("TaskSuccess"),
    constraints=[AtMost("tokens", 3000)],
)

# 在通过率至少 90% 的前提下，把 token 用到最少
optimizer = Optimizer(
    experiment,
    create_agent,
    objective=Minimize("tokens"),
    constraints=[AtLeast("TaskSuccess", 0.9)],
)
```

[图 2](https://strandsagents.com/embeds/harness-optimization-two-goals.html) 画出了每套运行框架的通过率，对上每项任务消耗的 token，每个点对应一种配置。左图是在「token 消耗不得超过上限」的前提下优化任务成功。虚线右侧的运行框架每项任务都用了超过 3000 token，包括通过率最高的那一个，所以优化器会在虚线左侧选出最好的一套。右图是给任务成功设置一条底线，再去把 token 用到最少。只有位于 90% 这条线上方的运行框架才有资格，优化器会选出其中 token 最少的那一个：通过率和基线相当，token 大约少三分之一。

## 它怎样工作

搜索开始之前，优化器会把 experiment 里的任务拆成三份。它在训练集上搜索，在验证集上做出选择，再在测试集上把这个结果和你现在的运行框架做对比。三份数据分开，是为了防止过拟合：一套只在训练集上好看的运行框架，在测试集上不会显得有提升。

构建智能体的那个函数，任何一个参数都可以标成可调，包括你自己写的组件。优化器可以改动的每个运行框架组件，都由一种类型来表示，每种类型在优化过程中都有自己提出新取值的方法。文本，比如智能体的指令、工具描述，或技能文件的内容，会交给 rewriter：这是一个 Strands 智能体，它会阅读截至目前最佳候选的对话记录和分数，再写出这些文本的新版本。数字，比如上下文管理器的摘要阈值，以及取值来自固定列表的设置，比如推理努力程度或提示缓存，则交给贝叶斯优化器。每一步搜索都会从截至目前最好的那一个出发，提出若干候选，并在每一道训练任务上把它们各跑一遍，有时还跑多遍。

有的组件是在几个选项里做选择，而每个选项又有自己的设置。Strands 运行框架提供了现成的上下文管理器，`"auto"` 和 `"agentic"`；你也可以用若干策略自己拼一套，比如当已用上下文窗口达到设定比例时，对更早的轮次做摘要，或把超过设定 token 数的工具结果截断。在智能体工厂里用 `choice()`，就可以让优化器在这类选项中挑选；它对试过的每个选项，都会单独维护一份设置模型。搜索空间里如果包含这种选择，搜索就会一轮轮进行。每一轮先选出一个选项，再在该选项下交替做文本步骤和设置步骤（[图 3](https://strandsagents.com/embeds/harness-optimization-what-changes.html)）。

智能体的运行本身就有噪声，某个候选可能靠几次运气好的运行排到前面。所以优化器不会按原始平均分来排候选。每一步之后，它会用截至目前的全部结果拟合一个贝叶斯模型，再按模型估计来排序。只建立在少数几次运行上的分数，模型给的权重更低，一次走运的结果就不会把某个候选直接送上顶端。

搜索结束后，入围的最终候选和你的基线会再在验证任务上跑一遍；一个只根据这些运行拟合出来的模型，会从中挑出满足全部约束的最好的一个。模型至少有 90% 把握认为约束成立，才算满足；如果没有任何候选满足全部约束，结果就是基线。入选方案和基线随后在测试任务上再跑一次，按任务两两配对，并报告差值及 90% 区间。若某次试验因为模型调用被限流或连接断开而失败，会再跑一遍，而不会直接记成任务失败。

这次运行的文件夹会记下每一次试验，包括对话记录、分数和 token 用量，以及每个候选的改动，方便你顺着每一步看运行框架是怎么变的。入选的改动会分别写到 `best.diff`（文本）和 `best.values.json`（设置）里，供你审阅后再应用。

## 效果如何？

为了衡量调参能带来多大帮助，我们在四项公开的智能体基准上跑了优化器，模型用 Claude Haiku 5.5，运行框架是 Strands。在 τ²-bench telecom 和 τ³-bench banking 里，智能体要在对话中帮助模拟客户把问题解决掉。在 AppWorld 里，它要在模拟的应用中完成日常任务，比如邮件和支付；在 Terminal-Bench 2.1 里，它要在 Linux 终端里完成任务。有的研究只最大化任务成功率，有的还加了成本目标或约束，如图 2。每次研究里，优化器都可以尝试 48 套候选运行框架。下表把入选的运行框架和起始运行框架，放在该基准的测试任务上做对比。

| 基准（测试任务数） | 目标 | 基线 → 入选 | token 相对基线 |
| --- | --- | --- | --- |
| τ²-bench telecom（114） | 先最大化奖励，再最小化成本 | 59.9% → 99.1% | ×0.84 |
| τ³-bench banking（96） | 先最大化奖励，再最小化成本 | 20.1% → 32.3% | ×1.29 |
| AppWorld test_challenge（417） | 最大化奖励 | 70.4% → 87.3% | ×1.52 |
| AppWorld test_challenge（417） | 同时考虑奖励和成本，只改提示 | 71.6% → 84.0% | ×0.70 |
| Terminal-Bench 2.1（40） | 最大化奖励 | 63.7% → 76.2% | ×0.86 |
| Terminal-Bench 2.1（40） | 最小化成本，奖励与基线相差不超过 5 分 | 61.3% → 66.2% | ×0.29 |

在 telecom 上，入选的运行框架解决了 99% 的测试任务，起点是 60%，token 成本还低了 16%。在 AppWorld 上，最大化奖励把通过率提高了 17 个百分点；同时优化奖励和成本，通过率提高了 12 个百分点，token 少了 30%。在 Terminal-Bench 2.1 上，以成本为目标、并约束成功率与基线相差不超过 5 分，token 降了 71%。

## 试用

安装带优化附加项的 Strands Evals：

```
pip install 'strands-agents-evals[optimization]'
```

若要从编码智能体里做优化，请添加 Strands Evals 仓库里的 [optimize skill](https://github.com/strands-agents/evals/tree/main/.agents/skills/optimize)。若要使用 `strands dev`，请安装包含它的 Strands CLI：

```
npm install -g @strands-agents/cli
```

rewriter 会运行 shell 命令来分析智能体的对话记录，这些命令拥有和你相同的文件与网络访问权限。请把优化器放在你能够接受「由模型写出的命令在此执行」的环境里跑，比如容器，或凭证权限有限的开发机。一次运行的文件夹里会保存测试任务的完整对话记录，不要把它提交进版本库。

请用你计划在生产环境使用的那只模型，在你自己的任务上测量你自己的智能体。我们很想听听优化器在你那边找到了什么，欢迎[开一个 issue](https://github.com/strands-agents/evals/issues)，或到 [Discord](https://discord.gg/strands) 告诉我们。

## 来源

- 来源：转译自 Jonathan Buck、Po-Shin Chen、Nhung Van、Ramon Li、Ariel Nabavian、Liz Radway、Fabio Nonato de Paula（Strands Agents）的 [From 60% to 99% task success: Introducing harness optimization in Strands Evals](https://strandsagents.com/blog/introducing-harness-optimization-strands-evals/)，2026-11-30。非站内原创。
- 文中代码、命令、模块名、路径、参数名和指标数值保持原文。原页图 1 至图 3 为可交互嵌入，分别见 [图 1](https://strandsagents.com/embeds/harness-optimization-strands-dev.html)、[图 2](https://strandsagents.com/embeds/harness-optimization-two-goals.html)、[图 3](https://strandsagents.com/embeds/harness-optimization-what-changes.html)。optimize skill 见 [Strands Evals 仓库](https://github.com/strands-agents/evals/tree/main/.agents/skills/optimize)。
- 资料截至 2026-12-02。英文正文、软件版本或基准若有更新，以原页和项目仓库为准。
- 版权归原文作者及 Strands Agents 所有。中文稿供阅读与讨论，不替代原文授权。
