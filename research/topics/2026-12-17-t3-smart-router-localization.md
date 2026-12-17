---
title: T3智能路由：把 t3-orchestrator 改造成中文智能路由 harness 的过程与设计
category: topics
date: 2026-12-17
time: 12:30
tags: [T3智能路由, t3-smart-router, T3 Code, harness, 模型路由, t3-orchestrator, 开源二次开发, 中文化]
summary: TUARAN/t3-smart-router 是基于 wincrack07/t3-orchestrator（MIT）的中文二次开发分支。它把触发语改成“帮我智能路由，任务是：……”，把技能说明、路由规则、额度规则与脚本提示中文化，重命名状态目录并支持中文模型描述分级；本机 17 项单元测试通过，已安装到 Claude Code、Codex、OpenCode 三个 harness 的全局 skills 目录。
tldr: T3智能路由是运行在 T3 Code 主线程 harness 里的路由技能，不是独立后台代理，也不直接替换 harness。它在子任务层同时选择 provider/harness、模型和 effort，用 worktree 隔离并用账本处理额度耗尽；主线程默认仍手动选，WorkBuddy 主线程不加载该技能，额度耗尽检测仍是上游未完成端到端验证的实验能力。
topic_type: tech
tech_type: ai_coding
subjects: [ai_dev]
content_type: engineering_case
assistance: opencode
model: deepseek-v4.1-flash
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
---

## 一、先给结论

**T3智能路由（仓库 [TUARAN/t3-smart-router](https://github.com/TUARAN/t3-smart-router)）是基于 [wincrack07/t3-orchestrator](https://github.com/wincrack07/t3-orchestrator) 的中文二次开发分支**，上游采用 MIT 许可。它把原来的英文编排技能改造成面向中文用户的智能路由 harness 技能：

- 用户触发语统一为：**“帮我智能路由，任务是：……”**，任务范围从“任务是：”之后的内容开始；不再依赖 `orchestrate this` 等英文提示。
- 技能说明、README、路由规则、额度规则和脚本帮助/提示均已中文化；技术字段名（`providerInstanceId`、`model`、`effort`、`delegate_task` 等）保持原文，避免破坏工具调用。
- 适配层改动：技能 ID 改为 `t3-smart-router`，展示名称与标题为 **T3智能路由**；状态目录改为 `~/.local/state/t3-smart-router/`，同时兼容旧环境变量 `T3_ORCHESTRATOR_STATE`；`profiles.py` 增加中文模型描述关键词分级。
- 质量验证：上游的 17 项单元测试全部通过；本机已完成 `profiles.py refresh`（42 个模型，2 个 Gemini 模型暂未分级）和 `ledger.py status` 验证；已安装到 `~/.claude/skills/t3-smart-router`、`~/.codex/skills/t3-smart-router`、`~/.agents/skills/t3-smart-router`，旧的 `t3-orchestrator` 安装目录已移除。
- 边界要说清楚：它是**运行在 lead harness 中的技能**，不是后台代理，也不是新的 harness。子任务可按角色同时切 provider/harness、模型和 effort；lead 主线程默认仍由用户手动选择，额度耗尽时才尝试迁移线程；WorkBuddy 主线程不会加载该技能；真实额度耗尽的端到端检测仍未被上游验证。
- 目前的上游与分支都是小体量社区项目（上游约 0 star），不能当成成熟生产组件；但它把 T3 Code 里“多订阅手动切换 + 额度耗尽”的流程沉淀成了一份可版本化、可安装、可修改的明确规则。

## 二、背景：为什么需要一个路由 harness 技能

在 T3 Code 里，Claude Code、Codex、OpenCode、WorkBuddy 等 provider 各自对应不同的 harness。手动在模型选择器里切换 provider，会同时换掉系统提示、工具集合、账号、权限模式、skills 和模型选项；同一个 provider 里换模型则只换模型。T3 会做 portable handoff 保留对话，但旧 harness 的原生工具和 skills 不会跟过去。[四套 harness 对比与路由调研](/articles/research/topics/coding-agent-harnesses-compared)详细记录了这些差异。

现实痛点来自两方面：

1. **订阅额度有限。** Claude、GPT 等主线程模型在一两天高强度使用后可能撞上 5 小时或每周额度，被迫手动换主线程；换主线程就是换 harness，成本不只是点一下按钮。
2. **不同任务适合不同模型。** 方案设计、难调试、跨模块改动需要强模型和高 effort；research、测试、机械修复用快模型即可；review 换模型系列能减少同源盲区。

T3 Code 生态里已有一些路由尝试：`t3-autopilot` 只在 `delegate_task` 前给建议；`task-router` 侧重配额与预算解析；`route-task` 基于 benchmark 给前三推荐；`t3-orchestrator` 相对完整，覆盖按角色派子任务、worktree 隔离和额度账本。但后者的说明、示例和状态路径都是英文，触发方式也不适合中文日常使用。基于这个仓库做 fork，比从零写一套新的更稳妥，也保留了 MIT 许可下的上游改进空间。

## 三、改造过程：从 fork 到本机可用

### 3.1 Fork 与审阅

- 在 GitHub 上 fork 为 `TUARAN/t3-smart-router`，保留上游 `wincrack07/t3-orchestrator` 为 `upstream` remote，便于后续同步。
- 审阅上游全部文件：`SKILL.md`（124 行）、`references/model-routing.md`（62 行）、`references/usage-limits.md`（82 行）、`scripts/ledger.py`（250 行）、`scripts/profiles.py`（314 行）以及 17 项单元测试。
- 确认脚本只使用 Python 标准库：`ledger.py` 读写 `~/.local/state` 下的额度账本，`profiles.py` 只读取 T3 manifest、Codex home 的 `models_cache.json` 和 T3 设置中的 `homePath`；不读取 token、凭据目录或其他配置。
- 运行上游测试：17 项全部通过（`python3 -m unittest discover -s tests`）。

### 3.2 重命名与触发语

| 项 | 上游 | 本分支 |
|---|---|---|
| 技能 ID | `t3-orchestrator` | `t3-smart-router` |
| 展示名称 | T3 Orchestrator | **T3智能路由** |
| 触发方式 | `orchestrate this` 等英文提示 | **帮我智能路由，任务是：……** |
| 技能目录 | `~/.claude/skills/t3-orchestrator` 等 | `~/.claude/skills/t3-smart-router` 等 |
| 状态目录 | `~/.local/state/t3-orchestrator/` | `~/.local/state/t3-smart-router/` |
| 面向用户输出 | 英文 | 中文（技术字段与命令保留原文） |

`SKILL.md` 新增“触发方式”说明：用户说“帮我智能路由，任务是：……”时启用技能，任务范围取“任务是：”之后的内容；用户给出列表或文档、或说“智能路由”“拆给不同模型/线程做”时同样处理；单线程小任务不委派。这样用户不需要记英文关键词，也不会被理解成“每次消息都自动路由”的后台代理。

### 3.3 中文化改造

中文化覆盖四层：

- **技能与规则：** `SKILL.md`、`README.md`、`references/model-routing.md`、`references/usage-limits.md` 全部改写为中文，保留原有技术流程、权限边界和安全规则。角色标识（`design`、`implementation`、`review`、`research`、`test`、`general`）与 T3 工具字段不翻译，确保 `delegate_task` 等调用不被破坏。
- **脚本输出与帮助：** `ledger.py`、`profiles.py` 的 docstring、argparse 帮助、状态行、错误提示均改为中文。账本 JSON 里的 `state` 值（`available`、`limited`、`ready_to_probe`、`probing`、`broken`）、`tier` 值（`top`、`mid`、`fast`）和 `flags` 保持英文键，供程序读取；人类可读输出额外加中文解释，例如 `available（可用）`、`limited（额度受限）`。`profiles.py list` 的展示标记翻译为“未分级/陈旧/旧模型/provider 默认”。
- **模型分级关键词：** `profiles.py` 的 `DESCRIPTION_RULES` 增加中文匹配，例如“最强/旗舰/复杂编码/最高能力”归 top，“便宜/最快/轻量/低延迟/简单任务”归 fast，“日常/均衡/通用/高效/性价比”归 mid；英文规则保持兼容。
- **状态目录：** 默认状态路径改为 `~/.local/state/t3-smart-router/`，环境变量优先 `T3_SMART_ROUTER_STATE`，并兼容旧 `T3_ORCHESTRATOR_STATE`。文献和脚本中的 handoff 提示也改为 `t3-smart-router` 技能名。

### 3.4 安装与验证

- 把仓库同步到三个全局 skills 目录（排除 `.git` 与 `tests`）：`~/.claude/skills/t3-smart-router`、`~/.codex/skills/t3-smart-router`、`~/.agents/skills/t3-smart-router`。删除旧的 `t3-orchestrator` 副本，避免同一触发语加载两份技能。
- 运行 `python3 ~/.agents/skills/t3-smart-router/scripts/ledger.py status`，输出“尚未记录任何实例：全部可用。”
- 运行 `python3 ~/.agents/skills/t3-smart-router/scripts/profiles.py refresh`，本机 42 个模型已写入 `~/.local/state/t3-smart-router/model-profiles.json`；`gemini-4-argon`、`gemini-4-carbon` 暂无本地分级依据，标记为未分级。
- 运行 `profiles.py list` 检查中文标记和 provider 默认模型显示正常。
- 提交并推送 fork：`e176f01 feat: 中文化并改造为 T3智能路由`；仓库描述与 topics 已更新为 T3 Code 智能路由技能。
- 新增技能需在新会话或新线程中由 harness 重新扫描 skills 目录后生效；当前线程的可用技能列表不会热更新。

## 四、T3智能路由怎么工作

### 4.1 分层位置

```text
T3 Code（ADE 控制台：线程、worktree、PR、远程）
  └─ lead harness：Claude Code / Codex / OpenCode（加载 t3-smart-router 技能）
        └─ 子任务 harness：由 delegate_task 的 providerInstanceId 决定
              └─ 模型 + effort：由 target.model 和 options 指定
```

T3智能路由不是独立的后台进程，也不在模型和 harness 之间做网络代理。它是给 lead Agent 阅读和执行的工作流：lead 读取 `SKILL.md` 后调用 T3 的原生工具 `orchestrator_capabilities`、`delegate_task`、`task_status`、`t3_thread_configure` 等，由 harness 完成真正的模型调用。

### 4.2 一次运行的步骤

1. **发现能力：** 调用 `orchestrator_capabilities` 收集 provider 实例、`driverKind`、`canRunChildTask`、`canRunCrossProviderChildTask`、`constraints`、模型及 effort 选项；运行 `t3 --version`；读取仓库规则。
2. **检查状态：** 运行 `ledger.py status` 排除 `limited`/`broken` 实例；运行 `profiles.py refresh` 与 `list` 确认模型分级。
3. **审阅与规划：** 检查 git 状态、分支、PR 和仓库规则，把任务拆成有验收标准、文件归属和依赖关系的子任务；写代码的子任务使用独立 worktree；把计划写入运行状态文件。
4. **按角色委派：** 通过 `delegate_task` 传入自包含 brief、`providerInstanceId`（决定 harness 和账号）、`model`、`options`（effort）、`role`、`isolation`、`title` 和稳定的 `clientRequestId`；运行中的子任务异步执行，靠 T3 事件唤醒 lead，不做轮询。
5. **监控与处理：** 被唤醒后用 `task_status` 读取结果；回答子任务的问题与审批；长时间静默时读取线程动态；额度耗尽时按账本流程处理。
6. **集成与验证：** 自己检查 diff、运行测试；非平凡改动让不同模型系列做独立 review；集成到分支并复测。
7. **交付：** 汇报完成内容、测试结果、每个任务使用的实例与模型、额度切换记录、未验证项，默认使用中文。

### 4.3 路由规则

| 角色 | 典型任务 | 等级 | 起始 effort |
|---|---|---|---|
| `design` | 架构、迁移、安全、多依赖决策 | 最强可用 | high，关键可到 xhigh |
| `implementation`（困难） | 深度调试、并发、跨模块改动 | 最强或强编码模型 | high |
| `implementation`（明确） | 范围有限、需求清晰的功能 | 中高等级强编码模型 | medium |
| `review` | PR/diff 审查 | 与作者不同模型系列 | high |
| `research` | 读代码或文档、检索、梳理 | 快模型、大上下文 | low 或 medium |
| `test` | 写或跑测试、机械修复 | 快或中等级模型 | low 或 medium |
| `general` | 文档、重命名、琐碎改动 | 最快或最便宜 | low |

主线策略是“先给满足验收的最低配置，失败后先升 effort、再升模型”。子任务必须显式设置 effort，因为未指定的选项会继承 lead 的设置；Claude 使用 `effort`，Codex 使用 `reasoningEffort`，Gemini 使用 `thought_level`，OpenCode 使用 `variant`。

### 4.4 额度账本状态机

```text
available ──额度耗尽──> limited ──重置时间到──> ready_to_probe
   ↑                                            │ 运行 probe
   └──── ok（小任务成功） <── probing <─────────┘
                            │ 再次耗尽：limit，等待时间翻倍
                            └──> limited
认证/网络/二进制错误：任意状态 ──> broken
```

- `ledger.py` 负责日期计算、文件锁和原子替换，避免多个运行写坏 `providers.json`。
- `limit` 命令在没有重置时间时按 1h、2h、4h、24h 退避，周窗口从 24h 起翻倍。
- 子任务额度耗尽时：记录账本 → `task_cancel` 停止旧任务避免自动恢复重复执行 → 从 worktree 抢救进度 → 选择同角色替代实例 → 优先用 `t3_thread_configure` 把同一线程迁到新账号并发送自包含 handoff，被拒绝则在同 worktree 启动新线程。
- 运行状态文件 `runs/<repo>-<YYYYMMDD-HHMM>.md` 是跨模型、跨切换的事实来源，handoff 消息必须能独立读懂。

### 4.5 它实际切了什么

- **子任务：** 同时切换 provider 实例（harness 与账号）、模型和 effort；跨 provider 需目标满足 `canRunCrossProviderChildTask`。
- **Lead 主线程：** 默认保持用户手动选择的 harness、模型和 effort；只有额度耗尽或用户要求时，技能才尝试用 `t3_thread_configure` 迁到其他可用实例，或在 `t3_thread_launch` 启动继任线程。
- **不切 harness 的场景：** 在同一个 provider 下换模型只换模型；通过 OpenRouter Auto Code 之类的 API 网关做每请求路由时，harness 始终是 OpenCode（或所用 harness），变化的只是被路由到的模型。
- **WorkBuddy：** 主线程切到 WorkBuddy 不会加载本技能；它是否可作为子任务目标取决于 T3 返回的 `canRunChildTask`、`canRunCrossProviderChildTask` 与模型列表。技能安装覆盖 Claude Code、Codex、OpenCode 三个 lead harness。

## 五、与现有路由工具的关系

| 工具 | 位置 | 与本分支的关系 |
|---|---|---|
| `t3-orchestrator`（上游） | T3 Code 技能 | 本分支直接 fork，保留 MIT、技术流程和脚本逻辑；更名、中文化并调整触发器与状态目录 |
| `t3-autopilot` | T3 Code/Orca/herdr MCP 顾问 | 只在 `delegate_task` 前给模型建议，不编排、不切主线程；本分支是完整 orchestration 工作流 |
| `task-router` | T3 Code/OpenCode/Codex/Claude Code 技能 | 更偏配额、预算解析与审批门；配置更重、仓库无 license；本分支更轻，保留原版账本与分级机制 |
| `route-task` | T3 Code 内 Claude Code 技能 | 读 benchmark 给前三推荐，面向人工选择；本分支偏自动派活与额度切换 |
| CC Switch / CCR | 本地配置与网关层 | 管理 provider 配置、格式转换、fallback、用量；需要手动选 provider 或写规则，不按任务角色分发，也不运行在 ADE 线程里 |
| OpenRouter Auto Code / Weave Router | 托管或本地 API 网关 | 按请求自动选模型，但走 API 计费、harness 固定、不覆盖现有订阅与 WorkBuddy；本分支坚持使用 T3 已登录的 provider 订阅 |

本分支没有重复实现网关：模型请求仍由各 harness 和各 provider 官方通道完成，T3智能路由只负责把任务选对、把上下文和 worktree 管好、把额度账本记清。

## 六、适用场景、风险与后续

**适用场景：**

- 在 T3 Code 中同时持有多个 CLI Agent 订阅，想固定一个 lead（Claude Code / Codex / OpenCode），把难任务派给强模型、简单任务派给便宜模型的独立开发者。
- 希望用中文触发并看到中文进度、handoff 和失败说明的本地工作流。
- 需要保留审计痕迹：运行状态文件记录任务、实例、模型、effort、worktree 和决策，便于复盘和续跑。

**风险与限制：**

- 上游是 0 star 的社区项目，本分支仅做了本地化与工程化适配，未进行大规模实战检验；建议先用于非破坏性任务。
- 账号额度耗尽的真实端到端检测尚未在上游验证；T3 版本的 provider 错误文案、工具字段或线程迁移行为可能变化，需要按报错记录调整。
- WorkBuddy 主线程不加载技能；若 T3 允许将 WorkBuddy 作为子任务目标，实际可用性仍需实测。
- 主线程模型默认仍由用户手动选择，这与“完全后台自动切换主线程模型”不是同一回事；免手动切换订阅目前仍靠国产额度规划或 API 网关方案。
- 运行状态文件和账本含任务摘要与额度记录，不要写入 token、凭据或 `secrets/` 内容。

**后续维护：** 通过 `git fetch upstream` 同步上游修复，重点比对 `SKILL.md` 工具调用变更与 `references/usage-limits.md` 新错误文案；新增 harness 支持时，先补相应的安装目录和触发说明，再扩展示例。

## 七、信息来源与持续验证

资料截至 2026 年 12 月 17 日。

- [TUARAN/t3-smart-router](https://github.com/TUARAN/t3-smart-router)（fork，本分支；提交 `e176f01`）
- [wincrack07/t3-orchestrator](https://github.com/wincrack07/t3-orchestrator)（上游，MIT）
- 本分支文件：`SKILL.md`、`README.md`、`references/model-routing.md`、`references/usage-limits.md`、`scripts/ledger.py`、`scripts/profiles.py`、`tests/`
- 本机验证：`python3 -m unittest discover -s tests` 17 项通过；`ledger.py status` 输出正常；`profiles.py refresh` 写入 42 个模型，`gemini-4-argon`、`gemini-4-carbon` 未分级
- 安装目录：`~/.claude/skills/t3-smart-router`、`~/.codex/skills/t3-smart-router`、`~/.agents/skills/t3-smart-router`
- [T3 Code 文档](https://t3.codes/docs)、[T3 OpenCode provider 文档](https://t3.codes/docs/providers-opencode)、[T3 ACP providers 文档](https://t3.codes/docs/providers-acp)
- [站内：四套编码 harness 对比与 T3 Code 路由调研](/articles/research/topics/coding-agent-harnesses-compared)

持续验证：

- 上游是否更新工具调用、额度检测或工作流细节；合并前需要重新跑测试并核对 `SKILL.md`。
- 真实额度耗尽时，T3 是否通过结构化字段暴露 `usageLimitResetAt` 与 limited 状态；这决定账本能否减少对文本匹配的依赖。
- WorkBuddy 主线程或子任务目标是否可用，以及 T3 Code 是否开放跨 provider 的线程迁移能力。
- 本分支在长期使用中是否误派模型、误报额度耗尽或在切换线程时丢失 worktree/commit；需要在实际任务中持续记录。
