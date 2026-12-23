---
title: Repository Intelligence：给编程智能体留下可核对的架构记忆
category: topics
date: 2026-12-23
time: 10:42
updated: 2026-12-23T15:42:00+08:00
tags: [Repository Intelligence, Agent Skills, AI 编程智能体, 代码库上下文, 架构记忆, 开源]
topic_type: product
subjects: [ai_dev]
content_type: guide
summary: Repository Intelligence 是 MIT 许可的开源 Agent Skill，由智能体阅读仓库后在 docs/codebase-context/ 生成带证据标签的 Markdown 架构快照，可选 Python 标准库工具做漂移检查。README 宣称意图支持多种智能体，但完整无 Python 流程的实测目前主要是 macOS 上的 Cursor 与合成仓库。
tldr: 默认只写 docs/codebase-context/，不改业务代码。安装用 npx skills add，团队应钉版本或提交 SHA。证据分 verified_static、inferred 等标签。边界靠智能体遵守说明，不是沙箱。本次仅读 README，未在项目中实际运行。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

编程智能体换会话就丢上下文，Repository Intelligence 把「仓库长什么样、约定写在哪」固化成一组可版本控制的文档，并强制标注每条判断的证据强度。它是 **Skill**（说明 + 参考文件），不是常驻服务。

舆情链至 [github.com/shulabhb/repository_intelligence](https://github.com/shulabhb/repository_intelligence)。Hacker News Algolia 条目时间 2026-12-22T22:22:53Z（北京时间 12 月 23 日 06:22）。[2] 站内检索无同题旧稿。

![GitHub 仓库 Open Graph 预览卡片（1200×600）](/research-media/2026-12-23-repository-intelligence/01-github-social.png)

## 产出长什么样

分析完成后，默认写入 `docs/codebase-context/`，典型包括：[1]

| 文件层级 | 作用 |
| --- | --- |
| 概览入口 | 指向架构、状态、文件树 |
| 架构说明 | 模块关系、接口 |
| 当前状态 | 实现与测试覆盖结论 |
| 更深（Standard / Full） | 接口图、决策记录、漂移项 |

技能约定：**只在该目录写入**；不改代码、不跑服务、不碰数据；若要改 `.gitignore` 或 `AGENTS.md` 须先问。[1]

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 260" role="img" aria-label="Repository Intelligence 流程：智能体读仓库，写 docs/codebase-context，可选 Python 工具做再生成与漂移检查">
<rect x="40" y="90" width="150" height="70" rx="10" class="sem-surface" stroke-width="1"/>
<text x="115" y="120" text-anchor="middle" font-size="13" font-weight="600">代码仓库</text>
<text x="115" y="142" text-anchor="middle" font-size="11">读文件 / 可选 git</text>
<text x="205" y="125" font-size="20" fill="#185FA5">→</text>
<rect x="225" y="90" width="170" height="70" rx="10" class="sem-core" stroke-width="0.5"/>
<text x="310" y="120" text-anchor="middle" font-size="13" font-weight="600">智能体 + Skill</text>
<text x="310" y="142" text-anchor="middle" font-size="11">证据标签</text>
<text x="410" y="125" font-size="20" fill="#185FA5">→</text>
<rect x="430" y="90" width="250" height="70" rx="10" class="sem-good" stroke-width="0.5"/>
<text x="555" y="120" text-anchor="middle" font-size="13" font-weight="600">docs/codebase-context/</text>
<text x="555" y="142" text-anchor="middle" font-size="11">Markdown 快照</text>
<rect x="225" y="190" width="455" height="48" rx="8" class="sem-mute" stroke-width="1"/>
<text x="452" y="218" text-anchor="middle" font-size="12">可选 Python 3.9+：再生成 / 漂移 / 过期标记（仅标准库）</text>
</svg>
<figcaption>图 1：主路径不依赖 Python；脚本用于确定性复核，见 README [1]。</figcaption>
</figure>

## 证据标签（README 契约）

| 标签 | 含义 |
| --- | --- |
| verified_static | 读到了能支撑判断的代码 |
| inferred | 由命名或惯例推测 |
| unresolved | 取决于运行时 |
| test_present | 存在测试 |
| test_passed | 许可下观察到测试通过 |

弱模型可能标错标签；技能要求写覆盖范围（全量 / 抽样 / 跳过），大仓库会抽样并说明。[1]

## 安装与版本固定

项目目录执行：

```bash
npx skills add shulabhb/repository_intelligence
```

需要 Node.js。可加 `-g` 或 `--agent` 指定 Claude Code / Cursor / Codex。团队建议钉版本：

```bash
npx skills add shulabhb/repository_intelligence@v0.3.2 --skill repository-intelligence
```

或钉 40 位提交 SHA；`skills-lock.json` 记录引用与内容哈希。[1]

无 Node 时：克隆标签，把 `skills/repository-intelligence/` 复制到 `.claude/skills/` 或 `.agents/skills/`。[1]

## 三类典型用法（README）

| 用法 | 你在解决什么 | 提示方向（意译 README 示例） |
| --- | --- | --- |
| 接手陌生仓库 | 几分钟建立地图 | 请用 repository-intelligence 做标准深度分析 |
| 交接给下一位智能体 / 同事 | 上下文可携带 | 生成或刷新 `docs/codebase-context/` 快照 |
| 文档怀疑漂移 | 代码与记录不一致 | 只读 Audit，对照仓库与已有快照 |

模式、深度通常由技能根据仓库状态判断，也接受用户指定只读审查。

## 模式、深度与提示词入口

README 列模式（自动判断为主）：[1]

| 模式 | 典型场景 |
| --- | --- |
| Foundation | 尚无源码 |
| Discovery | 有代码、尚无快照 |
| Consolidation | 刷新已有快照 |
| Audit | 只读审查 / 交接 |

深度：默认 **Minimal**（概览 + 架构 + 状态 + 文件树）；Standard / Full 增加图表与决策文件。对智能体说 “Analyze my repository using repository-intelligence.” 即可启动，README 称不需要 Python。[1]

### 兼容与实测范围（摘自 README 表）

| 项目 | README 说明 |
| --- | --- |
| 意图支持 | 支持 Agent Skills 的编程智能体 |
| 完整流程已测 | macOS + Cursor；合成 TS / Go / Python 仓库；Minimal 深度 |
| 安装命令已测 | Claude Code、Cursor、Codex |
| 列「尚未测试」 | 真实大型单体仓、Copilot / Gemini CLI 完整分析、Windows 上可选 Python |

这张表说明：**能装上技能 ≠ 已在你的栈上跑通 Full 深度。** 交接关键项目前应在目标智能体上试跑 Minimal，再决定是否加深。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 220" role="img" aria-label="分析深度：Minimal 含四件套文档，Standard 和 Full 增加接口图与决策漂移项">
<rect x="48" y="80" width="180" height="90" rx="10" class="sem-good" stroke-width="0.5"/>
<text x="138" y="110" text-anchor="middle" font-size="13" font-weight="600">Minimal</text>
<text x="138" y="132" text-anchor="middle" font-size="11">概览 / 架构 / 状态</text>
<text x="138" y="150" text-anchor="middle" font-size="11">文件树</text>
<rect x="270" y="80" width="180" height="90" rx="10" class="sem-core" stroke-width="0.5"/>
<text x="360" y="110" text-anchor="middle" font-size="13" font-weight="600">Standard</text>
<text x="360" y="132" text-anchor="middle" font-size="11">+ 接口与依赖图</text>
<text x="360" y="150" text-anchor="middle" font-size="11">+ 决策摘要</text>
<rect x="492" y="80" width="180" height="90" rx="10" class="sem-warn" stroke-width="0.5"/>
<text x="582" y="110" text-anchor="middle" font-size="13" font-weight="600">Full</text>
<text x="582" y="132" text-anchor="middle" font-size="11">+ 漂移检测项</text>
<text x="582" y="150" text-anchor="middle" font-size="11">+ 更完整清单</text>
</svg>
<figcaption>图 2：深度阶梯为 README 概念分层；具体文件名以 SKILL.md 为准 [1]。</figcaption>
</figure>

## 限制（README 自述）

- 无 shell 时 Git 来源字段可能为空。
- 技能边界靠智能体自觉，**不是沙箱**；应配合 IDE 批准流程。
- 大仓库抽样；非 Python 语言无同等语法分析，调用关系多标 inferred。
- 密钥扫描为模式匹配，不能保证穷尽。
- 兼容表：Claude Code / Codex / Copilot / Gemini CLI 等在真实大仓库上的完整流程列「尚未测试」；安装动作在 Claude Code、Cursor、Codex 上测过；可选 Python 在 Windows 未测。[1]

本次未在本地项目运行，不评价生成准确度。GitHub API 星标数请求返回 403，正文不引 star 数。

## 主要来源与持续验证

资料核对至 **2026-12-23**（北京时间）。

1. [GitHub：shulabhb/repository_intelligence](https://github.com/shulabhb/repository_intelligence) 及 [README 原文](https://raw.githubusercontent.com/shulabhb/repository_intelligence/main/README.md)。
2. [Hacker News Algolia 检索条目](https://hn.algolia.com/api/v1/search?query=repository_intelligence&tags=story)，2026-12-22T22:22:53Z。

持续验证：后续版本是否扩大实测智能体列表；在本仓实测后补生成目录与标签抽检结果。