---
title: 按真实用量和成本给 AI 编码智能体排名
category: topics
date: 2026-12-04
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [OpenRouter, Claude Code, Hermes Agent, Kilo Code, Codex, Cline, pi, omp, OpenHands, OpenClaw, Strix, GPT-6 Luna, Claude Opus 5.5, Ori Harness, AI coding agents]
summary: OpenRouter 用 2026 年 10 月 4 日至 11 月 2 日经其路由的真实 token 用量，给 CLI 编码智能体排序，并在同一模型下比较 10 到 49 轮会话的中位成本：Claude Code 是用量最高的专用编码智能体，换模型对成本的影响远大于换智能体。
tldr: 30 天窗口内 CLI 智能体共用约 200 万亿 token。专用编码智能体里，Claude Code 以 44.69 万亿 token（22.3%，较前 30 天 +74%）居首；通才型 Hermes Agent 以 52.54 万亿居总量第一，二者合计占 48.6%。同一模型下，已公布会话成本的另外三个智能体，中位成本约为 Claude Code 的 0.90 到 1.26 倍；在 Claude Code 的 10 到 49 轮会话里，从 Claude Opus 5.5 换到 GPT-6 Luna，中位成本从 1.331 美元降到 0.024 美元，大约便宜 55 倍。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

我们按 30 天内的 token 用量，给开发者经 OpenRouter 运行的 CLI 编码智能体排了名，统计窗口是 2026 年 10 月 4 日到 11 月 2 日；随后又在同一模型下，比较了各智能体会话的中位成本。

目的是看清开发者最依赖哪些智能体，以及决定一次会话花多少钱时，智能体和模型谁的影响更大。这份排名衡量的是采用量和成本，不评价智能体写出的代码质量。

## 要点

- [Claude Code](https://openrouter.ai/apps/claude-code) 是 OpenRouter 上用量最高的专用编码智能体，30 天用了 44.69 万亿 token（占全部 CLI 智能体 token 的 22.3%），较前 30 天增长 74%。
- [Hermes Agent](https://openrouter.ai/apps/hermes-agent) 是也会写代码的通才型智能体，以 52.54 万亿 token 拿下总量第一。它和 Claude Code 合计占 CLI 智能体 200 万亿 token 用量的 48.6%。
- 在 Claude Code 的 10 到 49 轮会话里，从 [Claude Opus 5.5](https://openrouter.ai/anthropic/claude-opus-5.5) 换到 [GPT-6 Luna](https://openrouter.ai/openai/gpt-6-luna)，中位成本从 1.331 美元降到 0.024 美元，大约便宜 55 倍。
- 在同一模型下，另外三个已公布会话成本的智能体，中位成本约为 Claude Code 的 0.90 到 1.26 倍。
- 要想压低一次编码会话的花费，换模型比换智能体有效得多。

## OpenRouter 上用量最高的 AI 编码智能体

下表列出 OpenRouter 前 10 名 CLI 智能体里的 7 个专用编码智能体。最后一列是已公布会话成本的三个智能体，在 GPT-6 Luna 上跑 10 到 49 轮会话的中位成本。

| 排名 | 智能体 | 30 天 token（占 CLI 智能体总量份额） | 相对前 30 天变化 | 请求次数 | 每次请求 token | 中位会话成本，GPT-6 Luna |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Claude Code | 44.69T (22.3%) | +74% | 397.0M | 113k | $0.024 |
| 2 | Kilo Code | 23.59T (11.8%) | +24% | 233.9M | 101k | $0.034 |
| 3 | pi | 16.58T (8.3%) | +58% | 150.0M | 111k | 未公布 |
| 4 | Codex | 13.20T (6.6%) | +50% | 190.2M | 69k | $0.026 |
| 5 | Cline | 11.13T (5.6%) | -37% | 116.1M | 96k | 未公布 |
| 6 | omp | 9.35T (4.7%) | +4% | 62.4M | 150k | 未公布 |
| 7 | OpenHands | 2.91T (1.5%) | +21% | 32.5M | 90k | 未公布 |

来源：OpenRouter（[openrouter.ai/apps](https://openrouter.ai/apps)），截至 2026-11-03，以 CC BY 4.0 授权。会话成本：OpenRouter（[openrouter.ai/rankings](https://openrouter.ai/rankings)），截至 2026-11-02。

![按 30 天 token 用量给领先 AI 编码智能体排名的柱状图](https://openrouter.ai/blog/images/ai-coding-agents-by-token-use.png)

前 10 名里有三个没进这张表。[Hermes Agent](https://openrouter.ai/apps/hermes-agent)（52.54T，26.3%，+4%）总量第一，OpenClaw（10.82T，5.4%，+97%）排第七，但两者都是通才型智能体，做的事远不止写代码。Strix（4.79T，+262%）排第九，是安全测试智能体。专用编码智能体介绍完后，我们再谈这三个。

再往下，Cursor 排第 13，用量 1.25 万亿 token，随后是 Goose（第 18）、Qwen Code（第 21）、Crush（第 22）和 Aider（第 31）。这个窗口里的 83 个智能体中，没有出现 OpenCode。

## 我们怎么排的名

用量来自公开的[应用排名](https://openrouter.ai/apps)数据集，你可以自己查询：`GET https://openrouter.ai/api/v1/datasets/app-rankings?subcategory=cli-agent`。我们在 2026 年 11 月 3 日拉取了 10 月 4 日到 11 月 2 日的数据，以及再往前 30 天（9 月 4 日到 10 月 3 日）的数据，用来计算变化。token 计的是提示词加补全；隐藏应用和私有应用不计入。当写代码是某个智能体的主业时，我们把它算作专用编码智能体。

会话成本来自我们的[会话成本数据集](https://openrouter.ai/docs/api/api-reference/datasets/cost-per-session-by-harness-and-model)，和[排名页](https://openrouter.ai/rankings)上会话成本图用的是同一份数据。它的 30 天窗口截止于 2026 年 11 月 1 日，已公布 627 个单元格。每个单元格对应「一个智能体、一个模型、一种会话长度」（1 轮、2 到 9 轮、10 到 49 轮，或 50 轮及以上）。我们按周抽样付费会话，排除自带密钥（bring-your-own-key）流量和被封用户，每位用户最多计入 5 次会话；一个单元格至少要有来自 50 名用户的 200 次会话才会公布。成本只覆盖模型推理，不含网络搜索或文件工具费用。会话怎么界定由各应用自己定义，所以我们从不把不同应用的会话混在一起统计。目前已公布数据的智能体有四个：Claude Code、Codex、Hermes Agent 和 Kilo Code。

请记住三条界限。数据只覆盖经过 OpenRouter 的流量，因此走 Anthropic 订阅的 Claude Code、以及使用自有模型的 Cursor，都不计入。token 计数来自各供应商自己的分词器，跨供应商并不能精确对齐。我们也没有让这些智能体在同一任务上并肩评测，所以质量不是这份排名的一部分。

## 各编码智能体一次会话要花多少钱？

我们按模型比较了这四个智能体在 10 到 49 轮时的表现。在 Hermes Agent 与 Claude Code 共有的 38 个模型上，前者的中位会话成本是后者的 0.90 倍。Codex 在 11 个共有模型上是 1.08 倍，Kilo Code 在 19 个共有模型上是 1.26 倍。

![同一模型下各编码智能体中位会话成本对比图](https://openrouter.ai/blog/images/ai-coding-agents-session-cost.png)

下表给出 10 到 49 轮会话的中位成本（美元），旁边是 2026 年 11 月 3 日我们从模型 API 取到的各模型每百万输入 / 输出 token 价格。

| 模型 | 每 1M token 价格（输入 / 输出） | Claude Code | Codex | Hermes Agent | Kilo Code |
| --- | --- | --- | --- | --- | --- |
| GPT-6 Luna | $0.10 / $0.50 | $0.024 | $0.026 | $0.023 | $0.034 |
| Claude Haiku 5.5 | $0.10 / $0.50 | $0.043 | $0.066 | $0.029 | $0.118 |
| DeepSeek V4.1 Flash | $0.30 / $1.20 高峰，$0.15 / $0.60 低谷 | $0.027 | $0.030 | $0.028 | $0.036 |
| GLM 5.3 Flash | $0.03 / $0.08 | $0.038 | $0.025 | $0.035 | $0.048 |
| GLM 5.3 | $0.08 / $3.60 | $0.219 | $0.152 | $0.167 | $0.248 |
| GPT-6.1 Sol | $2.00 / $10.00 | $0.426 | $0.474 | $0.444 | $0.495 |
| Gemini 4 Argon | $2.00 / $10.00 | $1.246 | $1.105 | $0.806 | $1.052 |
| Claude Sonnet 5.5 | $2.00 / $10.00 | $0.534 | 未公布 | $0.529 | $0.756 |
| Claude Opus 5.5 | $4.00 / $20.00 | $1.331 | $2.364 | $1.327 | $1.603 |
| GPT-6 Astra | $10.00 / $50.00 | $2.760 | $2.992 | $2.702 | 未公布 |

来源：OpenRouter（[openrouter.ai/rankings](https://openrouter.ai/rankings)），截至 2026-11-02。价格来自 OpenRouter 模型 API，拉取于 2026-11-03。

看每一行，四个智能体的花费通常差不多。看每一列，成本会从几美分爬到几美元，所以一次会话花多少钱，主要是模型决定的。

也有几处例外。Claude Haiku 5.5 在 [Kilo Code](https://openrouter.ai/apps/kilo-code) 里一次会话要 0.118 美元，大约是 Hermes Agent 里 0.029 美元的四倍。[Codex](https://openrouter.ai/apps/codex) 跑 Claude Opus 5.5 要 2.364 美元，Claude Code 则是 1.331 美元。表里三个 OpenAI 模型上，Codex 也不是最便宜的那个智能体；不过两个 GLM 模型上，它是最便宜的。

会话越长越贵，因为每一轮都会把对话和文件上下文再送一遍。到了 50 轮及以上，Claude Opus 5.5 会话的中位成本在 Claude Code 里是 8.489 美元，Hermes Agent 里是 8.402 美元，Kilo Code 里是 8.977 美元；而 GPT-6 Luna 在全部四个智能体里都维持在 0.200 到 0.262 美元之间。Codex 在 GLM 5.3 上很突出：长会话只要 0.452 美元，另外三个则要 1.252 到 1.736 美元。若想更全面地看开发者写代码时用哪些模型，可参见我们的[编程模型排名](https://openrouter.ai/rankings?category=programming)。

## 领先的编码智能体，逐个来看

### 1. Claude Code

Claude Code 是 Anthropic 的终端编码智能体。它是 OpenRouter 上用量最高的专用编码智能体，也是我们趋势榜上的第一名；过去这一个月它新增了大约 19 万亿 token，比其他任何 CLI 智能体都多。开发者不只在 Anthropic 的模型上跑它，已公布会话成本的模型就有 44 个。成本表里的十个模型中，用 GPT-6 Luna 跑它最便宜。

### 2. Kilo Code

Kilo Code 是开源编码智能体。它在专用编码智能体里排第二，也就是 OpenRouter 上用量最高的 Claude Code 替代选择，趋势榜上也是第二。它有 22 个模型的会话成本数据；同一模型下，它的中位成本是四个智能体里最高的，约为 Claude Code 的 1.26 倍。

### 3. pi

pi 是一个尽量精简的开源终端编码智能体。它增长了 58%，在全部 CLI 智能体里从第五升到第四，平均每次请求 111k token。pi 还没有进入会话成本数据集，因此没法比较测得的单次会话成本。

### 4. Codex

Codex 是 OpenAI 的编码智能体。它增长了 50%，在全部 CLI 智能体里从第七升到第五；在七个专用编码智能体里，它每次请求的 token 最少，为 69k。开发者在 23 个已公布会话成本的模型上跑它，其中不少来自其他实验室。它在 GLM 模型上是四个智能体里最便宜的，在 Claude Opus 5.5 上则是最贵的。

### 5 到 7. Cline、omp 和 OpenHands

[Cline](https://cline.bot/) 排第五，但下降了 37%，是前 10 名 CLI 智能体里唯一在这一个月萎缩的。[omp](https://omp.sh/) 排第六，前 10 名里每次请求的 token 最多，为 150k。OpenHands 排第七，增长了 21%。这三者都还没有公布会话成本数据。

## 通才与安全智能体：Hermes Agent、OpenClaw 和 Strix

Hermes Agent 是 Nous Research 的开源智能体。它能跨会话保留记忆，工作过程中会写成可复用的 skill，并带有 40 多种工具，包括网络搜索、浏览器自动化和子智能体。它有 121 个模型的会话成本数据，比其他任何智能体都多。适合想用一个长期运行的智能体、写代码之余还能干别的事的开发者。它的流量里很可能有相当一部分不是写代码，所以它的 token 用量应按通才型智能体的体量来读。

OpenClaw 是开源通才型智能体，可以从即时通讯应用里跟它对话。过去这一个月用量几乎翻倍，目前还没有公布会话成本数据。自主安全测试智能体 Strix 增长了 262%，升至全部 CLI 智能体第九，同样还没有会话成本数据。

## 哪款 AI 编码智能体适合你的工作？

先用这张表选定一个起点，再用上面的成本表决定在它里面跑哪个模型。

| 如果你的主要工作是 | 可以从这个开始 | 原因 |
| --- | --- | --- |
| 在整个仓库里做终端编码 | Claude Code | 用量最高的专用编码智能体，有 44 个模型的会话成本数据 |
| 用一个通才型智能体，写代码之外还兼顾其他工作 | Hermes Agent | 能跨会话记忆，有 40 多种工具，同一模型下四个智能体里会话成本最低 |
| 想试试 Claude Code 的替代品 | Kilo Code 或 Codex | 用量分列第二、第四的专用编码智能体，都在增长，也都公布了会话成本 |
| 日常会话，预算很紧 | 四个都可以，模型选 GPT-6 Luna 或 DeepSeek V4.1 Flash | 10 到 49 轮会话的中位成本，在每个智能体里都是 0.023 到 0.036 美元 |
| 在 GLM 5.3 上跑长会话 | Codex | 50 轮及以上会话的中位成本是 0.452 美元，其他地方要 1.252 美元或更多 |

## 这些智能体都可以在 OpenRouter 上运行

[Ori Harness](https://openrouter.ai/docs/guides/ori/harness) 能用一条命令，在 OpenRouter 上运行前 10 名 CLI 智能体里的七个：Hermes Agent、Claude Code、Kilo Code、pi、Codex、Cline 和 omp。用量走你的 OpenRouter 账户，不必给每个智能体单独准备一份供应商密钥，成本表里的任何模型也都可以挂在后面。安装 Ori，用浏览器登录，然后启动你已经在用的那个智能体：

```
curl -fsSL https://openrouter.ai/labs/ori/install.sh | bash
ori login
ori claude
```

把 `ori claude` 换成 `ori hermes`、`ori kilo`、`ori pi`、`ori codex`、`ori cline`、`ori omp` 或 `ori opencode`，再加上 `--model` 就能指定模型，例如 `ori claude --model openai/gpt-6-luna`。Ori 会启动你 PATH 上的智能体；如果还没装，它会提议帮你安装。若你更想自己启动智能体，`ori harness setup codex` 会把 OpenRouter 设置写进该智能体自己的配置（对 `claude`、`cursor`、`droid` 和 `pi` 同样适用），`ori harness reset <agent>` 则可以撤掉。我们写过[如何把 OpenRouter 配给任意编码智能体](https://openrouter.ai/blog/any-coding-agent)，以及 [Ori Harness 如何工作](https://openrouter.ai/blog/ori-harness)，里面有更细的说明。

用量和成本数据能告诉你别人在跑什么，却不能告诉你哪个模型在你的代码上干得最好。要弄清这一点，请在自己的仓库里拿一个真实任务，跑两三个候选模型，比较结果后再做取舍。用了 Ori Harness，每次换模型只需改一个 `--model` 的值。

## 常见问题

### 什么是 AI 编码智能体？

AI 编码智能体是语言模型配上一套 harness，让它能规划任务、读写文件、运行 shell 命令，并在整个仓库里根据测试结果作出反应。Claude Code、Codex 和 Kilo Code 都是常见例子。

### 哪款 AI 编码智能体最受欢迎？

在 OpenRouter 上，Claude Code 是用量最高的专用编码智能体，2026 年 10 月 4 日到 11 月 2 日用了 44.69 万亿 token。也会写代码的通才型智能体 Hermes Agent 用量更高，为 52.54 万亿 token。

### Claude Code 是最好的编码智能体吗？

Claude Code 是 OpenRouter 上用量最高的专用编码智能体，过去 30 天新增的 token 也比其他任何 CLI 智能体都多。我们没有比较各智能体的代码质量，所以最好的办法，是在自己的仓库里实测候选模型。

### 跑起来最便宜的 AI 编码智能体是哪款？

在 OpenRouter 已公布会话成本的四个智能体里，同一模型下 Hermes Agent 的中位成本最低，约为 Claude Code 的 0.90 倍。不过模型比智能体重要得多。在 GPT-6 Luna 或 DeepSeek V4.1 Flash 上，10 到 49 轮会话在每个智能体里都不到 4 美分。

### 对成本来说，智能体和模型哪个影响更大？

模型影响更大。在 Claude Code 里，从 GPT-6 Luna 换到 Claude Opus 5.5，10 到 49 轮会话的中位成本大约升高 55 倍，从 0.024 美元升到 1.331 美元。同一模型下换智能体，成本变化通常不到 2 倍。

### 有哪些不错的 Claude Code 替代品？

在 OpenRouter 上，Claude Code 之后用量最高的专用编码智能体是 Kilo Code、pi 和 Codex，过去 30 天三者都在增长。Kilo Code 和 Codex 也公布了会话成本，同一模型下的中位成本分别约为 Claude Code 的 1.26 倍和 1.08 倍。若你想要一个也会写代码的通才型智能体，Hermes Agent 是用量最高的选择。

### Codex 能搭配非 OpenAI 的模型用吗？

可以。在 OpenRouter 上，Codex 已公布 23 个模型的会话成本，包括 Claude Opus 5.5、Gemini 4 Argon、GLM 5.3 和 DeepSeek V4.1 Flash。运行 `ori codex`，或 `ori harness setup codex`，就可以把它指向 OpenRouter。

### 这份排名多久更新一次？

OpenRouter 上的应用排名会随流量更新，会话成本数据每周刷新。文中数字覆盖 2026 年 10 月 4 日到 11 月 2 日，我们会按月更新这些数字。

## 来源

- 来源：转译自 OpenRouter 的 [AI Coding Agents Ranked by Real Usage and Cost](https://openrouter.ai/blog/insights/ai-coding-agents/)，2026-12-04。非站内原创。
- 文中命令、路径、模型名、应用名与表格数字保持原文。文内图表沿用原页：[按 token 用量排名的柱状图](https://openrouter.ai/blog/images/ai-coding-agents-by-token-use.png)、[同一模型下会话成本对比图](https://openrouter.ai/blog/images/ai-coding-agents-session-cost.png)；文首社交预览图见 [AI Coding Agents Ranked by Real Usage and Cost](https://openrouter.ai/blog/images/ai-coding-agents.png)。应用排名数据以 CC BY 4.0 授权。相关说明：[把 OpenRouter 配给任意编码智能体](https://openrouter.ai/blog/any-coding-agent)、[Ori Harness 如何工作](https://openrouter.ai/blog/ori-harness)。
- 资料截至 2026-12-04。英文正文、用量或价格若有更新，以原页与 OpenRouter 数据集为准。
- 版权归 OpenRouter 所有。中文稿供阅读与讨论，不替代原文授权。