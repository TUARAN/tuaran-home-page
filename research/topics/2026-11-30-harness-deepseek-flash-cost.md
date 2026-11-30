---
title: Harness 里把 DeepSeek Flash 用足：缓存、时段与任务分流的成本账
category: topics
date: 2026-11-30
time: 11:31
tags: [DeepSeek, Agent Harness, 提示词缓存, 成本工程, Codex, 模型路由]
summary: 一个最小 harness 压低 DeepSeek Flash 账单的四个动作：稳定前缀、空闲时段调度、只读任务分流与输出约束；附官方单价核算与本机 Codex 配置。
tldr: 成本的主要变量在 harness 怎么写请求。Flash 空闲时段缓存命中 0.02 元 / 百万 tokens，未命中 1 元、输出 4 元，高峰全部翻倍；把稳定前缀、批量调度、任务分流和输出约束做对，同样的活可以从 24 元压到 4.16 元。`deepseek-v4-flash` 已是下线别名，实际由 DeepSeek-V4.1-Flash-1017 按 Flash 价服务。
topic_type: tech
tech_type: ai_coding
subjects: [ai_dev]
content_type: engineering_case
assistance: workbuddy
model: hunyuan-hy
show_assistance: false
review_ready: false
ad_eligible: false
auto_images: false
pv: 0
---

> 适用范围：价格、时段与扣费规则来自 DeepSeek 官方定价页，核对到 2026-11-30。这里算的是公开单价结构下的成本，不含绕过限额、共享账号或获取未授权额度的做法；把任务交给第三方模型前先确认数据边界，密钥、私有源码和个人信息不要随请求发出。

## 一、先给结论

成本的主要变量在 harness 怎么写请求。DeepSeek Flash 空闲时段的缓存命中价是未命中价的五十分之一，输出价又是输入未命中价的四倍；把稳定前缀、批量调度、任务分流和输出约束做对，同样一批调用可以少花一个数量级的钱。

- 官方现行单价（元 / 百万 tokens，空闲时段）：缓存命中输入 0.02、未命中输入 1、输出 4；高峰时段全部翻倍。缓存命中与未命中差 50 倍，是单个杠杆里最大的一个。
- 高峰时段是北京时间周一至周五 9:00–12:00、14:00–18:00（法定节假日除外）；周末与节假日全天按空闲计。批量任务挪出这两个窗口，账单直接减半。
- `deepseek-v4-flash` 已是下线别名，请求由 `DeepSeek-V4.1-Flash-1017` 按 Flash 价提供服务，官方建议改用 `deepseek-flash`。旧名仍能调，但代码和文档该迁了。
- 本机这套 Codex harness 已经把 Flash 设为默认模型，并用 `SubagentStart` hook 把有界的只读子任务交给 `v4_flash_worker`；站内的 `pickScanModel` 按任务复杂度决定是否升到 Pro。
- 省得最彻底的两个动作都不涉及单价：跳过上下文没有变化的调用，以及把「原始材料远大于有用结论」的活交给只读 worker，父 agent 只接收结论。

## 二、事实层

### 2.1 官方价目与规则

DeepSeek 官方定价页（2026-11-30 核对）列出的现行模型与价格如下，单位为元 / 百万 tokens。

| 项目 | Flash 空闲 | Flash 高峰 | Pro 空闲 | Pro 高峰 |
| --- | ---: | ---: | ---: | ---: |
| 输入 · 缓存命中 | 0.02 | 0.04 | 0.15 | 0.30 |
| 输入 · 缓存未命中 | 1 | 2 | 4.5 | 9.0 |
| 输出 | 4 | 8 | 13.5 | 27.0 |

| 项目 | Flash | Pro |
| --- | ---: | ---: |
| 上下文长度 | 1M | 1M |
| 最大输出 | 384K | 384K |
| 并发限制 | 2500 | 500 |
| 图像理解 | 支持 | 不支持 |

模型版本为 `DeepSeek-V4.1-Flash-1017` 与 `DeepSeek-V4-Pro-0813`，两者都支持 JSON Output、Tool Calls、Responses API、Anthropic API、对话前缀续写与 FIM 补全。官方注释写明：模型名请使用 `deepseek-flash`，旧名 `deepseek-v4-flash`、`deepseek-v4-flash-vision-exp` 仍可调用，但对应模型已下线，请求由 V4.1-Flash-1017 提供服务并按 Flash 价格计费。

扣费规则有一条直接影响排期：费用从充值余额或赠送余额中扣减，两者同时存在时**优先扣减赠送余额**。另外，自 2026-11-18 12:00 起，调用模型时触发的服务端搜索与网页抓取，工具调用本身不再单独计费，工具返回的结果拼进上下文后按模型 token 用量计费。独立的 Search / Fetch API 仍按 5 元 / 1,000 次成功请求计价，文件解析与 OCR 为 1.5 元 / 1,000 页。

V4 系列在 2026-04-24 发布时，官方对 Flash 的定性是「参数和激活更小、更快捷经济」，在简单 Agent 任务上与 Pro 旗鼓相当，高难度任务仍有差距。这组判断和后续的价格分级一致：Flash 承担高吞吐的常规步骤，Pro 留给复杂推理、大规模代码修改与独立复审。

### 2.2 本机这套最小 harness

本机 Codex 的配置正好是一个「基础 harness」的可核对样本，四个文件都在这里：

| 文件 | 作用 |
| --- | --- |
| `~/.codex/agents/v4-flash-worker.toml` | 定义子 agent：`model = "deepseek-v4-flash"`、`model_context_window = 1000000`、`sandbox_mode = "read-only"` |
| `~/.codex/hooks.json` | `SubagentStart` 匹配 `^v4_flash_worker$`，触发交接脚本，`additionalContextLimit: 0` |
| `~/.codex/hooks/codex-deepseek-subagent/plaintext_handoff.py` | `stage` / `hook` 两模式，一次性明文交接，默认 TTL 300 秒 |
| `~/.codex/config.toml` | `[model_providers.deepseek]`：`base_url = https://api.deepseek.com`、`wire_api = "responses"`、key 从环境变量取 |

交接脚本的做法很克制：stage 把完整任务写进一个 `pending.json`，hook 在子 agent 启动时把它改名成 `claimed`、读出 `BEGIN PARENT ASSIGNMENT / END PARENT ASSIGNMENT` 之间的契约、注入 `additionalContext` 后删除文件。它只当传输层，不复制父 agent 的历史上下文，也不允许同时挂两个 Flash 任务。hook 自己的注释解释了为什么走明文：provider 内部的协作密文不是可靠的跨 provider 任务载体。

配套的使用规范把任务边界划得很清楚：交给 worker 的应该是「有界、最好只读」的文本、代码、日志、检索、抽取、枚举和高量阅读工作，判据是**原始材料远大于有用结论**；紧耦合推理、有后果的决策、验证和最终集成留在父 agent。一次只交一个自包含的活，`fork_turns="none"`，子 agent 跑的时候不做短轮询，也不在父侧重复算一遍。

### 2.3 站内已有的分层实现

站里不是从零开始。`lib/ai/deepseekKeysCore.js` 把 `deepseek-v4-flash` 写成 `DEEPSEEK_SITE_MODEL`，`resolveDeepSeekModel` 只在调用方显式传 `model` 或 `taskDefaultModel` 时才换模型；同一文件里的 `pickBestKeyRow` 按 `source` 与 `taskType` 给多个 API Key 做绑定匹配，站内六个任务源与三个外部插件源分开记账。`lib/ai/deepseek.js` 默认走 `/chat/completions`，联网检索走 `/responses`，并提供 `disableThinking` 与 `response_format` 开关；每次调用都写一条 task 记录保存 usage。

`scripts/scan-deepseek.mjs` 的 `pickScanModel` 是一段现成的分层规则：安全分诊、出现 high 发现、high + medium 达 3 项、或总发现达 8 项时升到 Pro，其余例行分诊留在 Flash；Flash 在 JSON 输出上失败时由 `scan-analyze` 回退到 Pro。站内 2026-08-03 的自动修复 ROI 试点也写过同一条思路：Flash 负责低成本初筛，Pro 只处理高价值候选、代码修改和独立复审，并用上下文哈希跳过没有新信号的调用。

站内大量内容稿的 frontmatter 直接记着 `model: deepseek-v4-flash`，说明批量内容生成已经跑在 Flash 上。这些是既有实践，成本账可以从它们身上核对，不必重新设计一套路由。

## 三、结构分析：钱花在哪，怎么省

### 3.1 一次请求的成本构成

把官方单价换成一笔可核算的账。假设 1,000 次批量抽取调用，每次输入 10K tokens，其中 8K 是固定的 system prompt、工具定义和文档，2K 是每次变化的问题；每次输出 500 tokens。

| 写法 | 输入计算 | 输出计算 | 合计 |
| --- | --- | --- | ---: |
| A · 前缀未命中 + 高峰 | 10M × 2 元 | 0.5M × 8 元 | 24 元 |
| B · 前缀命中 + 高峰 | 8M × 0.04 + 2M × 2 元 | 0.5M × 8 元 | 8.32 元 |
| C · 前缀命中 + 空闲 | 8M × 0.02 + 2M × 1 元 | 0.5M × 4 元 | 4.16 元 |

[!core]缓存命中与空闲时段叠加，把 24 元压到 4.16 元，约 5.8 倍[/!core]。三档之间没有换模型，也没有改任务，只是请求怎么拼、什么时候发。第三方价格站给过一个同类量级：按低谷价跑 1,000 个 1,000-token 提示词、每个返回 300 token，约 0.33 美元，与官方单价换算后的数量级一致。

输出是三项里最贵的。空闲时段输出 4 元 / 百万 tokens，是输入未命中的四倍、缓存命中的两百倍。让 worker 只回结论与决定性证据、用 `response_format: json_object` 收口、给 `max_tokens` 设上限、非必要时关掉思考模式，省的都是这一档。

### 3.2 分流的位置

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 340" role="img" aria-label="一个最小 harness 的请求分流：父 agent 保留推理、决策、验证与集成，通过一次性明文交接把大材料的只读工作交给 v4_flash_worker，父 agent 只接收结论">
<defs>
<marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
<path d="M2 1L8 5L2 9" fill="none" stroke="#185FA5" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</marker>
</defs>
<text x="24" y="28" font-size="15" font-weight="700" fill="#0C447C">一个最小 harness 的请求分流</text>
<rect x="24" y="56" width="196" height="164" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<text x="122" y="82" text-anchor="middle" font-size="14" font-weight="700" fill="#0C447C">父 agent</text>
<text x="122" y="104" text-anchor="middle" font-size="12" fill="#1F1F1F">主模型 / 决策方</text>
<text x="38" y="132" font-size="12" fill="#1F1F1F">保留紧耦合推理</text>
<text x="38" y="152" font-size="12" fill="#1F1F1F">保留决策与验证</text>
<text x="38" y="172" font-size="12" fill="#1F1F1F">保留最终集成</text>
<text x="38" y="198" font-size="12" fill="#1F1F1F">只接收结论</text>
<line x1="220" y1="138" x2="258" y2="138" stroke="#185FA5" stroke-width="1.5" marker-end="url(#arrow)"/>
<rect x="262" y="56" width="196" height="164" rx="8" fill="#F1F3F5" stroke="#6B7280" stroke-width="0.5"/>
<text x="360" y="82" text-anchor="middle" font-size="14" font-weight="700" fill="#1F2937">一次性交接</text>
<text x="360" y="104" text-anchor="middle" font-size="12" fill="#1F1F1F">SubagentStart hook</text>
<text x="276" y="132" font-size="12" fill="#1F1F1F">明文 stage → hook</text>
<text x="276" y="152" font-size="12" fill="#1F1F1F">TTL 300 秒</text>
<text x="276" y="172" font-size="12" fill="#1F1F1F">消费后即删</text>
<text x="276" y="198" font-size="12" fill="#1F1F1F">不注入继承上下文</text>
<line x1="458" y1="138" x2="496" y2="138" stroke="#185FA5" stroke-width="1.5" marker-end="url(#arrow)"/>
<rect x="500" y="56" width="196" height="164" rx="8" fill="#E8F5E9" stroke="#2E7D32" stroke-width="0.5"/>
<text x="598" y="82" text-anchor="middle" font-size="14" font-weight="700" fill="#1B5E20">v4_flash_worker</text>
<text x="598" y="104" text-anchor="middle" font-size="12" fill="#1F1F1F">deepseek-flash · 只读</text>
<text x="514" y="132" font-size="12" fill="#1F1F1F">读日志 / 抽取 / 枚举</text>
<text x="514" y="152" font-size="12" fill="#1F1F1F">搜索 / 分类 / 摘要</text>
<text x="514" y="172" font-size="12" fill="#1F1F1F">1M 上下文</text>
<text x="514" y="198" font-size="12" fill="#1F1F1F">返回结论 + 证据</text>
<polyline points="598,220 598,262 122,262 122,220" fill="none" stroke="#2E7D32" stroke-width="1.5" marker-end="url(#arrow)"/>
<text x="360" y="252" text-anchor="middle" font-size="12" fill="#1B5E20">只回传结论，原始材料留在 worker 侧</text>
<text x="24" y="304" font-size="13" fill="#1F1F1F">分流条件：原始材料远大于有用结论，任务有界、只读、不需要连续推理。</text>
<text x="24" y="326" font-size="13" fill="#1F1F1F">父 agent 的上下文不被大材料占满，输出 token 压在结论长度上。</text>
</svg>
<figcaption>图 1：一次 Flash 子任务在 harness 里的位置。父 agent 保留判断与验证，交接层只传一份自包含任务契约，worker 承担大材料的读取与抽取；配置来自本机 `~/.codex/hooks.json`、`~/.codex/agents/v4-flash-worker.toml` 与交接脚本。</figcaption>
</figure>

分流同时压两头：worker 侧的输入可以整段复用稳定前缀，输出只写结论；父 agent 侧不必把几万字的日志塞进自己的上下文，后续每一轮都少读一次。`additionalContextLimit: 0` 这条配置很关键，它保证子 agent 拿到的是父 agent 明确交出的那一份任务，而不是把整段历史一起复制过去重算。

### 3.3 按杠杆排序的动作清单

| 优先级 | 动作 | 落点 | 依据 |
| --- | --- | --- | --- |
| 最大 | 稳定前缀：system prompt、工具定义、长文档、few-shot 固定在最前，时间戳、ID、当次问题放最后；多轮追加新轮次，不改写历史 | 请求体拼装 | 命中 0.02 元 vs 未命中 1 元，差 50 倍；DeepSeek 自动做磁盘前缀缓存，无需额外调用 |
| 最大 | 跳过无新信号的调用：上游 SHA + Issue 更新时间 + 已处理指纹做上下文哈希，未变化直接 `model_skipped` | harness 调度层 | 省掉整次调用，比任何单价优化都彻底；站内 ROI 试点已把 `context_changed`、`model_skipped` 写进审计记录 |
| 高 | 批量任务排到空闲时段：12:00–14:00、18:00–次日 9:00、周末与法定节假日全天 | 任务队列 | 高峰价翻倍，挪窗口即减半；交互任务躲不开高峰，可以排队 |
| 高 | 输出收口：结构化 JSON、只回决定性证据与重要保留、`max_tokens` 上限、必要时关思考 | worker 的输出契约 | 输出 4 元 / 百万 tokens，是最贵的一档 |
| 高 | 默认 Flash，实测失败才升 Pro | 模型路由 | Pro 输出价是 Flash 的 3.4 倍；`pickScanModel` 已实现按复杂度升级 |
| 中 | 多 Key 按 `source` / `taskType` 绑定并分源记账 | 密钥层 | 赠送余额优先扣减；账务顺序可管理，但不会凭空产生额度 |
| 中 | 大材料一次喂完，别反复重读 | 上下文管理 | 1M 上下文、384K 输出；前缀稳定时才划算 |
| 中 | 让 Flash 自己调服务端搜索 | 工具层 | 2026-11-18 起工具调用不另计费，返回结果按 token 计入上下文，要控制返回量 |

并发上限 2500 属于吞吐工具，不属于省钱动作：它让同样时间干更多活，也会等比放大总量，排队时要和「跳过空跑」一起用。

## 四、外部研判

**羊毛的边界在明处。** 官方定价页写明赠送余额优先扣减，但没有承诺新账户有固定免费额度；充值余额与 API 按量付费才是常态。App 与网页端的免费对话和 API 是两套账，媒体报道 2026-11-16 起 App 对长对话开始限额（超过 7 天不活跃的长对话不再支持、单次输入上限压缩到约 4 万字、每日对话额度设限），这类调整不进入 API 单价表，却会影响把交互任务挪到网页端的想法。把单价结构用足是成本工程，绕限额、共享账号、找所谓「免费 API Key」都不是。

**数据边界比省钱更早决定能不能做。** 交接脚本把任务以明文暂存在本机用户状态里再发给 DeepSeek，hook 注释和配套规范都写明它是传输兼容层，不是机密通道；`v4_flash_worker` 的规范明确禁止把密钥、私有源码、个人信息和受监管材料交给它，除非站长授权了跨 provider 的数据边界。`sandbox_mode = "read-only"` 再加一层：子 agent 不该改文件、也不该管理其他 agent。

**分层不能降低验收门槛。** Flash 在简单任务上接近 Pro，在高难度任务上有差距，官方发布说明与站内的分层规则口径一致。Flash 的判断只能决定「要不要升到 Pro」，最终的代码修改、独立复审和确定性验证仍要走完整链路。站内 2026-08-03 的 ROI 试点还给出另一条更值钱的观察：模型账单在总成本里占小头，人工审核时间很快超过模型支出；把 24 元压到 4.16 元值得做，但决定项目是否成立的仍是候选准确率与接受率。

**有一处代码该顺手迁掉。** 站内的 `DEEPSEEK_SITE_MODEL`、`v4-flash-worker.toml` 和大量 frontmatter 都还写着 `deepseek-v4-flash`。官方已把 `deepseek-flash` 定为当前模型名，旧名仍能调用但对应模型已下线。改 slug 不影响价格，能让配置与官方口径对齐，也避免哪天旧名被真正停用才被动排查。

## 五、信息来源与持续验证

一手来源（核对到 2026-11-30）：

- [DeepSeek 官方「模型 & 价格」页](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)：单价、峰谷时段、模型版本与别名、并发限制、扣费规则、工具计费调整。
- [DeepSeek-V4 预览版发布说明](https://api-docs.deepseek.com/zh-cn/news/news260424)：2026-04-24，Flash 与 Pro 的能力定位、1M 上下文。
- 本机配置：`~/.codex/hooks.json`、`~/.codex/agents/v4-flash-worker.toml`、`~/.codex/hooks/codex-deepseek-subagent/plaintext_handoff.py`、`~/.codex/config.toml`；配套 skill `use-v4-flash-worker`。
- 站内代码与稿件：`lib/ai/deepseek.js`、`lib/ai/deepseekKeysCore.js`、`scripts/scan-deepseek.mjs`，`research/topics/2026-08-03-deepseek-github-autofix-roi-pilot.md`、`research/topics/2026-06-06-codex-deepseek-via-cc-switch.md`、`research/topics/2026-11-20-agent-harness-benchmark-workbench.md`。

二手来源（仅作交叉核对，不作为定价依据）：

- [deepseek.ai/pricing](https://www.deepseek.ai/pricing)：独立站整理的价格历史与峰谷沿革，标注 2026-11-19 核验。
- [Flatkey：DeepSeek V4 Flash 价格与免费使用](https://flatkey.ai/zh/blog/deepseek-v4-flash-free-access)：低谷 1,000 次调用约 0.33 美元的算例、App 与 API 免费边界。
- [东方财富转载南都报道](https://finance.eastmoney.com/a/202611273941598320.html)：2026-11-27，App / 网页端长对话限额的媒体观察，未见官方条款原文。

持续验证（会改变结论的缺项）：

- 官方是否给 `deepseek-v4-flash` 旧别名设明确的终止调用日期；若停用，站内 slug 迁移从「建议」变成必须项。
- 高峰时段定义、促销折扣与 V4.1-Flash 后续版本是否调整；正式月报应保存当月官方价格快照。
- 2026-11-18 起服务端搜索工具调用免费后，返回内容拼进上下文带来的实测 token 增量；联网任务的真实账单还没测过。
- 自家任务上 Flash 的失败率与升 Pro 比例；这组数字决定「默认 Flash」是否真的比「全程 Pro」划算。
