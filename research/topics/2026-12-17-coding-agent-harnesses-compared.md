---
title: Claude Code、Codex、OpenCode、WorkBuddy：四套编码 harness 的差异与 T3 Code 路由方式
category: topics
date: 2026-12-17
time: 11:30
tags: [harness, Claude Code, Codex, OpenCode, WorkBuddy, T3 Code, 模型路由, t3-orchestrator, OpenRouter, 智能体]
summary: 四个工具在 T3 Code 里对应四套 harness：Claude Code、Codex、OpenCode、WorkBuddy。它们在模型渠道、指令文件、沙箱权限、扩展机制和产品定位上差别很大；在 T3 Code 里手动切 provider 就是切 harness，而 t3-orchestrator 等路由工具按任务同时切 provider/harness、模型与 effort，主线程仍需手动选，额度耗尽时的自动切换仍属实验性能力。
tldr: Claude Code 功能最深、偏 Claude 订阅；Codex 默认 OS 沙箱最严、Apache-2.0；OpenCode 开源且支持 75+ 模型与本地模型，权限靠规则而非系统沙箱；WorkBuddy 是腾讯办公工作台，经 ACP 接入 T3，重办公轻大型代码库重构。T3 Code 生态里没有上千 star 的专用自动路由工具，t3-orchestrator 只能按角色切子任务的 provider、模型和 effort，主线程与 WorkBuddy 仍需手动处理。
topic_type: tech
tech_type: ai_coding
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

在 T3 Code 里切换的 Claude Code、Codex、OpenCode、WorkBuddy，对应的是四套不同的 **harness**（智能体运行框架）。harness 决定系统提示、工具列表、权限模式、会话存储、扩展方式和可接的模型渠道；模型只负责推理。同一只模型放进不同 harness，行为会明显不同。

- **Claude Code：** Anthropic 的闭源 Agent，功能面最宽，计划模式、子 Agent、hooks、skills、MCP、Agent SDK 与多端支持齐全；以 Claude 订阅或 API 为主，也可经第三方 provider 接入。权限模式细致，Bash 沙箱需要手动开启。
- **Codex：** OpenAI 的 Apache-2.0 开源 CLI，默认启用操作系统级沙箱（macOS Seatbelt、Linux/WSL2 bubblewrap 等）并配合审批策略，安全默认最严；主要绑定 ChatGPT 账号或 OpenAI API，支持自定义 provider 与本地模型。
- **OpenCode：** Anomaly 维护的 MIT 开源项目，本地 HTTP 服务 + 客户端架构，支持 75+ provider 与本地模型；权限靠 allow/ask/deny 规则，没有内置 OS 级沙箱，适合自带模型、自托管和深度定制。
- **WorkBuddy：** 腾讯的闭源桌面 AI 工作台，定位是办公与轻开发；支持微信/QQ 登录、国内模型、Office 文档、连接器与技能；在 T3 Code 里通过 ACP Registry 接入，大型代码库重构能力弱于前三者。
- **T3 Code 里的切换关系：** 手动换 provider（Codex / Claude / OpenCode / WorkBuddy）就是换 harness，同时换工具、技能、权限与账号；在同一个 provider 内换模型则 harness 不变。T3 会做上下文交接，但不会把旧 harness 的 skills 和工具带过去。
- **路由工具现状：** T3 Code 生态的路由项目都很新（`t3-orchestrator` 0 star、`t3-autopilot` 3 star、`task-router` 0 star、`route-task` 所在仓库 37 star）；`t3-orchestrator` 能给子任务同时切 provider/harness、模型和 effort，但不支持 WorkBuddy，且需要显式触发。上千 star 的工具都在网关或配置切换层（CC Switch、CCR、Weave Router、OpenRouter Auto Code 等），其中多数走 API 计费或仍需手动选 provider，不能直接接管 T3 的订阅式多 harness 会话。

## 二、harness、模型、ADE 与网关各在哪一层

T3 Code 是 ADE（智能体开发环境）控制台，负责线程、worktree、PR、远程和模型选择；它启动的是各家的 harness；harness 再调用模型。结构可以写成：

```text
T3 Code（ADE 控制台）
  └─ harness：Claude Code / Codex / OpenCode / WorkBuddy
        └─ 模型：Claude / GPT / DeepSeek / GLM / Hunyuan / MiniMax 等
```

有些部署会在 harness 与模型之间再加一层网关，例如 OpenRouter、CC Switch 的本地路由、Claude Code Router（CCR）或 Weave Router。网关能改模型选择、做格式转换和故障切换，但 T3 Code 只认识 provider 实例，不认识网关背后的模型池。

| 层 | 管什么 | 在 T3 Code 里的表现 |
|---|---|---|
| ADE | 任务、线程、worktree、PR、审批、远程 | T3 Code 本身 |
| harness | 提示、工具、权限、会话、skills、hooks、子代理 | 模型选择器里的 provider 实例：Codex、Claude、OpenCode、WorkBuddy 等 |
| 模型 | 推理与生成 | provider 下的具体 model 和 effort |
| 网关/路由 | 请求转给哪个 provider 或模型、fallback 与计费 | 通常配置在某个 harness 内部，T3 界面上不直接显示 |

手动切换时，T3 模型选择器同时包含“provider 实例”和“模型”两层。选 Codex provider 里的 GPT-6.3 Astra 是 Codex harness；选 Claude provider 里的 Claude Opus 5.5 是 Claude Code harness；选 OpenCode provider 里的 DeepSeek V4.1 Flash 是 OpenCode harness；选 WorkBuddy 则是 WorkBuddy 的 ACP harness。同一个 OpenCode provider 里切不同模型，harness 保持不变。

## 三、四套 harness 的来历与产品形态

### 3.1 Claude Code

Anthropic 在 2025 年推出的终端编码 Agent，现在覆盖终端 CLI、VS Code、JetBrains、桌面应用、网页和移动端。[官方 Overview](https://code.claude.com/docs/en/overview)把 Claude Code 定义为读取代码库、编辑文件、执行命令并接入开发工具的 agentic coding tool。GitHub 仓库 [anthropics/claude-code](https://github.com/anthropics/claude-code) 在 2026 年 12 月 17 日约有 15.9 万 star，许可证一栏显示无开源许可，产品本身是闭源的。

- **模型：** 主要使用 Claude 订阅或 Anthropic Console；终端 CLI、VS Code、JetBrains 也支持第三方 provider（Bedrock、Google Cloud、Microsoft Foundry 或兼容网关）。
- **指令与扩展：** 以 `CLAUDE.md` 为主，可读取 `AGENTS.md` 作为替代；支持 auto memory、skills、hooks、MCP、子 Agent、后台 Agent、插件和 Agent SDK。
- **权限与沙箱：** 权限模式包括 `default`（Manual）、`acceptEdits`、`plan`、`auto`、`dontAsk`、`bypassPermissions`；新版本交互式终端默认启动在 auto 模式。Bash 沙箱在 macOS、Linux、WSL2 可用，但**默认关闭**，需要运行 `/sandbox` 开启；官方明确说明 Bash 沙箱不构成安全边界，真正隔离仍需容器或虚拟机。[权限模式](https://code.claude.com/docs/en/permission-modes)、[Bash 沙箱](https://code.claude.com/docs/en/sandboxing)
- **形态特点：** 多端同步、云端任务、定时任务、后台 Agent、Remote Control、Agent SDK 等能力在四者中最完整；代价是订阅额度消耗快，重度使用成本高。
- **在 T3 Code 里：** 对应 Claude provider，技能从 `~/.claude/skills` 加载；`t3-smart-router`（T3智能路由）已安装在该目录。

### 3.2 Codex

OpenAI 的 Codex 包含终端 CLI（[openai/codex](https://github.com/openai/codex)）、IDE 扩展、桌面应用 `codex app` 和云端 Codex Web。CLI 仓库采用 Apache-2.0 许可，2026 年 12 月 17 日约有 13.9 万 star。

- **模型与账号：** 通过“Sign in with ChatGPT”使用 Plus、Pro、Business、Edu、Enterprise 等计划，也支持 OpenAI API key；CLI 配置中还支持兼容自定义 provider 和本地模型（`--oss` 等，属命令行能力）。
- **指令与扩展：** 原生读取 `AGENTS.md`；官方提供 skills、MCP、子代理/插件、生命周期 hooks、自定义 provider 配置；本地代码在用户机器上运行。
- **权限与沙箱：** 默认启用操作系统沙箱：macOS 使用 Seatbelt，Linux/WSL2 使用 bubblewrap/Landlock 一类机制，另有原生 Windows 支持；沙箱模式包括 `read-only`、`workspace-write`、`danger-full-access`，配合 `on-request` 等审批策略；还提供审批自动审查与 managed hooks。[官方文档](https://developers.openai.com/codex/security)在本次抓取时返回 403，具体措辞参考仓库 `docs/sandbox.md` 指向的同一页面与第三方核对结果。
- **形态特点：** 默认安全边界最严，适合终端任务、脚本、DevOps 和无人值守；社区对比常把它列为性价比高、沙箱稳的选项。账号与模型体系仍偏 OpenAI。
- **在 T3 Code 里：** 对应 Codex provider，技能从 `~/.codex/skills` 加载；`t3-smart-router`（T3智能路由）已安装在该目录。

### 3.3 OpenCode

Anomaly（SST 团队）维护的开源项目，仓库 [anomalyco/opencode](https://github.com/anomalyco/opencode)，MIT 许可，2026 年 12 月 17 日约 23.4 万 star，是四者中开源、星数最高的项目。官方定位是“The open source coding agent”，覆盖终端 TUI、桌面应用、Web 与 IDE。

- **架构：** 本地 HTTP 服务 + 客户端分离，TUI、桌面、Web、IDE 共享会话、工具、项目状态和模型连接；会话存储与多端同步已有[站内技术分析](/articles/research/topics/opencode-technical-architecture)详细拆解。
- **模型：** 通过 AI SDK 与 Models.dev 支持 75+ provider，支持 OpenAI-compatible 自定义 baseURL 与 Ollama、LM Studio、llama.cpp 等本地模型；也支持 ChatGPT、GitHub Copilot 等登录方式。
- **指令与扩展：** 原生加载 `AGENTS.md` 并回退读取 `CLAUDE.md`；支持 skills、MCP、LSP、插件、自定义 agent。内置 `build`、`plan` 两个主 agent，`general`、`explore` 子 agent，可自定义 primary/subagent/all 模式与独立 model、system prompt、permissions。
- **权限与沙箱：** 使用有序的 `permissions` 规则（`action` + `resource` + `allow/ask/deny`），默认基础策略为多数操作允许、`.env` 读取询问；没有内置 OS 级沙箱，shell 拥有宿主机用户权限，官方建议用容器或隔离环境做边界。[权限文档](https://opencode.ai/docs/permissions/)
- **在 T3 Code 里：** 对应 OpenCode provider；T3 文档要求 OpenCode 1.14.19+ 或 2.0.18+，支持本地托管服务或外部服务器；更改凭据或配置后需刷新 provider 状态，项目级模型在打开项目模型选择器时加载；Auto 权限在 T3 中等同 Supervised；ACP 之外的会话压缩、后台压缩等能力由 OpenCode 配置控制。技能目录可放在 `~/.config/opencode` 的项目规则中，OpenCode 也读取 `.claude/skills`；本机把 `t3-smart-router`（T3智能路由）装在 `~/.agents/skills`，OpenCode 也能加载。

### 3.4 WorkBuddy

腾讯的桌面 AI 工作台，官方定位是“全场景 AI 工作台”，主要场景是文档、表格、PPT、数据分析、资料整理、连接器与定时任务，代码开发只是其中一个场景入口。[官方简介](https://www.codebuddy.cn/docs/workbuddy/Overview)

- **形态与账号：** Windows / macOS 桌面客户端，微信/QQ 扫码登录，国内网络直连；没有公开的 GitHub 开源仓库。
- **模型：** 内置主流模型，支持三档模型模式与思考强度；也支持自定义模型，包括第三方 API 与本机 Ollama，配置保存在本地 `models.json`。T3 Code 的 `orchestrator_capabilities` 在 2026 年 12 月 17 日显示的 WorkBuddy 模型包括 `hy4std`、`hy4flash`、`minimax-m4`、`deepseek-v4.1-flash`、`glm-5.4`、`glm-5.3`、`glm-5.3-flash`。
- **指令与扩展：** 支持专家/专家团、Skill（`SKILL.md`）、连接器（MCP + CLI 或 Skill + CLI）、记忆、资料库、项目与多 Agent 协作；进行代码开发时也会读取 `.codebuddy` 下的用户级规则、Skills、Commands、MCP。
- **权限与沙箱：** 默认权限与“允许完全访问”两档；默认以工作空间为边界，提供路径/命令/网络规则、删除保护、自动备份、审计中心、敏感信息保护等。云端任务有硬限制：不能读未上传的本机文件、不能访问企业内网、不能选工作空间、不能使用客户端自定义模型。
- **在 T3 Code 里：** 通过 ACP Registry 接入，provider 类型是 `acpRegistry`；T3 文档说明 Registry Agent 自行执行沙箱和审批规则，审批由 T3 线程权限模式应答；ACP Agent 无法回滚自身对话，checkpoint 恢复文件后，下一轮会启动新的自身会话并保留对话历史。[T3 ACP 文档](https://t3.codes/docs/providers-acp)在本次观测中，T3 的 WorkBuddy provider 暴露 `hy4std` 等模型，并带 `mode`（default/acceptEdits/plan/auto/dontAsk/bypassPermissions/fullAccess）、`sandbox`、`multitask`、`thought_level` 选项。
- **形态特点：** 国内登录与办公生态是优势，适合文档、表格、PPT 和轻量脚本；多篇用户评测认为复杂多文件重构能力弱于前三者，代码开发更偏轻量场景。[第三方评测（掘金）](https://juejin.cn/post/7684189422368342058)属于个人体验口径，不代表官方数据。

## 四、横向对比

### 4.1 基础与模型

| 维度 | Claude Code | Codex | OpenCode | WorkBuddy |
|---|---|---|---|---|
| 出品方 | Anthropic | OpenAI | Anomaly（原 SST 团队） | 腾讯 |
| 开源与许可 | 闭源，仓库无开源许可 | CLI 为 Apache-2.0 | MIT | 闭源 |
| GitHub star（2026-12-17） | 约 15.9 万 | 约 13.9 万 | 约 23.4 万 | 无公开仓库 |
| 主要形态 | 终端、IDE、桌面、Web、移动端 | CLI、IDE、桌面、云 Web | TUI、桌面、Web、IDE | Windows/macOS 桌面 |
| 模型渠道 | 以 Claude 为主，支持第三方 provider | 以 OpenAI 为主，支持自定义 provider 与本地模型 | 75+ provider、本地模型、OpenAI 兼容接口 | 内置模型（混元、DeepSeek、GLM、MiniMax 等）与自定义模型/Ollama |
| 入口账号 | Claude 订阅或 Console 账号 | ChatGPT 登录或 OpenAI API key | 各 provider API key、ChatGPT/Copilot 登录等 | 微信/QQ 扫码登录、积分/会员 |
| 项目指令 | CLAUDE.md，可读 AGENTS.md | AGENTS.md | AGENTS.md，回退 CLAUDE.md | `.codebuddy` 规则、专家、Skill |
| 官方定位 | Agentic coding tool | 本地编码 Agent | 开源编码 Agent | 全场景 AI 工作台 |

### 4.2 权限、扩展与 T3 接入

| 维度 | Claude Code | Codex | OpenCode | WorkBuddy |
|---|---|---|---|---|
| 权限模型 | Manual、acceptEdits、plan、auto、dontAsk、bypassPermissions，可叠加 allow/ask/deny 规则 | 沙箱模式 + 审批策略（on-request 等），可配审批自动审查 | 有序 permissions 规则（动作 + 资源 + allow/ask/deny） | 默认权限（工作空间沙箱）与完全访问；安全中心支持路径/命令/网络规则 |
| OS 级沙箱 | Bash 沙箱可选、默认关闭，覆盖范围仅是 shell 命令；不构成安全边界 | 默认开启，macOS Seatbelt、Linux/WSL2 bubblewrap 等 | 无内置 OS 级沙箱，靠规则和外部容器 | 默认权限内置沙箱与越界确认；FQA 描述 Bash 命令沙箱与文件系统隔离 |
| 扩展机制 | Skills、Hooks、MCP、子 Agent、插件、Agent SDK、后台 Agent | Skills、MCP、子 Agent/插件、生命周期 hooks、自定义 provider | Skills、MCP、LSP、插件、自定义 Agent、自定义命令 | 专家/专家团、Skill、连接器（MCP/CLI）、记忆、资料库 |
| 多 Agent | 子 Agent、背景 Agent、lead 协调子任务 | 子 Agent 与委派能力 | 内置子 Agent + subagent 深度配置 | 多 Agent 协作、多任务并行 |
| T3 provider 类型 | 原生 Claude provider | 原生 Codex provider | 原生 OpenCode provider（1.x/2.x，服务端/外部服务） | ACP Registry（第三方 Agent 注册表） |
| T3 中断/回滚 | 原生线程上下文与 checkpoint | 原生线程上下文与 checkpoint | 原生线程上下文与 checkpoint | ACP 无法回滚自身对话，恢复文件后下一轮基于保留历史开新会话 |
| 技能目录 | `~/.claude/skills` | `~/.codex/skills` | 项目 `.opencode/skills`、全局 skills 配置；也读 `.claude/skills` | `.codebuddy` 下规则/技能/命令/MCP |
| 典型短板 | 订阅消耗快、偏 Anthropic、重 | 偏 OpenAI 账号与模型 | 无系统级沙箱、默认权限偏宽、社区驱动发版快 | 代码重构能力弱于专业编码工具、云端任务限制多 |

## 五、在 T3 Code 里切换时到底发生了什么

T3 Code 的模型选择器把 provider 实例和模型放在一起显示。切换到另一个 provider，会同时切换：

- harness 的系统提示与工具集合；
- 账号与订阅（Claude、ChatGPT、WorkBuddy 等各自登录）；
- 权限实现与审批交互（例如 Claude Code 的权限模式、OpenCode 的 permissions 规则、WorkBuddy 的 ACP 审批）；
- skills 与 MCP 配置（skills 按 harness 分目录加载，不会随线程自动迁移）；
- 可用的模型列表和 reasoning effort 参数：Claude 使用 `effort`，Codex 使用 `reasoningEffort`，OpenCode 使用 `variant`，WorkBuddy 使用 `thought_level`。

T3 Code 会通过 portable handoff 保留对话上下文，所以切 harness 后仍能继续任务；但旧 harness 的原生子 Agent、hooks、skills、检查点和工具行为不会一起过去。这也是同一个模型在不同 harness 下体验不同的原因。

本机 2026 年 12 月 17 日用 `t3-code_orchestrator_capabilities` 观测到：Codex、Claude、Cursor、OpenCode、WorkBuddy 的 `canRunChildTask` 和 `canRunCrossProviderChildTask` 都为 `true`；WorkBuddy 的 driverKind 为 `acpRegistry`，带多任务和沙箱开关；Grok、Antigravity、fx、Kiro、Muse、Pi 处于禁用或不可委派状态。`t3-smart-router`（T3智能路由，基于 `t3-orchestrator` 的中文分支）分别安装到了 `~/.claude/skills`、`~/.codex/skills`、`~/.agents/skills`，工作线程若切到 WorkBuddy 则加载不到这套技能。

## 六、模型路由工具与配额现实

### 6.1 t3-orchestrator 切模型还是切 harness

两者都切。它调用 `delegate_task` 时会指定：

- `target.providerInstanceId`：决定子任务用哪套 harness（Claude Code、Codex 或 OpenCode）以及对应账号；
- `target.model`：具体模型；
- `target.options`：reasoning effort 等参数，按 provider 的字段 ID 传入；
- `role` 与 `isolation`：设计、实现、research、review 等角色，写代码的子任务使用独立 worktree。

它的路由规则按角色分配：硬设计、跨模块调试给最强模型和高 effort；明确的功能实现给强编码模型、中等 effort；research、test 给快模型和较低 effort；review 换到另一个模型系列。它也能发现模型分层（`profiles.py` 刷新 42 个模型）并读写配额账本（`ledger.py`）。

主线程（lead）默认保持你手动选的模型和 harness。只有在 lead 自身账号额度耗尽时，技能才会尝试把同一线程迁到下一个账号（`t3_thread_configure` 加 handoff），T3 拒绝时在同一 worktree 启动新线程。它需要显式触发（例如“用 t3-orchestrator 编排……”），不会作为后台代理拦截每条消息；WorkBuddy 不在支持名单里。作者在 README 中也注明，账号耗尽检测尚未在真实耗尽账号上端到端验证，T3 工具可能不直接暴露 limited 状态和重置时间。

基于该仓库的中文二次开发分支 [T3智能路由](/articles/research/topics/t3-smart-router-localization)（`TUARAN/t3-smart-router`，MIT）把触发语改为“帮我智能路由，任务是：……”，中文化技能说明、路由规则、额度规则和脚本提示，状态目录改为 `~/.local/state/t3-smart-router/`，支持中文模型描述分级，并已安装到 Claude Code、Codex、OpenCode 的全局 skills 目录。它仍然是 lead harness 中的路由技能，不是后台代理；WorkBuddy 主线程不加载，主线程默认仍需手动选择模型。

### 6.2 其他路由工具与 star 现状

| 工具 | Star（2026-12-17） | 能力 | 主要限制 |
|---|---:|---|---|
| `t3-orchestrator` | 0 | 按角色切 provider/harness、模型、effort；WIP 配额账本与切换 | 需要触发；仅 Claude Code/Codex/OpenCode；作者标注部分能力未端到端验证 |
| `t3-autopilot` | 3 | MCP 顾问，在 `delegate_task` 前推荐模型/effort；支持 T3 Code、Orca、herdr | 只给建议，不编排、不切主线程；WorkBuddy 未列 |
| `task-router` | 0（仓库无 license） | 支持 T3 Code/OpenCode/Codex/Claude Code；读 Codex/Claude 用量、预算限制、按角色给路由方案 | 配置重、审批门多、无 license |
| `route-task` | 所在仓库 37 | T3 Code 内命令式路由，读实时模型与 benchmark，给前三推荐，可选 cost/balanced/quality | 主要面向 Claude Code 线程；需要显式命令 |
| `t3-pstack` | 404 | T3 Code 上的 pstack fan-out，跨 Claude/GPT/Grok 编排面板 | 偏工作流面板，非通用模型路由器 |
| **CC Switch** | 161,878 | 配置切换、Direct/Routing/Aggregation、本地格式转换、failover、用量查看；支持 WorkBuddy | 主要是配置/网关管理，切换 provider 仍需手动选，不按任务难度路由 |
| **Claude Code Router（CCR）** | 38,617 | 本地网关/控制面，支持 Claude Code、Codex、OpenCode、WorkBuddy 等；条件路由、重试、fallback、日志 | 规则驱动，非任务复杂度智能路由；仍要配置规则 |
| **Weave Router** | 6,502 | 按请求用 HMM 分类器自动选模型，支持 Claude Code/Codex/Copilot/OpenCode/Pi | 走 API/托管路由，不支持 WorkBuddy，不能直接复用现有订阅 |
| **RouteLLM** | 5,783 | 开源强/弱模型路由器，阈值控制成本 | 研究/自建接入，不是开箱即用的 Agent |
| **LiteLLM** | 65,160 | 大型 AI 网关，负载均衡、fallback、成本跟踪；auto routing 仍在 beta | 不判断任务难度，主要是网关可靠性 |
| **OpenRouter Auto Code** | 托管服务，无 star 计数 | 每个请求按 11 个维度自动选模型与 reasoning effort，无额外路由费 | 需 OpenRouter API 余额；不能用 Claude/ChatGPT/WorkBuddy 订阅；harness 固定不变 |

### 6.3 OpenRouter Auto Code 与 harness 的关系

OpenRouter Auto Code 是 OpenRouter 平台上的模型 slug（`openrouter/auto-code`），不是独立软件。它在每个请求上决定模型与 effort，但 harness 不变：如果配置在 OpenCode 里，线程始终是 OpenCode harness，只是底层模型可能每轮变化；它不会启动 Claude Code、Codex 或 WorkBuddy 的 harness。

T3 Code 当前没有原生 OpenRouter provider。要在 T3 里使用，需要把 OpenRouter 配进 OpenCode 的 provider/模型配置，在 T3 里刷新 provider 状态后，选择 OpenCode provider 下的 `openrouter/auto-code`；需要 OpenRouter API key 和余额，按所选模型 token 计费，可以使用 BYOK 或限制模型池、成本档。还不存在“用 OpenRouter 自动切换现有四个订阅”的方式。

### 6.4 配额耗尽的现实方案

主线程用 Claude 或 GPT 时，一两天就会碰到 5 小时/每周额度上限，这是订阅制编码 Agent 的常见问题。可行思路有三类：

1. **便宜耐用的订阅当 lead，强模型做 worker：** 用 DeepSeek/GLM/OpenCode 或额度大的计划负责拆任务、简单修改、research、test；把设计、难调试、review 交给 Claude/GPT。这样高消耗模型不再被日常对话拖垮。
2. **配额感知编排：** `t3-orchestrator` 或 `task-router` 可以记录额度或按用量过滤 provider，目前还属小体量项目；前者更偏自动派活和同线程账号切换，后者更偏预算与配额解析。
3. **网关级自动切换：** CC Switch 和 CCR 可以在本地做格式转换、fallback 和多账号管理；它们不会按任务难度智能分配，仍需设定规则或手动选 provider。走 API 的 Weave Router、OpenRouter Auto Code 能按请求自动选模型，但按 API 计费，且 WorkBuddy 不覆盖。

## 七、选型建议

| 场景 | 优先选择 | 理由 |
|---|---|---|
| 复杂多文件重构、强计划/子 Agent/hooks 需求 | Claude Code | 计划模式、子 Agent、hooks、Agent SDK 与多端能力最完整 |
| 已有 ChatGPT 订阅，终端脚本、DevOps、希望默认沙箱更严 | Codex | 默认 OS 沙箱，ChatGPT 计划内含额度 |
| 预算敏感、要用 DeepSeek/GLM/本地模型、愿意自己配置权限 | OpenCode | MIT 开源，75+ provider，本地模型和自定义 Agent 支持好 |
| 国内网络和支付、办公文档/表格/PPT 为主、顺手写代码 | WorkBuddy | 微信/QQ 登录、腾讯办公生态、内置国产模型；复杂代码重构较弱 |
| 多订阅并行、想按角色分派子任务 | `t3-orchestrator`（小范围试用） | 支持 Claude Code/Codex/OpenCode，结合 worktree 与角色路由；WorkBuddy 需手动 |
| 配置来回切、看配额、做本地 fallback | CC Switch 或 CCR | 覆盖多 harness，管理 provider/路由规则和用量；不按任务智能路由 |
| 真正按请求自动选模型，接受 API 计费 | Weave Router、OpenRouter Auto Code | 在请求层自动选模型；不切换 harness，也不覆盖 WorkBuddy |

默认搭配可以是：用 OpenCode（接 DeepSeek/GLM 等便宜订阅）当 lead，遇到难任务用 T3 Code 切到 Claude Code 或 Codex，或让 `t3-orchestrator` 把硬任务派给它们；WorkBuddy 留给文档、表格和轻量脚本类任务，需要时手动切换。

## 八、信息来源与持续验证

资料与数据截至 2026 年 12 月 17 日。

- [Claude Code 官方 Overview](https://code.claude.com/docs/en/overview)、[权限模式](https://code.claude.com/docs/en/permission-modes)、[Bash 沙箱](https://code.claude.com/docs/en/sandboxing)；[anthropics/claude-code](https://github.com/anthropics/claude-code)
- [openai/codex](https://github.com/openai/codex) 与仓库 `docs/sandbox.md`、`docs/skills.md`、`docs/agents_md.md`；OpenAI Codex 安全文档 `https://developers.openai.com/codex/security`（本次抓取返回 403，安全细节结合第三方对比核对）
- [anomalyco/opencode](https://github.com/anomalyco/opencode)、[OpenCode Agents 文档](https://opencode.ai/docs/agents/)、[Permissions 文档](https://opencode.ai/docs/permissions/)、[Config 文档](https://opencode.ai/docs/config/)
- [WorkBuddy 官方简介](https://www.codebuddy.cn/docs/workbuddy/Overview)、[默认权限与安全沙箱](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Permission-Modes)、[模型配置](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Model)、[连接器](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Connector)、[记忆](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Memory)、[常见问题](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/FQA)
- [T3 Code OpenCode provider 文档](https://t3.codes/docs/providers-opencode)、[T3 Code ACP providers 文档](https://t3.codes/docs/providers-acp)、[T3 Code 文档首页](https://t3.codes/docs)
- [wincrack07/t3-orchestrator](https://github.com/wincrack07/t3-orchestrator)、[TUARAN/t3-smart-router](https://github.com/TUARAN/t3-smart-router)（中文二次开发分支，T3智能路由）、[pablosalme/t3-autopilot](https://github.com/pablosalme/t3-autopilot)、[thenitai/task-router](https://github.com/thenitai/task-router)、[charlesjones-dev/ai-agent-plugins](https://github.com/charlesjones-dev/ai-agent-plugins)
- [farion1231/cc-switch](https://github.com/farion1231/cc-switch)、[musistudio/claude-code-router](https://github.com/musistudio/claude-code-router)、[weave-os/router](https://github.com/weave-os/router)、[lm-sys/RouteLLM](https://github.com/lm-sys/RouteLLM)、[BerriAI/litellm](https://github.com/BerriAI/litellm)
- [OpenRouter Auto Router 文档](https://openrouter.ai/docs/guides/routing/routers/auto-router)、[OpenRouter Model Routing 文档](https://openrouter.ai/docs/guides/routing/routers/overview)
- T3 Code 本机观测：`t3-code_orchestrator_capabilities` 返回的 provider/模型与选项；`t3 --version` 为 v0.1.13；`t3-orchestrator` 已安装并运行 17 项测试通过
- [站内 OpenCode 技术分析](/articles/research/topics/opencode-technical-architecture)、[T3 Code 用量与同类产品](/articles/research/topics/t3-code-adoption-market-landscape)

持续验证：

- Codex 官方安全文档本次返回 403，沙箱默认值与 Windows 细节需以可访问的官方页面复核。
- 第三方评测中的 WorkBuddy 代码能力与 Claude Code/Codex 对比属用户经验，缺少统一基准，结论可能随版本变化。
- `t3-orchestrator` 的账号耗尽检测与同线程迁移尚未在真实耗尽账号上端到端验证；T3 版本升级后工具行为可能变化。
- OpenRouter Auto Code、Weave Router 的模型选择策略与价格持续变化，路由效果需按自己的任务实测。
- CC Switch、CCR、RouteLLM、LiteLLM 等仓库 star 与功能会变化，数据为 2026-12-17 单日快照。
