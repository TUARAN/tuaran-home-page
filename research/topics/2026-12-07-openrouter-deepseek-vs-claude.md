---
title: DeepSeek 与 Claude：价格、质量和真实用量对比
category: topics
date: 2026-12-07
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [OpenRouter, DeepSeek, Claude, DeepSeek V4.1 Flash, Claude Sonnet 5.5, Claude Opus 5.5, Claude Haiku 5.5, Claude Code, 编码智能体]
summary: OpenRouter 用真实会话成本、基准分数和同一项编码任务的实测，对比 DeepSeek 与 Claude，并按任务难度给出选型建议。
tldr: 在 OpenRouter 上 10 到 49 轮的真实 Claude Code 会话中，中位成本 DeepSeek V4.1 Flash 1017 为 0.027 美元，Claude Haiku 5.5 为 0.043 美元，Sonnet 5.5 为 0.53 美元，Opus 5.5 为 1.33 美元。Artificial Analysis Intelligence Index 上，所有 Claude 5.5 模型都高于当前两款 DeepSeek：Opus 5.5 为 59.1，Sonnet 5.5 为 54.5，DeepSeek V4.1 Flash 1017 为 28.6。2026 年 10 月 5 日至 11 月 3 日，DeepSeek V4.1 Flash 占总 token 的 27.6%，是 OpenRouter 上用量最高的模型。五个模型在账本任务的两轮运行中都通过了全部 10 项隐藏测试；按 DeepSeek 峰值费率计算，Haiku 5.5 最便宜，按非峰值费率计算则是 DeepSeek V4.1 Flash 1017。作者建议常规、规格明确的智能体工作用 DeepSeek V4.1 Flash 1017，规格含糊或推理难度高的任务用 Sonnet 5.5 或 Opus 5.5。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

若你在为编码智能体权衡 DeepSeek 和 Claude，我们的建议是：常规、规格写得清楚的智能体工作，用 DeepSeek V4.1 Flash 1017；规格含糊、推理难度高的任务，用 Claude Sonnet 5.5 或 Opus 5.5。在 OpenRouter 上 10 到 49 轮的真实 Claude Code 会话中，中位成本分别是：DeepSeek V4.1 Flash 1017 为 0.027 美元，Claude Haiku 5.5 为 0.043 美元，Claude Sonnet 5.5 为 0.53 美元，Claude Opus 5.5 为 1.33 美元。对高难度任务的建议，依据是 Claude 在推理基准上的分数更高。

![DeepSeek 与 Claude：价格、质量和真实用量对比。](https://openrouter.ai/blog/images/deepseek-vs-claude.png)

简报

> - 在 OpenRouter 上 10 到 49 轮的真实 Claude Code 会话中，中位成本分别是：DeepSeek V4.1 Flash 1017 为 0.027 美元，Claude Haiku 5.5 为 0.043 美元，Sonnet 5.5 为 0.53 美元，Opus 5.5 为 1.33 美元。
> - 在 Artificial Analysis Intelligence Index 上，每一个 Claude 5.5 模型都高于当前两款 DeepSeek：Opus 5.5 为 59.1，Sonnet 5.5 为 54.5，DeepSeek V4.1 Flash 1017 为 28.6。
> - DeepSeek V4.1 Flash 是 OpenRouter 上用量最高的模型，2026 年 10 月 5 日至 11 月 3 日占总 token 的 27.6%。
> - 五个模型在账本任务的两轮运行中都通过了全部 10 项隐藏测试。按 DeepSeek 峰值费率计算，Haiku 5.5 最便宜；按 DeepSeek 非峰值费率计算，则是 DeepSeek V4.1 Flash 1017。

## DeepSeek 比 Claude 更好吗？

Claude 5.5 模型在通用推理基准上分数更高，DeepSeek V4.1 Flash 单次会话的花费又远低于 Sonnet 5.5 或 Opus 5.5，所以哪个更合适，要看任务本身。两个系列都通过了我们这项规格明确的编码任务。

截至 2026 年 11 月 4 日，我们目录里 DeepSeek 的现行模型是 DeepSeek V4.1 Flash 1017（2026 年 10 月 17 日发布，取代更早的 0910 版本）和 DeepSeek V4 Pro 0813（8 月 12 日）。Anthropic 的现行产品线是 Claude Opus 5.5（9 月 22 日）、Claude Sonnet 5.5（9 月 28 日）和 Claude Haiku 5.5（10 月 7 日）。

## DeepSeek 的价格和 Claude 比如何？

按标价，DeepSeek V4.1 Flash 1017 的输入 token 大约是 Claude Sonnet 5.5 的七分之一，Claude Haiku 5.5 的标价比这两者都低。下表是各厂商在 OpenRouter 上的自有端点。「缓存读取」指提供商在更早一轮已经处理过、因而打折计费的输入。

| 模型 | 输入 / 输出（每百万 token） | 缓存读取（每百万） |
| --- | --- | --- |
| deepseek/deepseek-v4.1-flash-1017 | 0.30 美元 / 1.20 美元 | 0.006 美元 |
| deepseek/deepseek-v4-pro-0813 | 1.32 美元 / 3.96 美元 | 0.044 美元 |
| anthropic/claude-haiku-5.5 | 0.10 美元 / 0.50 美元 | 0.01 美元 |
| anthropic/claude-sonnet-5.5 | 2 美元 / 10 美元 | 0.10 美元 |
| anthropic/claude-opus-5.5 | 4 美元 / 20 美元 | 0.20 美元 |

价格取自 2026 年 11 月 4 日。做预算前请再核对实时对比页。

我们在 2026 年 11 月 16 日再次核对：DeepSeek 自有的 V4.1 Flash 1017 端点，工作日高峰时段按上表费率计费，其余时间减半。DeepSeek 也发布开放权重，因此其他提供商也会托管它的模型。2026 年 11 月 24 日，DeepSeek V4.1 Flash 1017 在 OpenRouter 上有 35 个端点，输入价格从每百万 token 0.02 美元到 0.33 美元不等。

## 谁在基准上分数更高？

在 Artificial Analysis Intelligence Index（Artificial Analysis 各项评测的综合指数）上，每一个 Claude 5.5 模型都高于当前两款 DeepSeek。各分数取该模型已列出的最高推理设置。

| 模型（推理设置） | Intelligence Index |
| --- | --- |
| Claude Opus 5.5（Max） | 59.1 |
| Claude Sonnet 5.5（Max） | 54.5 |
| Claude Haiku 5.5（Max） | 36.5 |
| DeepSeek V4.1 Flash 1017（High） | 28.6 |
| DeepSeek V4 Pro 0813（Max） | 23.1 |

分数取自 2026 年 11 月 4 日我们的基准数据。

Claude Sonnet 5.5 的分数几乎是 DeepSeek V4.1 Flash 1017 在 High（其已列出的最高设置）上的两倍；Claude Haiku 5.5 也高于两款 DeepSeek，同时标价更低。该指数衡量的是通用推理，我们预计差距在含糊、多步骤的任务上会更明显，不过这里没有做这类测试。

## 开发者写代码时更常用谁？

Claude 在基准上分数更高，但 OpenRouter 上的开发者送给 DeepSeek V4.1 Flash 的 token，比送给任何其他模型都多。下文若只写 DeepSeek V4.1 Flash、不带版本号，指两个版本合计。下表是 2026 年 10 月 5 日至 11 月 3 日的每日排名数据，同一模型的各版本已合并，总量为 781.6 万亿 token。

| 模型 | 排名 | Token | 占比 |
| --- | --- | --- | --- |
| DeepSeek V4.1 Flash | 1 | 215.48 万亿 | 27.6% |
| Claude Opus 5.5 | 9 | 28.28 万亿 | 3.6% |
| Claude Sonnet 5.5 | 18 | 10.66 万亿 | 1.4% |
| Claude Haiku 5.5 | 19 | 9.34 万亿 | 1.2% |
| DeepSeek V4 Pro | 23 | 6.95 万亿 | 0.9% |

OpenRouter 每日排名数据集，截至 2026 年 11 月 4 日。参见实时的编程排名。

价格大概能解释一部分，不过排名本身并不说明开发者为何挑选某个模型；Claude Haiku 5.5 标价更低，排名却远在后面。这组数据只覆盖 OpenRouter 的流量，直接调用 Anthropic 的团队不会出现在里面。

## 一次 Claude Code 会话在各模型上要花多少钱？

在 OpenRouter 上 10 到 49 轮的 Claude Code 会话中，中位成本分别是：DeepSeek V4.1 Flash 1017 为 0.027 美元，Claude Sonnet 5.5 为 0.53 美元，Claude Opus 5.5 为 1.33 美元。中位数是处在中间的那次会话，因此有一半会话比这个数字更便宜。

![各模型在 OpenRouter 上 Claude Code 会话的中位成本对比。](https://openrouter.ai/blog/images/deepseek-vs-claude-code-session-cost.png)

| 模型 | 1 轮 | 2 到 9 轮 | 10 到 49 轮 | 50 轮及以上 |
| --- | --- | --- | --- | --- |
| DeepSeek V4.1 Flash 1017 | 0.0016 美元 | 0.0041 美元 | 0.027 美元 | 0.17 美元 |
| DeepSeek V4.1 Flash（0910） | 0.0023 美元 | 0.0066 美元 | 0.039 美元 | 0.24 美元 |
| DeepSeek V4 Pro 0813 | 0.0088 美元 | 0.032 美元 | 0.23 美元 | 1.15 美元 |
| Claude Haiku 5.5 | 0.0019 美元 | 0.0064 美元 | 0.043 美元 | 0.73 美元 |
| Claude Sonnet 5.5 | 0.058 美元 | 0.13 美元 | 0.53 美元 | 3.99 美元 |
| Claude Opus 5.5 | 0.11 美元 | 0.29 美元 | 1.33 美元 | 8.49 美元 |

OpenRouter 会话成本数据集（CC BY 4.0），截至 2026 年 11 月 1 日的 30 天，数据取自 2026 年 11 月 2 日。中位数只统计付费会话；一个单元格至少要有 50 名用户的 200 次会话，我们才会公布。

在 10 到 49 轮这一档，DeepSeek V4.1 Flash 1017 上的一次会话大约是 Sonnet 5.5 的二十分之一、Opus 5.5 的五十分之一。到 49 轮为止，Haiku 5.5 与 DeepSeek V4.1 Flash 1017 相差不超过 2 美分；到了 50 轮及以上，Haiku 大约贵 4 倍。我们关于 Claude Code 成本的另一篇文章，覆盖了更多模型的会话长度。

## 同一项编码任务上，它们表现如何？

会话数据说明开发者实际付了多少钱，我们另外跑了一项受控任务来比较结果。五个模型在两轮运行中都通过了全部 10 项隐藏测试，差别出在成本和各自的完成路径。

我们的 Claude Code 集成只支持 Anthropic 的模型，其他模型未必能正常工作。这次测试里，我们通过 OpenRouter（版本 2.1.294）在 Claude Code 中把每个模型跑了两遍，只改模型 slug（模型 ID 字符串）：

```
export ANTHROPIC_BASE_URL="https://openrouter.ai/api"
export ANTHROPIC_AUTH_TOKEN="$OPENROUTER_API_KEY"
export ANTHROPIC_API_KEY=""
export ANTHROPIC_MODEL="deepseek/deepseek-v4.1-flash-1017"
claude
```

任务是按一份书面规格实现一个小型多币种账本。规格要求：货币用保留两位小数的 Decimal、货币换算采用银行家舍入（四舍六入，五取偶数）、转账必须是原子操作、用幂等键保证重复请求只生效一次，以及按给定 IANA 时区的日期筛选对账单。仓库里有一份有缺陷的、基于浮点数的起始文件，3 个可见测试，以及 10 个针对规格边界情况的隐藏测试。其中一项：10.50 美元按 151.37 日元汇率，入账必须是 1589.38。我们使用的提示是：

| Implement the spec in README.md in ledger/core.py. The tests in tests/ cover only part of the spec, so make sure everything in the spec works, not just those tests. Do not edit the tests. |
| --- |

| 模型 | 通过的隐藏测试 | 轮数 | 耗时 | 按厂商标价计算的成本 |
| --- | --- | --- | --- | --- |
| DeepSeek V4.1 Flash 1017 | 10/10，10/10 | 9，9 | 52 秒，57 秒 | 0.020 美元，0.019 美元 |
| DeepSeek V4 Pro 0813 | 10/10，10/10 | 11，19 | 98 秒，132 秒 | 0.095 美元，0.88 美元 |
| Claude Haiku 5.5 | 10/10，10/10 | 10，5 | 66 秒，58 秒 | 0.016 美元，0.012 美元 |
| Claude Sonnet 5.5 | 10/10，10/10 | 8，9 | 35 秒，47 秒 | 0.17 美元，0.13 美元 |
| Claude Opus 5.5 | 10/10，10/10 | 4，4 | 55 秒，52 秒 | 0.29 美元，0.19 美元 |

内部运行，一项任务，每模型两轮（第 1 轮，第 2 轮）。成本按 2026 年 11 月 4 日各厂商标价、根据 token 计数计算。DeepSeek 的成本使用其峰值费率。

Opus 5.5 路径最直接，两轮都是 4 轮对话；Sonnet 5.5 两轮耗时都最短。DeepSeek V4 Pro 最不稳定：第二轮用了 19 轮，发送了 640,934 个未缓存输入 token，所以那一轮花了 0.88 美元。Haiku 5.5 每轮读取了 210,630 到 233,016 个缓存 token，按每百万 0.01 美元计费，因而成本被压得很低。

Claude Code 自己显示的费用字段，对非 Anthropic 模型可能与 OpenRouter 实际账单不一致，请以 OpenRouter 活动页上的账单金额为准。

通过一项任务，说明不了整体质量。它表明 DeepSeek V4.1 Flash 1017 能做按规格实现的工作；至于高难度推理建议用 Claude，依据仍是基准上的差距。

## 该用哪一个？

数据指向一种按任务难度拆开的选法。

| 工作负载 | 推荐模型 | 适合的原因 |
| --- | --- | --- |
| 高流量智能体工作和常规编码 | deepseek/deepseek-v4.1-flash-1017 | 账本任务大约 0.02 美元就能通过；10 到 49 轮会话的中位成本是 0.027 美元。 |
| 高难度推理、规格含糊、审查有风险的改动 | anthropic/claude-sonnet-5.5 或 anthropic/claude-opus-5.5 | 它们在 Intelligence Index 上分别是 54.5 和 59.1，对照 28.6。 |
| 不到 50 轮、希望用低成本 Claude 模型 | anthropic/claude-haiku-5.5 | 指数为 36.5，10 到 49 轮会话的中位成本是 0.043 美元。 |
| 在一条工作流里混用模型 | 两者都经 OpenRouter | 一把密钥就可以让 DeepSeek 承担大多数步骤，Claude 负责规划或审查。 |

既然每个模型都通过了我们的任务，切换之前，请先用你自己工作里的真实任务两边都试一遍。完整配置见我们的 Claude Code 集成指南。

## 不把数据发到中国，还能用 DeepSeek 吗？

可以，只要你选好提供商，并把控制措施对上自己的要求。2026 年 11 月 24 日，OpenRouter 上 DeepSeek V4.1 Flash 1017 的 35 个端点里，有 30 个由总部位于中国以外的提供商运行。请把三项控制分开看：提供商路由决定哪些提供商可以响应请求，Zero Data Retention 控制提示是否被保留，单独任何一项都不能保证推理实际跑在哪里。如果有地域驻留要求，请使用 In-Region Routing（Business 和 Enterprise 方案提供），并确认目标模型和区域已被覆盖（参见 AI 数据驻留指南）。

## 常见问题

### DeepSeek 写代码能赶上 Claude 吗？

在我们这项规格明确的编码任务上，DeepSeek 通过了与 Claude 相同的隐藏测试，但在通用推理上分数更低。两款 DeepSeek 和三款 Claude 5.5 都通过了账本任务的全部 10 项隐藏测试。在 Artificial Analysis Intelligence Index 上，Sonnet 5.5（54.5）和 Opus 5.5（59.1）高于 DeepSeek V4.1 Flash 1017（28.6）。

### 能在 Claude Code 里用 DeepSeek 吗？

可以把 Claude Code 指向 OpenRouter 上的 DeepSeek 模型，但我们的 Claude Code 集成只支持 Anthropic 的模型，其他模型未必能正常工作。把 `ANTHROPIC_BASE_URL` 设为 https://openrouter.ai/api，把 OpenRouter 密钥放进 `ANTHROPIC_AUTH_TOKEN`，把 `ANTHROPIC_API_KEY` 留空，再把 `ANTHROPIC_MODEL` 设为 `deepseek/deepseek-v4.1-flash-1017`。在依赖它之前，先用自己的工作流试一遍。

### DeepSeek 比 Claude 便宜吗？

DeepSeek V4.1 Flash 1017 远比 Claude Sonnet 5.5 和 Opus 5.5 便宜，和 Claude Haiku 5.5 接近。在 OpenRouter 上 10 到 49 轮的真实 Claude Code 会话中（截至 2026 年 11 月 1 日的 30 天），其中位成本是 0.027 美元，对照 Haiku 5.5 的 0.043 美元、Sonnet 5.5 的 0.53 美元、Opus 5.5 的 1.33 美元。

### DeepSeek 能安全用于工作吗？

可以，前提是选对提供商和设置。提示会发到实际响应请求的那家提供商——它可能是运行 DeepSeek 开放权重的独立托管方，而不是 DeepSeek 自己。通过 OpenRouter，你可以按请求挑选提供商、要求 Zero Data Retention 端点，或在模型已覆盖的范围内使用 In-Region Routing（Business 和 Enterprise 方案提供）。

## 来源

- 来源：转译自 OpenRouter 的 [DeepSeek vs Claude: Price, Quality and Real Usage Compared](https://openrouter.ai/blog/insights/deepseek-vs-claude/)，2026-12-07。非站内原创。
- 文中模型 slug、命令、路径、数据集名、基准名与表格数字保持原文。文首预览图见 [DeepSeek vs Claude: Price, Quality and Real Usage Compared](https://openrouter.ai/blog/images/deepseek-vs-claude.png)。会话成本数据集以 CC BY 4.0 授权。相关说明：OpenRouter 的 Claude Code 成本文章与 Claude Code 集成指南，以及 AI 数据驻留指南，均以原页为准。
- 资料截至 2026-12-07。英文正文、用量、价格或基准分数若有更新，以原页与 OpenRouter 数据集为准。
- 版权归 OpenRouter 所有。中文稿供阅读与讨论，不替代原文授权。
