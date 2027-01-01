---
title: Awesome Agent Orchestrators：按用途整理的智能体编排工具清单
category: topics
date: 2027-01-01
time: 11:10
tags: [Awesome Agent Orchestrators, AI 智能体, 编排器, 编程智能体, 开源, 资源整理]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: Awesome Agent Orchestrators（GitHub andyrewlee/awesome-agent-orchestrators）是一份精选清单，收录用于编排智能体的开源和源码可用工具，并按使用方式分成并行编程智能体、多智能体群、自主循环、自主任务、基础设施和个人助理等类别。清单另设 Resting 区，放置一段时间内没有推送的项目。适合已经同时使用多个编程智能体、需要挑选调度和审查工具的开发者。
tldr: 清单本身是目录，不提供运行环境；每个条目附一句说明和仓库链接，部分标注许可证和支持的智能体。网页版 agent-orchestrators.com 提供每个工具的更多信息。清单更新频繁，条目的活跃状态和功能以各项目仓库为准。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

**Awesome Agent Orchestrators** 是托管在 GitHub 的一份精选清单：[https://github.com/andyrewlee/awesome-agent-orchestrators](https://github.com/andyrewlee/awesome-agent-orchestrators)。README 把它定义为“一份用于编排智能体的开源和源码可用工具精选清单”，并提供网页版 [agent-orchestrators.com](https://agent-orchestrators.com)。仓库采用 CC0-1.0 许可。[1][2]

## 它是什么

清单按“你想让智能体做什么”来分类，开头就给出了几类典型需求：[1]

- 同时运行多个智能体，并逐个审查它们的改动。
- 人不在时，让一个智能体围绕一个目标持续工作，直到验证通过。
- 让多个智能体自己拆分一项大任务。
- 通过聊天消息给智能体派活，不用打开专门的工具。
- 自己搭建编排器。

2027 年 1 月 1 日读取 README 时，各类别的条目数量如下（按 README 中以“- [”开头的条目统计）：

| 类别 | 收录内容 | 条目数 |
| --- | --- | --- |
| Parallel Coding Agents — Terminal (TUI/CLI) | 在终端里并排运行和监督多个智能体会话，常用 tmux 面板、git worktree 和终端界面 | 42 |
| Parallel Coding Agents — Desktop & Web | 同样的并行会话工作流，做成桌面应用或浏览器、手机可用的面板，带改动审查和合并 | 178 |
| Multi-Agent Swarms | 多个分工不同的智能体相互协调、沟通和分派任务，朝共同目标推进 | 59 |
| Autonomous Loop Runners | 围绕一个目标反复执行，直到验证通过 | 17 |
| Autonomous Task Runners | 由 issue 队列、看板或定时任务驱动，无人值守地运行并把状态同步回去 | 36 |
| Agent Infrastructure & Primitives | 控制平面、协调协议、harness 适配器和运行时 | 67 |
| Personal Assistants | 常驻运行、跨会话记忆、从聊天中接收任务的个人助理，工作不限于写代码 | 60 |
| Resting | 最近几个月没有推送的项目观察名单，恢复活跃后移回上面的类别 | 20 |

## 适合谁

- 已经同时开着 Claude Code、Codex、Gemini CLI 等多个编程智能体，想找工具统一查看状态、审查改动的开发者。
- 想让智能体在夜间或离开电脑时继续处理任务，需要循环执行或从 issue 队列领取任务的团队。
- 准备自己开发编排工具，想先了解已有控制平面、协议和运行时的工程师。

不太适合只使用一个智能体、没有并行需求的人；对他们来说，清单里的多数工具解决的问题暂时不会出现。

## 怎么用

1. 先按上表确定自己的需求属于哪一类，再只看对应类别。
2. 阅读条目的一句话说明。说明通常写明工具形态（终端、桌面、网页）、支持哪些智能体，部分条目附许可证。例如终端类的 agent-deck 被描述为“一个终端界面覆盖 Claude Code、Codex、Gemini 和 OpenCode 的会话，显示实时状态并支持恢复”。[1]
3. 打开条目链接进入项目仓库，核对最近提交时间、安装方式和许可证。
4. 需要更多介绍时，查看网页版 agent-orchestrators.com。

几个可以对照的例子：[1]

| 工具 | 类别 | README 中的描述要点 |
| --- | --- | --- |
| agent-manager | 终端并行 | 实时状态的 tmux 界面，可在终端内审查改动并把逐行评论发回智能体 |
| ADE | 桌面与网页并行 | 本地优先的桌面应用，使用隔离的 git worktree，在桌面、网页和 iPhone 间同步，AGPL |
| bernstein | 自主循环 | 协调环节不调用模型，编排本身不消耗 token，用测试验证并自动提交 |
| Aixle Flow | 自主任务 | 自托管看板，卡片进入某一列就启动持久化工作流，可从定时任务、Slack、issue 触发 |
| Agent Barn | 基础设施 | Apache-2.0 的智能体控制平面，团队可在 Slack、Teams 等渠道与智能体对话 |

## 限制与边界

- **清单是目录，不是评测。** 条目说明来自清单维护者的概括，没有统一的性能测试或安全审查。是否适合自己的环境，需要到项目仓库核实。
- **活跃度会变化。** Resting 区的说明写着“最近几个月没有推送的项目（检查于 2026-07-28）”，其中一些已标注归档。这个检查日期较早，其他类别中的项目也可能已经停止维护。[1]
- **许可证各不相同。** 清单本身是 CC0，但收录的工具有 MIT、Apache-2.0、AGPL 等不同许可，商用或二次分发前要看各项目的许可证。
- **“源码可用”不等于开源。** 清单标题写明收录开源和 source available 工具，后者的使用限制可能更多。

## 持续验证

- 各类别条目数量和 Resting 区的检查日期是否更新。
- 常用条目对应的项目是否仍在维护。

## 来源

1. [GitHub: andyrewlee/awesome-agent-orchestrators README](https://github.com/andyrewlee/awesome-agent-orchestrators/blob/main/README.md)，2027-01-01 读取。
2. [GitHub API：andyrewlee/awesome-agent-orchestrators 仓库信息（许可证 CC0-1.0）](https://api.github.com/repos/andyrewlee/awesome-agent-orchestrators)，2027-01-01 读取。
3. [agent-orchestrators.com](https://agent-orchestrators.com)
