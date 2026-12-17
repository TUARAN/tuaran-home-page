---
title: ADE 工具全景：从 Warp 造词到 T3 Code、Orca 与开源多 Agent 工作台
category: topics
date: 2026-12-16
time: 18:00
tags: [ADE, Agent Development Environment, T3 Code, Orca, Paseo, Warp, Coding Agent, 开源]
summary: ADE 指 Agent Development Environment 或 Agentic Development Environment，以编程 Agent 的任务为中心，给每个任务隔离的工作副本，集中查看状态、审查 diff 并继续调度。Warp 在 2025 年 6 月用「first Agentic Development Environment」推出 Warp 2.0，此后 JetBrains Air 与一批开源项目跟进；截至 2026 年 12 月，开源侧以 Orca、T3 Code、OpenHands 体量最大，Paseo、Paradev、OpenChamber、Emdash 等在远程、隐私与工单集成上各有取舍。
tldr: ADE 这个词没有标准组织背书：Letta 在 2025 年 1 月用它指调试状态型 Agent 的界面，Warp 在同年 6 月把「Agentic Development Environment」用于多 Agent 编程工作台。开源 ADE 的普遍做法是复用用户已有的 Claude Code、Codex 等 CLI 订阅，用 git worktree 隔离任务，并提供桌面、网页和手机入口。GitHub star 最高的是 Orca（约 18.7 万）、T3 Code（约 10.2 万）与 OpenHands（约 9.6 万）；Vibe Kanban 所属公司于 2026 年 4 月关停，项目转为社区维护。
topic_type: product
subjects: [ai_dev]
content_type: analysis
assistance: opencode
model: deepseek-v4.1-flash
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
---

## 一、先给结论

ADE 是围绕编程 Agent 组织的开发工作台，通常同时管理多个 Agent 会话，给每个任务一份隔离的工作副本，让人集中派活、查看状态、审 diff 和合并结果。Agent 的推理循环由 Claude Code、Codex、OpenCode 这类 harness 负责，ADE 管的是任务、环境和审查。[!good]按公开文档可以核验[/!good]

- **术语有两条来源。** Letta 在 2025 年 1 月 15 日发布 Agent Development Environment（ADE），用于创建、测试和监控有状态 Agent；Warp 在 2025 年 6 月 24 日以「the first Agentic Development Environment」发布 Warp 2.0，成为编程 Agent 工作台这一含义的广泛引用起点。两种全称至今混用，没有标准组织给出正式定义。
- **2026 年已经形成分层。** 开源侧有多 Agent 控制面（Orca、T3 Code、Paseo、Paradev）、平台型产品（OpenHands）、看板或终端型产品（Vibe Kanban、Claude Squad、Emdash Classic）；商业侧有 Warp、JetBrains Air、Conductor，以及自带 Agent 与云端算力的 Amp。
- **体量集中在少数项目。** GitHub API 在 2026 年 12 月 16 日返回：Orca 187,497 star、T3 Code 102,306、OpenHands 95,657；第二梯队是 Vibe Kanban 29,016、Paseo 28,201、Paradev 17,464、OpenChamber 13,773、Claude Squad 8,984、Emdash Classic 6,378。Star 只反映关注度，使用规模还要看安装包下载、npm 周下载与活跃会话。
- **开源 ADE 的共同前提是自带订阅。** T3 Code、Paseo、Paradev、Orca 都直接调用本机已登录的 CLI Agent，不转售模型 token。它们解决的是订阅碎片化、并行任务互相覆盖和手机远程查看三个问题。
- **使用判断：** 同时持有两份以上编程 Agent 订阅、经常并行跑任务，或需要从其他设备查看进度的人，ADE 有明确收益；只用单一厂商的人，官方 Codex、Claude 客户端与 IDE 已覆盖主要流程。选型先核对支持的 Agent、隔离方式、远程入口和许可，再看界面偏好。

## 二、事实层

### 2.1 ADE 的定义与边界

ade.codes 是一个社区维护的索引站，2026 年 12 月 16 日抓取时共收录 69 个工具，其中 25 个归在 ADE 分类，另有终端 Agent、沙箱、Agent SDK 和自主 Agent 等相邻类别。分类边界由目录维护者决定，数量只能用来看生态密度。

各项目对 ADE 的用法接近：以任务与 Agent 会话为中心，每个任务有独立工作副本，人做分发和验收。差别在于工作副本是 git worktree、Docker 容器还是云端虚拟机，以及是否把编辑器、终端、浏览器放在同一个窗口。

| 形态 | 中心对象 | 并行方式 | 人的主要动作 |
|---|---|---|---|
| 带 Agent 的 IDE | 文件与编辑器 | 通常一个 checkout，少数支持多工作区 | 写代码、审 diff |
| 终端 Agent（CLI/TUI） | 单个会话 | 一个终端一个 Agent，worktree 需手动管理 | 在终端内下指令、审批 |
| ADE | 任务与多个 Agent 会话 | 默认每任务独立 worktree 或沙箱 | 派活、切换、审批、审 diff |
| 云端编码 Agent | 远程任务与 PR | 云端沙箱并行 | 建任务、看结果、合并 PR |

几类产品正在重叠：Cursor 的 Agents Window、OpenAI Codex 应用与云端任务、GitHub Copilot 编码 Agent 都采用任务中心的界面；部分 IDE 也加入多 Agent 并行面板。ADE 更接近对产品形态的描述，没有严格的技术门槛。

### 2.2 术语来源与普及时间线

「Agent Development Environment」在 2024 年就出现在 Letta 的产品规划里。Letta 在 2024 年 9 月 23 日的公司公告中写到正在开发 ADE，用于开发、调试和部署有状态 Agent；2025 年 1 月 15 日正式发布时，ADE 是一个可视化界面，用来查看上下文窗口、记忆块、工具调用和状态。它面向构建 Agent 的开发者，与后来运行 Claude Code、Codex 的编程工作台用途不同。

编程 Agent 工作台含义上的广泛引用起点是 Warp。Warp 在 2025 年 6 月 24 日的 Warp 2.0 发布文中自称「the first Agentic Development Environment」，把产品拆成 Code、Agents、Terminal、Drive 四部分，强调多 Agent 状态管理、应用内与系统通知，并批评当时的 AI IDE 与 CLI Agent 只是把 Agent 拴在编辑器或终端里。同一篇文章里的合作方引语又把产品称为「Agent Development Environment」，两种全称从第一天起就混着用。Warp 没有声称这个词由自己发明，第三方考据也只把这篇列为最早可查的用例之一。

| 时间 | 事件 | 与 ADE 的关系 |
|---|---|---|
| 2024-09-23 | Letta 宣布正在开发 Agent Development Environment | 面向有状态 Agent 的开发与调试界面 |
| 2025-01-15 | Letta ADE 上线 | 早于 Warp 半年使用 ADE 缩写，对象不同 |
| 2025-06-14 | Vibe Kanban 仓库创建，同月上线 | 用看板组织并行编程 Agent |
| 2025-06-24 | Warp 2.0 发布，自称 first Agentic Development Environment | 编程 Agent 工作台含义的广泛引用起点 |
| 2025-07-17 | Conductor 发布 | Mac 应用，每个任务独立 worktree，并行运行 Claude Code |
| 2025-08-27 | Zed 发布 Agent Client Protocol（ACP） | 编辑器与第三方 Agent 的开放协议；JetBrains 在 10 月加入共建，12 月在其 IDE 提供 beta 支持 |
| 2026-03-09 | JetBrains Air 公开预览 | 官方称其为 agentic development environment，支持 Codex、Claude Agent、Gemini CLI、Junie 与 ACP |
| 2026-04-10 | bloop 关停，Vibe Kanban 转社区维护 | 托管云服务 30 天后移除，本地工作区继续可用 |
| 2026-12-16 | ade.codes 索引 | 收录 69 个工具，其中 ADE 25 个、已停运 6 个 |

### 2.3 主要开源 ADE 工具

以下许可、star 与仓库描述取自各 GitHub 仓库和 GitHub API，抓取时间为 2026 年 12 月 16 日。Star 是当日快照，会随项目热度变化。

| 项目 | 许可 | Star | 定位与差异 |
|---|---|---:|---|
| [Orca](https://github.com/stablyai/orca) | MIT | 187,497 | Stably AI 开发，官网称「The agent development environment」。桌面、移动端、远程服务器与云端 VM；支持大量 CLI Agent，提供 Bots（从 Slack、Linear、GitHub 派活）、设计模式、内置浏览器与自动化 |
| [T3 Code](https://github.com/pingdotgg/t3code) | MIT | 102,306 | T3 Tools 开发，官方文档称「open-source control plane for coding agents」。桌面、Web、iOS、Android；支持 Claude Code、Codex、Cursor、OpenCode、Grok Build、Antigravity、Kiro、Pi、Muse Code、fx 与任意 ACP Agent；worktree、一键 PR、T3 Connect 远程 |
| [OpenHands](https://github.com/OpenHands/OpenHands) | MIT | 95,657 | 平台型项目，覆盖自主编码 Agent 与工作台形态，默认本地运行，也支持 Docker、虚拟机、自有基础设施与云端 |
| [Vibe Kanban](https://github.com/BloopAI/vibe-kanban) | Apache-2.0 | 29,016 | 看板式多 Agent 工作台；bloop 于 2026-04-10 关停，托管云功能已移除，本地工作区继续可用，项目转社区维护 |
| [Paseo](https://github.com/getpaseo/paseo) | Apache-2.0（README 标注） | 28,201 | 自托管 daemon，桌面、移动端、Web、CLI 共用同一后端；支持常见 CLI Agent；强调无遥测、端到端加密中继；由单人主要维护 |
| [Paradev](https://github.com/ParadevAI/Paradev) | MIT | 17,464 | 原名 Superset，自称 Codex App 与 Conductor 的开源替代。每个任务独立 worktree；支持本地、远程与云工作区；CLI、SDK、MCP 与移动端；部分协作与云功能收费 |
| [OpenChamber](https://github.com/openchamber/openchamber) | MIT | 13,773 | 基于 OpenCode，桌面、Web/PWA、VS Code、移动端与服务器；多模型对照、Session Goals、私有中继 |
| [Claude Squad](https://github.com/smtg-ai/claude-squad) | AGPL-3.0 | 8,984 | 终端 tmux 多会话管理，适合不离开终端的使用方式 |
| [Emdash Classic](https://github.com/generalaction/emdash) | Apache-2.0 | 6,378 | 桌面应用，本地或 SSH 运行；支持 Linear、GitHub、Jira、GitLab 等工单系统派活 |

ade.codes 还收录了 Agent Deck、Parallel Code、Podium、SoloTerm、cmux、super.engineering、Synara 等更小的项目或终端工具，以及 Capy、bb、Droid、OpenCode Desktop 等相邻产品。长尾数量多，维护频率与使用规模差别很大。

### 2.4 商业产品与官方客户端

- **Warp**：2025 年 6 月以 ADE 概念推出 Warp 2.0。到 2026 年 12 月，Warp 官网导航以 Warp Factories、Warp Terminal、Agent CLI 为主，文章与产品口径转向 software factory，ADE 一词主要留在早期发布文与旧描述中。
- **JetBrains Air**：2026 年 3 月 9 日公开预览，支持 Codex、Claude Agent、Gemini CLI、Junie 以及 ACP 扩展；用 Docker 与 git worktree 隔离并行任务，定位为补充现有 IDE。首发仅 macOS，air.dev 当前已列出 Windows 下载入口。
- **Conductor**：2025 年 7 月 17 日发布，闭源 Mac 应用，为每个任务创建独立 worktree，集中查看多个 Claude Code、Codex、Cursor 等 Agent 的状态并审 diff、开 PR。
- **Amp**：自带 Agent 与云端 Orb 机器，按用量或套餐收费。它更接近自有 Agent 平台，不承担调度任意第三方 CLI 的通用外壳角色。
- **模型厂官方客户端**：OpenAI Codex 应用与云端任务、Anthropic Claude 桌面端、GitHub Copilot 编码 Agent、Cursor 的 Agents Window、Google Jules 与 Antigravity 都在做任务中心的多 Agent 界面。它们很少使用 ADE 自称，但覆盖的正是同一段工作流。

## 三、结构分析

### 3.1 为什么在 2025 至 2026 年集中出现

三个条件同时具备后，ADE 才有实用价值。

第一，编程 Agent 的单次任务时间从分钟级拉长到小时级，同时跑多个任务才能填满等待时间。Warp 在发布文中把 Agent 任务描述为从很短到持续数分钟甚至数小时，并给出多 Agent 管理界面和通知；Vibe Kanban 的关停公告也把软件开发瓶颈归到规划与审查，理由是 Agent 可以并行执行，人的注意力和审查能力跟不上。

第二，用户开始同时持有多个厂商的订阅。Claude Code、Codex、Gemini CLI、OpenCode、Cursor Agent 各有登录与配置，原生界面互不相通。T3 Code 文档说明自己不转售 token，由本机已登录的 Agent 直接连模型厂商；Paseo、Paradev、Orca 的说明同样强调沿用用户已有订阅和 API key。控制面只做调度，不押注单一模型。

第三，隔离与互操作的成本下降。git worktree 是现成机制，把每个任务放到独立分支和目录，避免多个 Agent 改同一份工作区；ACP 从 2025 年 8 月开始提供编辑器与 Agent 的开放协议，JetBrains、Zed 与多家 Agent 接入，降低了新界面兼容多家 CLI 的工作量。不过 ACP 主要解决编辑器与 Agent 的通信，很多 ADE 仍通过 CLI 适配层支持各家 Agent。

### 3.2 三条产品路线

| 路线 | 代表 | 运行方式 | 主要收入来源 |
|---|---|---|---|
| 多 CLI 控制面 | T3 Code、Orca、Paseo、Paradev | 驱动本机或远程机器上已安装的 CLI Agent，每个任务独立 worktree，提供桌面、Web、移动端 | 软件开源；远程访问、云工作区、团队功能或企业版收费 |
| 看板与工单派活 | Vibe Kanban、Emdash Classic、Paradev | 从看板卡片或 Linear、GitHub、Jira 工单启动 Agent，按任务跟踪状态和 PR | 开源；企业集成、云托管或付费套餐 |
| 自有 Agent 平台 | OpenHands、Warp、Amp | 自带 Agent 或云端执行环境，部分也接入第三方 Agent | 模型用量、云端算力、订阅与企业授权 |

三条路线互相渗透。T3 Code、Orca 都在加入自动化和工单入口；Paradev、Paseo 提供云工作区；OpenHands 也支持调用其他 CLI Agent。开源项目采用「本地免费 + 云与团队功能付费」的模式，与厂商官方客户端按订阅收费的模式重叠。

### 3.3 体量、使用量与商业可持续性

Star 高度集中在头部。Orca、T3 Code、OpenHands 三个项目都超过 9 万 star，之后直接掉到 3 万以下。Star 增长快也容易夸大实际使用规模。此前对 T3 Code 的统计显示，其 2026 年 11 月 npm 周下载约 3.8 万，同期 Codex CLI 约 2,800 万、Claude Code 约 1,700 万；桌面安装包与 npm 下载还不能相加当作独立用户数。ADE 是底层 CLI 之上的控制层，用户规模比底层 Agent 小一到两个数量级。([T3 Code 用量、口碑与同类产品](/articles/research/topics/t3-code-adoption-market-landscape))

商业可持续性是更直接的风险。Vibe Kanban 关停公告写明，绝大多数用户是免费用户，公司找不到愿意继续投入的商业模式，随后关闭托管服务并把项目交给社区。其他开源 ADE 的路径类似：本地核心免费，云工作区、远程访问、自动化与团队权限进入付费档。Paradev 的 Pro、Team、Ultra 与 Orca 的云端 VM、T3 Code 的 T3 Connect 都属于这类尝试；能否覆盖研发与基础设施成本，目前没有公开收入数据。

信任与权限是另一类风险。worktree 只隔离文件，不隔离进程权限、凭据和网络。2026 年 11 月 T3 Code 的遥测默认值、哈希后的账号标识与界面内关闭开关引发争议，相关 issue 与承诺变化仍有公开记录。([T3 Code 争议复盘](/articles/research/topics/t3-code-controversy-open-source-influencers)) 选择 ADE 时需要按普通终端 Agent 的权限标准审查它，尤其注意远程访问开关、配对令牌权限与遥测设置。

### 3.4 术语为什么长期不统一

ADE 没有标准组织维护，至少存在三种用法：Letta 指构建和调试状态型 Agent 的可视化环境；Warp、JetBrains、Orca 等指以编程 Agent 任务为中心的工作台；更早的软件工程文献里 ADE 还可指 application development environment。编程 Agent 语境内部又有 Agent Development Environment 与 Agentic Development Environment 两种全称，厂商各取其一。

厂商是否使用这个词也不一致。T3 Code 的文档把自己称为「open-source control plane for coding agents」，ade.codes 将其归入 ADE；Warp 造出流行说法后，在 2026 年把官网重心移向 software factory；OpenAI、Anthropic、Google 的官方客户端采用任务中心设计，却避免用 ADE 做产品名。对读者而言，ADE 适合当作检索和比较品类的关键词，不宜当成有统一功能清单或认证的技术标准。

## 四、外部研判

ADE 品类会向两端收敛：一端是模型厂、IDE 厂商把多任务、隔离和审查直接做进官方客户端，例如 Codex 应用、Claude 桌面端、JetBrains Air、GitHub Copilot 与 Cursor；另一端是面向多订阅用户的开源控制面，靠支持多家 Agent、远程运行和隐私自托管维持差异。如果官方客户端开始跨厂商调度别家 CLI，第三方 ADE 的空间会被压缩；官方维持各自封闭，T3 Code、Orca、Paseo、Paradev 这类中立控制面就有持续需求。

短期可观察的信号有四个：T3 Code、Orca、Paseo 的下载与发布节奏能否在遥测争议和安全审计后维持；模型厂客户端是否加入对其他 Agent 的支持；ACP 能否成为普遍接口，降低适配成本也降低切换成本；开源项目能否在免费本地版之外找到付费转化。Vibe Kanban 的先例说明，用户量增长和商业成立可以分开发生。

| 使用场景 | 优先看 | 理由 |
|---|---|---|
| 同时持有 Claude Code、Codex、OpenCode 等订阅，本机或远程并行 | T3 Code、Orca、Paseo | 沿用已有订阅，统一状态、worktree 与 diff 审查 |
| 团队从 Linear、GitHub、Slack 派活，需要云端或远程工作区 | Orca、Paradev、Emdash Classic | 工单集成、远程访问、自动化与团队套餐 |
| 经常用手机查看进度、回复 Agent 提问 | T3 Code、Orca、Paseo | 原生 iOS/Android 客户端与推送通知 |
| 只在终端工作，想要轻量多会话 | Claude Squad、Agent Deck | 不引入完整工作台，学习成本低 |
| 只用单一厂商的模型与订阅 | 对应官方客户端或 IDE | 减少一层依赖、权限与更新风险 |

## 五、信息来源与持续验证

资料与数据截至 2026 年 12 月 16 日。

- [Warp 2.0 发布文：Introducing Warp 2.0: the Agentic Development Environment](https://warp.dev/blog/reimagining-coding-agentic-development-environment)，2025-06-24（自称 first Agentic Development Environment，含四部分能力与合作方引语）
- [Letta：Introducing the Agent Development Environment](https://www.letta.com/blog/introducing-the-agent-development-environment)，2025-01-15；[Letta 公司公告](https://www.letta.com/blog/announcing-letta)，2024-09-23；[Letta ADE 文档](https://docs.letta.com/guides/ade)
- [JetBrains Air 公开预览公告](https://blog.jetbrains.com/air/2026/03/air-launches-as-public-preview-a-new-wave-of-dev-tooling-built-on-26-years-of-experience)，2026-03-09；[air.dev](https://air.dev/)
- [Zed：Bring Your Own Agent to Zed（ACP 发布）](https://zed.dev/blog/bring-your-own-agent-to-zed)，2025-08-27；[JetBrains × Zed：Open Interoperability for AI Coding Agents](https://blog.jetbrains.com/ai/2025/10/jetbrains-zed-open-interoperability-for-ai-coding-agents-in-your-ide)，2025-10-06
- [T3 Code 文档](https://t3.codes/docs) 与 [pingdotgg/t3code](https://github.com/pingdotgg/t3code)
- [Orca 官网](https://orca.dev/) 与 [stablyai/orca](https://github.com/stablyai/orca)
- [Paseo README](https://github.com/getpaseo/paseo)；[Paradev README](https://github.com/ParadevAI/Paradev)；[OpenChamber README](https://github.com/openchamber/openchamber)；[OpenHands](https://github.com/OpenHands/OpenHands)；[Emdash Classic](https://github.com/generalaction/emdash)；[Claude Squad](https://github.com/smtg-ai/claude-squad)
- [Vibe Kanban 关停公告：Goodbye bloop](https://vibekanban.com/blog/shutdown)，2026-04-10；[BloopAI/vibe-kanban](https://github.com/BloopAI/vibe-kanban)
- [Conductor 发布帖（Charlie Holtz）](https://x.com/charlieholtz/status/1945870105109246401)，2025-07-17；[Conductor 官网](https://www.conductor.build/)
- [ade.codes：AI Agent Environments](https://www.ade.codes/)，2026-12-16 抓取
- Star、fork 与许可数据：GitHub API `repos/<owner>/<repo>`，2026-12-16 抓取
- 站内前作：[T3 Code 争议复盘](/articles/research/topics/t3-code-controversy-open-source-influencers)、[T3 Code 用量、口碑与同类产品](/articles/research/topics/t3-code-adoption-market-landscape)

持续验证：

- GitHub star 与发布节奏：以上数字为 2026 年 12 月 16 日单日快照，不能代表持续增长或下滑。
- 模型厂官方客户端是否开放跨厂商 Agent 调度，这会直接决定第三方 ADE 的生存空间。
- JetBrains Air 是否持续使用 agentic development environment 标签，以及其 Windows、Linux 与云执行功能的实际交付情况。
- Vibe Kanban 社区版后续维护状况与安全发布频率；项目虽转为社区维护，长期维护者是否稳定仍待观察。
- ade.codes 的收录口径与更新频率由其维护者决定，数量变化不一定对应真实产品增减。
