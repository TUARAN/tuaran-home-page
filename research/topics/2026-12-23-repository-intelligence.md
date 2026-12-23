---
title: Repository Intelligence：给编程智能体留下可核对的架构记忆
category: topics
date: 2026-12-23
time: 10:42
updated: 2026-12-23T16:58:00+08:00
tags: [Repository Intelligence, Agent Skills, AI 编程智能体, 代码库上下文, 架构记忆, 开源]
topic_type: product
subjects: [ai_dev]
content_type: guide
summary: Repository Intelligence 是 MIT 许可的开源 Agent Skill：编程智能体阅读仓库后在 docs/codebase-context/ 生成带证据标签的 Markdown 架构快照，可选 Python 标准库脚本做漂移检查。README 宣称面向多种智能体，但完整无 Python 流程的实测目前主要是 macOS 上的 Cursor 与合成仓库。
tldr: 默认只写 docs/codebase-context/，不改业务代码。安装用 npx skills add；团队应钉版本或提交 SHA。边界靠智能体遵守说明，不是沙箱。本次未在本地项目实测生成质量。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

换会话就丢上下文，是日常用编程智能体写代码的常见痛点。Repository Intelligence 把「这个仓库怎么长」固化成 **可版本控制的 Markdown**，并要求每条判断带 **证据标签**（读到了什么代码、还是推测）。它是 **Skill**（说明 + 参考文件），不是常驻后台服务。

仓库：[github.com/shulabhb/repository_intelligence](https://github.com/shulabhb/repository_intelligence)（MIT）。2026 年 12 月 22–23 日 Hacker News 有讨论帖。[2]

## 产出物：docs/codebase-context/

README 描述的分析结果默认写入 **`docs/codebase-context/`**，典型包括：[1]

| 层级 | 内容 |
| --- | --- |
| 概览 | 入口索引，指向架构与状态 |
| 架构说明 | 模块关系、接口 |
| 当前状态 | 实现与测试覆盖结论 |
| 文件树 | 被分析过的路径 |
| Standard / Full 深度 | 额外接口图、决策记录、漂移项等 |

技能约定：**只在该目录写入**；不改业务代码、不跑服务、不碰数据；若要改 `.gitignore` 或 `AGENTS.md` 须先询问。[1]

![GitHub 仓库 README 截图：含 architectural memory、Analyze my repository 提示与 docs/codebase-context 目录名](/research-media/2026-12-23-repository-intelligence/02-github-readme-top.png)

## 证据标签是什么意思

README 要求判断指向仓库文件，并标注证明程度：[1]

| 标签 | 含义 |
| --- | --- |
| verified_static | 读到了能支撑判断的代码 |
| inferred | 由命名或惯例推测 |
| unresolved | 取决于运行时 |
| test_present | 存在测试 |
| test_passed | 许可下观察到测试通过 |

弱模型仍可能标错；大仓库会抽样并在快照里说明哪些路径被完整阅读、抽样或跳过。[1]

## 怎么用：安装、版本与提示词

**安装**（需 Node.js）：[1]

```bash
npx skills add shulabhb/repository_intelligence
```

团队建议钉版本或 40 位提交 SHA，例如：

```bash
npx skills add shulabhb/repository_intelligence@v0.3.2 --skill repository-intelligence
```

`skills-lock.json` 记录引用与内容哈希。[1]

无 Node 时：克隆标签，将 `skills/repository-intelligence/` 复制到 `.claude/skills/` 或 `.agents/skills/`。[1]

**日常提示**示例（README）：`Analyze my repository using repository-intelligence.` —— README 称不需要 Python 即可完成技能主流程。[1]

### 模式与深度

README 列模式（多由技能自动判断）：[1]

| 模式 | 场景 |
| --- | --- |
| Foundation | 尚无源码 |
| Discovery | 有代码、尚无快照 |
| Consolidation | 刷新已有快照 |
| Audit | 只读审查 / 交接 |

深度：**Minimal** 默认（概览 + 架构 + 状态 + 文件树）；**Standard / Full** 增加图表与决策文件。[1]

### 生成后仓库里通常多出什么

README 的 `examples/` 与文档描述的典型文件名（不同版本可能增减）包括：[1]

- `INDEX.md` 或等价入口，链到架构与状态文档；
- `architecture.md`：模块边界、依赖方向、关键接口；
- `current-state.md`：测试覆盖、已知缺口、未完成迁移；
- `file-tree.md`：分析覆盖的路径清单；
- Standard 深度下可能出现的接口关系图、ADR 草稿、`drift.md` 记录与上次快照的差异。

这些内容的目的不是替代 `README`，而是给**下一个会话的智能体**一份可 `git diff` 的「仓库地图」。团队若担心泄漏，应像对待内部设计文档一样做权限与脱敏，而不是指望技能自动过滤密钥——README 明确技能应跳过明显密钥文件，但终须人工复核。

### 常见失败与 README 建议

README Troubleshooting 节列出的典型问题包括：技能未加载（检查 `.claude/skills` 路径）、快照过旧（用 Consolidation 模式）、证据标签全部标成 verified（提示智能体重新阅读）、大仓库超时（缩小路径或改用 Minimal）。[1] 这些都是操作层提示，本次未在站内仓库复现。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 260" role="img" aria-label="智能体读仓库，写 docs/codebase-context，可选 Python 工具复核">
<rect x="40" y="90" width="150" height="70" rx="10" class="sem-surface" stroke-width="1"/>
<text x="115" y="120" text-anchor="middle" font-size="13" font-weight="600">代码仓库</text>
<text x="115" y="142" text-anchor="middle" font-size="11">读文件 / git</text>
<text x="205" y="125" font-size="20" fill="#185FA5">→</text>
<rect x="225" y="90" width="170" height="70" rx="10" class="sem-core" stroke-width="0.5"/>
<text x="310" y="120" text-anchor="middle" font-size="13" font-weight="600">智能体 + Skill</text>
<text x="310" y="142" text-anchor="middle" font-size="11">证据标签</text>
<text x="410" y="125" font-size="20" fill="#185FA5">→</text>
<rect x="430" y="90" width="250" height="70" rx="10" class="sem-good" stroke-width="0.5"/>
<text x="555" y="120" text-anchor="middle" font-size="13" font-weight="600">docs/codebase-context/</text>
<text x="555" y="142" text-anchor="middle" font-size="11">Markdown 快照</text>
<rect x="225" y="190" width="455" height="48" rx="8" class="sem-mute" stroke-width="1"/>
<text x="452" y="218" text-anchor="middle" font-size="12">可选 Python 3.9+：再生成 / 漂移 / 过期标记（标准库）</text>
</svg>
<figcaption>图 1：主路径不依赖 Python；脚本用于确定性复核 [1]。</figcaption>
</figure>

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 220" role="img" aria-label="Minimal Standard Full 三档深度">
<rect x="48" y="80" width="180" height="90" rx="10" class="sem-good" stroke-width="0.5"/>
<text x="138" y="110" text-anchor="middle" font-size="13" font-weight="600">Minimal</text>
<text x="138" y="132" text-anchor="middle" font-size="11">概览 / 架构 / 状态 / 树</text>
<rect x="270" y="80" width="180" height="90" rx="10" class="sem-core" stroke-width="0.5"/>
<text x="360" y="110" text-anchor="middle" font-size="13" font-weight="600">Standard</text>
<text x="360" y="132" text-anchor="middle" font-size="11">+ 接口与依赖图</text>
<rect x="492" y="80" width="180" height="90" rx="10" class="sem-warn" stroke-width="0.5"/>
<text x="582" y="110" text-anchor="middle" font-size="13" font-weight="600">Full</text>
<text x="582" y="132" text-anchor="middle" font-size="11">+ 漂移与决策清单</text>
</svg>
<figcaption>图 2：深度阶梯见 README；具体文件名以 SKILL.md 为准 [1]。</figcaption>
</figure>

## 可选 Python 工具链（README）

README 说明：可选脚本需 **Python 3.9+**，只用标准库，用于**确定性再生成、漂移检查、复核后过期标记、导出**；没有它也可以完成技能主流程。[1]

适用场景：

| 场景 | 技能主路径 | Python 脚本 |
| --- | --- | --- |
| 日常让智能体写快照 | 够用 | 可选复核 |
| CI 想比对两次快照 | 需另配流程 | 更适合 |

Windows 上可选 Python **尚未测试**（README 表）。[1]

## 适合谁

- 接手陌生仓库、要在几轮对话内建立地图的开发者。
- 要把上下文交给下一位智能体或同事的长期任务。
- 怀疑 README / ADR 与代码已经漂移、需要「只读审计」的团队。

## 兼容与实测范围（README 表）

README 诚实列出边界：[1]

| 项目 | 说明 |
| --- | --- |
| 意图支持 | 支持 Agent Skills 的编程智能体 |
| 完整流程已测 | macOS + Cursor；合成 TS / Go / Python；Minimal |
| 安装命令已测 | Claude Code、Cursor、Codex |
| 列「尚未测试」 | 真实大型单体仓、Copilot / Gemini CLI 完整分析、Windows 上可选 Python |

**能装上 ≠ 在你的栈上跑通 Full 深度。** 关键项目建议先在目标智能体上试跑 Minimal。

### 其它限制（README 自述）

- 无 shell 时 Git 来源字段可能为空。
- 技能边界靠自觉，**不是沙箱**；应配合 IDE 批准流程。
- 非 Python 语言无同等语法分析，调用关系多标 inferred。
- 密钥扫描为模式匹配，不能保证穷尽。

本次未在本地项目运行，不评价生成准确度。GitHub API 星标数请求曾返回 403，正文不引 star 数。

## 主要来源与持续验证

资料核对至 **2026-12-23**（北京时间）。

1. [GitHub：shulabhb/repository_intelligence](https://github.com/shulabhb/repository_intelligence) 及 [README 原文](https://raw.githubusercontent.com/shulabhb/repository_intelligence/main/README.md)。
2. [Hacker News Algolia 检索](https://hn.algolia.com/api/v1/search?query=repository_intelligence&tags=story)，2026-12-22T22:22:53Z。

持续验证：后续版本是否扩大实测智能体；本仓实测后补目录与标签抽检。