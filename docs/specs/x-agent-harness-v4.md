# 大互动智能体 Harness v4：六层结构与通用 harness 对照

2026-12-22 · Issue #1117 · 分支 `feat/agent-harness-v4` · 规划协议仍为 `xrc-harness/v3`

v3 文档（[x-agent-harness-v3.md](x-agent-harness-v3.md)）里的「Harness」只指规划循环。实际决定智能体行为的是下面六层，本文统一叫法：**规划循环**指第 2 层，**Harness**指六层整体。规则以代码为准，位置见各层。

## 一、六层结构

| 层 | 职责 | 位置 |
| --- | --- | --- |
| 1 交互 | 面板对话；`/compact`、`/memory`、`记住：…` 等确定性命令不经模型；四个平台共用面板外壳 | `agentChat.js` `routeCommand`、`panelShell.js` |
| 2 规划循环 | 每步模型只回一个 JSON（`tool` / `answer` / `propose` / `remember`）；最多 4 步、45 秒，工具 10 秒；读不出纠正一次 | `agentPlanner.js` `runHarnessTurn`、`background.js` `runAgentHarness` |
| 3 工具与权限 | 只读工具自动运行；写工具在注册表里没有 `run`，只出确认卡片；只收本扩展消息 | `background.js` `agentHarnessTools` |
| 4 上下文与记忆 | 八条原则冻结在提示词最前；按账号的人格与记忆（30 条，站长确认）；整条消息 7000 字预算；超过 30 条压缩成滚动摘要 | `agentPlanner.js` `PRINCIPLES` / `CONTEXT_BUDGET` / `readHarnessContext` |
| 5 执行 | 任务引擎纯函数判断、`schedulePass` 有界循环；单执行页签（过程中最多再多一个）；页内控制器；自动修复每项每天 2 次；任务间加载新版本 | `taskEngine.js`、`background.js`、`loop.js` / `mutual.js` / `poster.js` 等 |
| 6 观测 | 运行事实、调度记录、规划记录、执行报警、状态灯四级、回执与效果回查 | `readRunFacts`、`statusLight.js`、`receipt.js`、`outcome*.js` |

评论 / 发帖生成是第 5 层里的独立链路：不读规划提示词、人格与记忆；效果回查只读页面已加载的 DOM。

### 规划工具清单

| 工具 | 类型 | 内容 |
| --- | --- | --- |
| `schedule.now` | 读 | 排班、当前与到期任务、已停任务、预警 |
| `outcomes.recent` | 读 | 净增粉、7 日回关率、评论被回复率、样本量、采集缺口与两周基线 |
| `facts.today` | 读 | 今日已做数与上限 |
| `alerts.recent` | 读 | 24 小时执行报警 |
| `engine.trace` | 读 | 调度引擎最近 12 次决定 |
| `tasks.detail` | 读 | 单项任务状态、原因与处理办法 |
| `harness.recent` | 读 | 最近 5 轮规划记录（v4 新增） |
| `schedule.pauseAll` / `schedule.startAll` | 写 | 只出确认卡片 |
| `memory.remember` | 写 | 规划模块内置，只出确认卡片 |

## 二、与通用 harness 对照

通用 harness 指 Claude Code、Codex、Agents SDK 一类编码 / 通用智能体运行框架。

| 维度 | 通用 harness | 大互动 |
| --- | --- | --- |
| 动作由谁触发 | 模型调用工具 | 闹钟与任务引擎；模型不接触页面 |
| 工具协议 | 原生 tool calling，可并行 | JSON 文本协议，括号配对解析 |
| 循环长度 | 几十到上百步 | 4 步 |
| 权限 | 权限模式、白名单、hooks | 结构性：写工具没有执行体 |
| 上下文 | 大窗口、自动压缩 | 7000 字手工预算、滚动摘要 |
| 记忆 | 项目文件、自动记忆 | 按账号 30 条，站长确认 |
| 提示词注入 | 主要靠模型与提示词 | 工具不读页面正文，页面文字只当数据 |
| 环境 | 沙箱、终端、文件系统 | 真实账号、浏览器页签、平台风控 |
| 失败恢复 | 模型自行重试 | 确定性自愈，有次数上限 |
| 评测 | 基准与轨迹评测 | 单元测试；v4 起有持久化轨迹 |

取舍：环境是对抗的，动作的代价落在真实账号上，所以执行交给确定性引擎，模型只做读状态、解释和提议。这一点与通用 harness 相反，属于有意设计，不向「模型驱动执行」靠拢。

## 三、v4 本次修订

### 轨迹持久化

**现象**：调度记录只在 service worker 内存里，MV3 回收或重载后清空，`engine.trace` 和巡检读不到重启前发生了什么；规划失败也没有留下记录。

**修订**

- `taskEngine.js` `createEngineTrace(limit, { storage, key, delayMs, clock })`：带存储时写入 `storage.local`，1 秒合并一次写；`ready` 把重启前存下的记录合并到本次之前。不带存储时行为同旧版。
- 调度记录键 `xrcEngineTraceV1`，上限 80 条。
- 规划记录键 `xrcHarnessTurnsV1`，上限 30 轮。每轮只记问题开头 80 字、结束原因、模型来源、读过的工具与成败、待确认项、用时、错误前 120 字；不记工具返回内容和回答正文。
- 新只读工具 `harness.recent`：最近 5 轮规划记录，用于回答「刚才为什么没答上来」。

测试：`tests/extensions/task-engine.test.mjs`（重启后合并、上限）、`tests/extensions/agent-harness.test.mjs`（规划记录字段与 `harness.recent`）。

## 四、后续

| 项 | 说明 | 前置 |
| --- | --- | --- |
| 原生 tool calling | 规划循环改用 `tools` 参数，JSON 文本协议保留为兜底 | 站点代理 `lib/community/xModelChat.js` 目前只透传纯文本消息与 `response_format`，需扩展请求与响应格式；`lib/ai/deepseek` 要支持 `tools`；自定义模型需探测能力后回退 |
| 执行页签租约 | 页签分配、保留与回收收到一个模块，替换 `closeStrayExecTabs` 的多源候选集 | 单独 PR，先补现有 `stray-tabs` 测试的场景表 |
| 轨迹回放测试 | 用持久化的调度记录与规划记录生成回归用例 | 本次持久化落地后积累样本 |
| 效果进规划 | `outcomes.recent` 已接入；评论链路仍不读效果，是否让生成侧参考效果需站长定 | `needs:decision` |

不做：调高上限、缩短冷却、让规划模型执行写操作、把人格与记忆送进评论 / 发帖链路。
