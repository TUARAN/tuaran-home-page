---
title: 构建始终在线智能体
category: topics
date: 2026-12-14
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Anthropic, Claude, 始终在线智能体, agentic AI, 智能体架构, 事件收件箱, 记忆, 权限, Managed Agents]
summary: Anthropic 说明始终在线智能体如何跨多次会话维持状态、主动行动，以及围绕智能体循环搭建的五类核心组件：事件收件箱、定时器、记忆、权限与发件箱。文章对比自建 Messages API / Agent SDK 与 Claude Managed Agents（测试版），并讨论单智能体与多智能体选型。
tldr: 始终在线智能体由多次短运行与长休眠交替构成；每次运行处理收件箱事件、在会话中执行、写回记忆并发往发件箱。收件箱用持久队列避免丢事件与并发冲突；定时器触发跟进与周期任务；记忆只存无法再次查询的信息；权限侧侧重无人值守下的凭证代理、auto mode 与 deferred tool calls；发件箱用于异步交付结果。最新模型判断更稳、长程任务成本显著下降，使这类架构更可行。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

过去几个月，始终在线智能体再度受到关注。

始终在线智能体有状态、能主动行动：它们跨会话管理上下文，并在没有直接监督的情况下采取行动。底层仍运行与其他智能体相同的核心循环。

### 什么是 agentic AI 架构？

Agentic AI 架构是围绕模型智能体循环的系统设计：决定智能体何时运行、能使用什么、记住什么、被允许做什么，以及工作如何触达用户。

差别在于外围架构。它由一些原语构成，用来控制智能体何时唤醒、运行之间留下什么、工作如何到达用户。

这轮回归很大程度上得益于最近的模型进展，让始终在线智能体更现实、也更容易真正跑起来。第一，最新模型判断更好：更可靠地理解用户意图，也更清楚何时该跟进。第二，智能正在变便宜，长程任务受益最大。例如，在某个长程编码基准上，Opus 5.5 每解决一题的成本比 Opus 5 低 78%，而典型工作负载只低 40%。

客户开始问我们，怎样把这类体验接进自己的产品。有的公司想让现有智能体更主动，有的则从底层新建。

这篇文章拆解始终在线智能体背后的原语，并说明它们如何拼装在一起。

## 始终在线智能体背后的循环

始终在线智能体以「短运行 + 长休眠」不断重复。始终在线智能体并不是真的一直开着，这只是用户体验上的描述。

每一段工作叫一次 run：智能体收到事件、完成任务，然后保存发生了什么的记录。run 发生在 session 里，session 是消息与 tool call 的实录。run 结束后，智能体回到休眠，循环无限继续。

![始终在线智能体由短运行与长休眠交替构成的循环示意](/research-media/2026-12-14-anthropic-building-always-on-agents/01-always-on-cycle.gif)

## 核心原语

始终在线智能体的外围架构有五类核心原语：事件收件箱（event inbox）、定时器（timers）、记忆（memory）、权限（permissions）、发件箱（outbox）。

### 搭建方式

可以用 Messages API 或 Agent SDK 自行实现，也可以使用 Claude Managed Agents（测试版）跑循环并接入托管的调度、记忆与权限组件。

前者灵活度最高，但也意味着你对智能体基础设施负最大责任。后者能加快搭建，但仍可能需要自己实现部分组件。下文按自建假设展开；文末再说明 Claude Managed Agents 的做法。

逐个看这五类组件。

### 事件收件箱

事件收件箱是一份持久列表，所有事件源都往里面写，这样单个 worker 就能启动 run，且不会丢事件或重复处理。

多数 AI 智能体只在用户发消息时运行。始终在线智能体却可以由多种事件触发，包括 webhook、定时任务和后台作业。

一种常见诱惑是让每个事件源直接调用智能体，但这有几种失效模式：例如两个事件同时到达会启动互相竞争的 run，崩溃则可能整件事件丢失。

事件收件箱就是用来解决这个问题的。各事件源不向智能体直连，而是把事件写入收件箱，由 worker 取出。

最简形态包含三部分：

- 持久事件列表，通常是数据库表；
- handler，通常是 HTTP 端点，负责把事件写入列表；
- worker，通常是后台服务，从列表读取。

收件箱应跟踪每个事件的状态，并可根据事件源的唯一标识去重。关系型数据库很适合做收件箱：每个事件追加为一行。建议先从「每个用户一个收件箱」起步，需要更高并行时再拆分。

新事件到达时，handler 写入收件箱并唤醒 worker。worker 读取所有待处理项并启动 run。延续先前工作的事件（例如用户回复）会恢复已有 session，其余则开新 session。

之后 worker 把事件交给智能体循环，等待 run 结束，再把对应事件标为完成。实现细节容易变复杂，几条实践如下：

- handler 应尽快确认事件。部分来源（如 webhook 提供方）会把慢响应当成失败。handler 仍可做轻量检查，但更重的校验（例如 prompt injection 检查）应放在 run 里。
- 收件箱应是事实来源。worker 被唤醒时应先从收件箱拉最新事件。这样 worker 在 run 中途挂掉时，新 worker 可以拿同一事件重试。
- 同一收件箱同一时刻只应有一个活跃 worker，避免两次 run 重复劳动或互相覆盖。run 进行中出现新事件时，可以推到下次 run、并入当前 run，或中断并重启。
- worker 应把待处理事件批在一起。例如用户连发几条消息，可合并成一次 run，让智能体只回复一次。

![事件收件箱：各事件源写入持久队列，由 worker 批量取出并启动 run](/research-media/2026-12-14-anthropic-building-always-on-agents/02-event-inbox.png)

### 定时器

与事件收件箱配合，定时器让始终在线智能体可以主动行动。定时器大致分两类：跟进（follow-up）与计划（schedule）。跟进是智能体为自己设的截止时间，例如检查对方是否回复。计划则是已知节奏的重复任务，例如每日简报。

定时器放在单独的持久存储里，通常是另一张表，与收件箱分开。收件箱只应放「已经可以开工」的事件。跟进与计划可以共用相近 schema，但计划还要记录重复规则。

定时器不会自己发起 run。scheduler（通常是后台服务）按固定间隔轮询存储，触发到期项。每一轮 scheduler：

1. 扫描存储，找出到期定时器；
2. 按类型更新每条定时器：
   - 跟进应标为已完成；
   - 计划应把到期时间更新为下一次；
3. 向收件箱追加事件并唤醒 worker。

scheduler 可以自建，也可以用持久执行引擎（durable execution engine）。

![定时器：跟进与计划到期后由 scheduler 写入收件箱](/research-media/2026-12-14-anthropic-building-always-on-agents/03-timers.png)

### 记忆

始终在线智能体跨许多彼此断开的 run 工作，靠记忆维持连续性。

与事件收件箱、定时器类似，记忆也应有独立存储。在我们的产品里，例如 Claude Code 的 auto memory 与 Messages API 的 memory tool，实现为一套文件目录。对始终在线智能体，目录应映射到持久存储，通常是数据库或对象存储，这样记忆能比 worker 活得更久。

经验法则是：记忆只放智能体无法再次查到的内容。若信息已在别的系统里（例如 issue tracker），应存指针而不是全文。始终在线智能体宜存的记忆类型如下：

- **用户指令（user instructions）**：用户关于智能体行为的说明应单独成文件，并在每次 run 开头加载。用户未必总在旁边指挥，指令必须在 run 之间延续。
- **用户笔记（user notes）**：智能体应记下对用户的了解，例如角色、偏好、用户做过的纠正。起初可以单文件，笔记变多后拆成多个小文件；后者情形下每次 run 开头只加载索引，需要细节时再把单文件拉进上下文。
- **过往消息（past messages）**：智能体应记录已经对用户说过什么，避免重复。可以单独文件在每次 run 开头加载，也可以由 worker 加载最近几条发给用户的消息。
- **任务进度（task progress）**：每个进行中的任务应有一份进度文件，写清已完成与未完成。新 run 可读该文件，从上次停下的地方继续。与用户笔记类似，run 开头通常只加载索引，需要时再读单文件。

下图是一种示例布局。

![记忆目录示例：用户指令、笔记、消息与任务进度分文件存放](/research-media/2026-12-14-anthropic-building-always-on-agents/04-memory.png)

上文说的是 run 过程中写入的记忆。还可以加入「做梦」（dreaming）：回顾过往 session，整理记忆。做梦可以替换过时条目，并发现只有跨很多 run 才显现的模式。想深入了解，可参考我们关于智能体记忆的文章。

#### 上下文窗口之内

开工前，智能体加载 system prompt、工具定义与记忆文件。这段初始上下文「开销」会进入每一次 run，因此建议保持精简，并用 prompt caching 降低成本。

新 session 只带上这段开销，以及触发本次 run 的事件。已有 session 则会带回更早 run 的消息与 tool call。

若 session 过长，可以压缩较早消息或开新 session。两种方式都会丢细节，因此需要长期保留的内容应沿途写入记忆。

![每次 run 加载的上下文开销：system prompt、工具与记忆文件](/research-media/2026-12-14-anthropic-building-always-on-agents/05-memory-context-window.gif)

### 权限

权限是始终在线智能体风险最集中的地方。一次 run 握着用户权限，且按设计无人看守。每次 tool call，智能体都要决定自行继续、拦截，还是等待批准。

权限组件与其他智能体相同：

- **凭证存储（credential store）**：始终在线智能体常要敏感凭证（密码、访问令牌）才有用。推荐模式是在智能体环境外设代理，给外出请求补上凭证：智能体发出无凭证请求，代理注入真实凭证再转发。
- **auto mode**：始终在线智能体应能在缺少持续用户输入时工作。我们在 Claude Code 的 auto mode 已处理过同类问题：用分类器审视高风险操作，拦下判为危险的调用，让 Claude 换更安全的做法。但对最关键决策，仍需要用户审查。
- **deferred tool calls**：在 Claude Code 里，hook 可以把一次 tool call 延后，等待用户补充输入。始终在线智能体同样需要澄清或批准才能执行部分动作。调用被延后时，run 结束，session 在 tool call 半途保存；请求展示给用户（例如通过 MCP Apps 做的交互卡片），回答作为收件箱事件返回。该事件启动新 run，在带上用户输入后恢复已保存的 session。deferred 调用等待期间，worker 可以处理其他事件，智能体不会被卡住。

### 发件箱

发件箱存放始终在线智能体已完成、待送达的工作，让用户看到结果，而不是每一步的实时流。

多数 AI 智能体在生成时就把响应流式推给用户，用户可以跟着看 Claude 推理、调工具、写答案。

始终在线智能体则主要在后台工作。用户看到的是结果和少量说明，而不是完整的逐步拆解。

一次 run 可能三种结局：

- 智能体向发件箱发送消息；
- 智能体判断无需发送；
- 智能体用 deferred tool call 请求许可或补充输入。

多数始终在线智能体用「发送」工具直接把消息交给用户即可。只有当你想控制发送节奏，或希望出错后能恢复时，才需要正式发件箱。

发件箱是待发消息的另一张表，与事件收件箱类似；还有 dispatcher（通常是后台服务），对应 worker。dispatcher 读取待发消息，决定投递哪些，再发给用户。deferred tool call 的请求可以走发件箱，也可以直接在界面展示。

除投递外，还要调节智能体发送多少消息。发太多会变吵，发太少又会漏掉用户该知道的事。建议做 eval 找平衡；实践中更适合先安静，再随时间赢得更多注意力。

![发件箱：run 结束后由 dispatcher 向用户投递消息](/research-media/2026-12-14-anthropic-building-always-on-agents/06-outbox.png)

| 原语 | 作用 | 存放位置 | 执行方 |
| --- | --- | --- | --- |
| 事件收件箱 | 存放可以启动 run 的事件 | 持久列表，通常是数据库表 | 由 worker 读取 |
| 定时器 | 存放跟进与计划，直到到期 | 与收件箱分开存储 | 由 scheduler 轮询 |
| 记忆 | 跨 run 携带无法再次查询的信息 | 持久存储上的文件目录 | run 过程中由智能体使用 |
| 权限 | 决定每次 tool call 继续、拦截或等待批准 | 凭证代理、auto mode 分类器、deferred tool calls | 在 run 中生效 |
| 发件箱 | 存放待发消息直至投递 | 数据库表 | 由 dispatcher 投递 |

## 如何拼装在一起

自建时，五类原语的关系如下：

![五类原语在一次 run 中的协作关系](/research-media/2026-12-14-anthropic-building-always-on-agents/07-architecture-cycle.gif)

每次 run 都始于收件箱事件，无论是用户消息、webhook 还是定时器。worker 取到事件后启动 run，在新 session 或已有 session 中唤醒智能体。智能体读取记忆获得基线，在权限范围内行动，再把新学到的东西写回记忆。run 结束后，智能体向发件箱推一行，dispatcher 把消息交给用户。

这些环节构成一个循环。一次 run 可以设定时器，稍后再次唤醒智能体；用户回复消息时，回答又作为事件回到收件箱。每次 run 很短，循环却可以一直转下去，于是智能体显得「始终在线」。

### 用 Claude Managed Agents 做始终在线智能体

Claude Managed Agents 有助于解决始终在线智能体里最难的几块：记忆、可靠性与安全。

**记忆**

若使用 Claude Managed Agents，记忆存储由 Anthropic 托管（自托管时则在你自己的环境）。你创建 store、写入指令类文件，并挂到智能体的 session。

Claude Managed Agents 能在每次 run 间同步记忆并版本化变更。store 也可设为只读，这在智能体处理外部内容时很重要。Dreaming 在研究预览中同样可用。

**有状态**

Claude Managed Agents 把「脑」和「手」拆开：harness、沙箱与 session 日志分离。沙箱失败时 harness 可再开一个；harness 失败时，新 harness 可从日志里最后一个事件恢复。

**安全**

权限与安全基础设施是 Claude Managed Agents 最能省时间、省复杂度的地方：凭证由 vault 管，permission policy 可检查危险动作并允许 deferred tool calls。

**定时器与 client host**

周期计划可用 scheduled deployment 作为 schedule timer，直接开 session 而不经收件箱。跟进定时器、收件箱，以及如果需要的发件箱，仍按上文自建。

![Claude Managed Agents 托管循环与部分组件时的架构示意](/research-media/2026-12-14-anthropic-building-always-on-agents/08-managed-agents.gif)

入门可参考如何用 Claude Managed Agents 构建 scheduled agent。

### 单智能体还是多智能体：始终在线智能体需要哪种架构？

多数智能体应从单智能体起步，只有任务足够宽泛、值得额外 token 时，才把活拆给多个智能体。更多细节见 Building agents: When to fold subagents into your main agent loop。

## 致谢

作者 William Hu。感谢 Rodrigo Olivares 与 Michael Segner 的贡献。

## 来源

- 来源：转译自 Anthropic 的 [Building always-on agents](https://claude.com/resources/articles/building-always-on-agents)，发表于 claude.com。非站内原创。
- 正文 8 张示意图（含 GIF）来自原文页面，已存于本站 `/research-media/2026-12-14-anthropic-building-always-on-agents/`。产品名、API 名、字段名与链接保持原文；页脚相关文章列表未译入。
- 资料截至 2026-12-14。英文正文、图示或托管产品能力若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。