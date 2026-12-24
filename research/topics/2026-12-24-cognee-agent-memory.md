---
title: Cognee：给 AI 智能体加长期记忆的开源工具，安装、四种操作与无密钥用法
category: topics
date: 2026-12-24
time: 10:55
tags: [Cognee, 智能体记忆, 知识图谱, Claude Code, Codex, MCP, 开源工具]
topic_type: product
subjects: [ai_dev]
content_type: guide
summary: 2026 年 12 月 24 日的舆情事件中出现“Cognee：开源智能体记忆 SDK”。以下根据 Cognee 的 GitHub 仓库说明，介绍它是什么、适合谁、怎样安装和调用 remember、recall、improve、forget 四个操作，怎样接入 Claude Code、Codex 和 MCP 客户端，以及没有大模型 API 密钥时能用到哪一步，并列出 Postgres 图存储仍是演示功能等限制。
tldr: Cognee 是 Apache-2.0 许可的开源智能体记忆平台，把文档、代码和对话整理成可自托管的知识图谱，供智能体跨会话检索。要求 Python 3.10–3.14，用 uv pip install cognee 安装，默认读取 .env 中的 LLM_API_KEY。核心操作是 remember、recall、forget、improve；也可用 cognee-cli 命令行。没有密钥时，可以安装 cognee[gliner]，用本地小模型建图和检索，但 recall 返回的是匹配段落而非生成的答案。截至 2026-12-24，仓库约 3.4 万 star，最新版本 v1.6.18。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

用 AI 智能体写代码或处理资料时，一个常见的麻烦是：换一个会话，之前的决定、踩过的坑和项目背景都要从头再讲一遍。Cognee 想解决的就是这件事。它在 GitHub 上的介绍是“免费开源的 AI 记忆平台，让 AI 智能体拥有跨会话的持久长期记忆”，可以把文档、代码和对话变成一个可以自托管的知识图谱，供智能体搜索和复用。[1] 2026 年 12 月 24 日，站内舆情事件列表中有“Cognee：开源智能体记忆 SDK”一条，这里据此整理这个项目。

截至 2026-12-24，仓库 [topoteretes/cognee](https://github.com/topoteretes/cognee) 约有 3.4 万 star，许可证为 Apache-2.0，最新发布版本是 2026-12-23 发布的 v1.6.18。[2]

## 它是什么

Cognee 的工作方式，仓库说明分成四步：[1]

1. 存储：`remember` 接收文档、对话、代码、数据库记录，以及智能体在工作中获取的内容。带上 `session_id` 时，内容先写入快速的会话记忆。
2. 处理：把文本转成实体、关系和可搜索的片段，把代码转成符号和依赖关系的图，每个数据集对应一份永久记忆。
3. 提炼：会话结束时，`improve` 读取这次会话中的问题、回答和纠正，把其中的经验写进永久记忆，让下一次会话从上次学到的地方开始。
4. 取用：`recall` 根据问题选择检索策略，取出相关的图、向量或代码上下文，返回给智能体，或者返回一个生成的答案。

仓库说明提到，Claude Code 和 Codex 插件会自动运行这个循环：每一轮对话进入会话记忆，经验被提炼出来，在下一次会话开始时、以及遇到相关提示时再取回来。[1]

<figure class="research-inline-diagram">
<svg viewBox="0 0 760 210" role="img" aria-label="Cognee 的存储、处理、提炼、取用流程">
<g font-size="12" text-anchor="middle">
<rect x="20" y="60" width="150" height="70" rx="8" fill="#E6F1FB" stroke="#185FA5"/><text x="95" y="90" font-weight="600">存储 remember</text><text x="95" y="112">文档、对话、代码</text>
<rect x="210" y="60" width="150" height="70" rx="8" fill="#E6F1FB" stroke="#185FA5"/><text x="285" y="90" font-weight="600">处理</text><text x="285" y="112">实体、关系、片段</text>
<rect x="400" y="60" width="150" height="70" rx="8" fill="#D9F0E5" stroke="#1D9E75"/><text x="475" y="90" font-weight="600">提炼 improve</text><text x="475" y="112">会话经验写入永久记忆</text>
<rect x="590" y="60" width="150" height="70" rx="8" fill="#F2C9B8" stroke="#D85A30"/><text x="665" y="90" font-weight="600">取用 recall</text><text x="665" y="112">返回上下文或答案</text>
</g>
<g stroke="#185FA5" stroke-width="2"><line x1="170" y1="95" x2="208" y2="95"/><line x1="360" y1="95" x2="398" y2="95"/><line x1="550" y1="95" x2="588" y2="95"/></g>
<path d="M665 130 C665 175, 95 175, 95 132" fill="none" stroke="#888" stroke-dasharray="4 3"/>
<text x="380" y="190" text-anchor="middle" font-size="12">下一次会话从永久记忆中取回上次的经验 [1]</text>
</svg>
<figcaption>图 1：Cognee 记忆流程，按仓库说明绘制 [1]。</figcaption>
</figure>

## 适合谁

仓库说明列出了三类典型用途：[1]

- 搭建“公司大脑”：把文档、对话、工单、代码和智能体的工作放进共享记忆，让团队和智能体能把一个决定和背后的讨论、实现联系起来。
- 让智能体跨运行记住事情：保留项目上下文、过去的决定、修复方法和学到的规则。
- 让智能体扎根于特定领域：用自定义数据模型和本体，围绕应用需要的实体和关系组织记忆。

如果你只是偶尔和聊天机器人对话，不需要跨会话保留上下文，这类工具的价值不大。它更适合长期使用 Claude Code、Codex 等编程智能体，或者在自己的应用里需要持久记忆的开发者。

## 怎么用：安装与四个操作

仓库说明给出的快速开始要求 Python 3.10–3.14。[1]

```bash
uv pip install cognee
```

然后在运行目录下创建 `.env` 文件，写入大模型密钥，默认使用 OpenAI：

```bash
LLM_API_KEY="your_openai_api_key"
```

Cognee 会在导入时从当前目录或上级目录读取 `.env`。也可以换用 Anthropic、Gemini、Azure OpenAI、AWS Bedrock、Ollama、OpenRouter 以及其他兼容 OpenAI 接口的服务。[1]

Python 里的四个操作：

```python
import asyncio
import cognee

async def main():
    await cognee.remember("Cognee turns documents into AI memory.")
    await cognee.remember("User prefers detailed explanations.", session_id="chat_1")
    results = await cognee.recall("What does Cognee do?")
    await cognee.forget(dataset="main_dataset")

asyncio.run(main())
```

同样的流程也有命令行版本：[1]

```bash
cognee-cli remember "Cognee turns documents into AI memory."
cognee-cli recall "What does Cognee do?"
cognee-cli forget --all
```

想看看效果又不想下载模型或配置密钥，可以运行 `cognee-cli demo`，它会加载内置示例数据并做关键词搜索。打开本地界面用 `cognee-cli -ui`，界面启动需要 Node.js/npm，其中的 MCP 服务需要 Docker。[1]

## 接入编程智能体

仓库说明给出了插件安装方式：[1]

```bash
# Claude Code
claude plugin marketplace add topoteretes/cognee-integrations
claude plugin install cognee-memory@cognee

# Codex：先启用 hooks
codex features enable hooks
codex plugin marketplace add topoteretes/cognee-integrations --ref main
codex plugin add cognee@cognee
```

此外还有 OpenClaw 记忆插件；Cursor、Cline 等 MCP 客户端可以通过 Cognee MCP 接入；应用层则有 Python、TypeScript、Rust SDK 和 REST API。[1] 各插件具体记录哪些内容、怎样配置本地或远程记忆，需要看对应的集成说明。

## 没有 API 密钥能不能用

可以，但功能会少一些。安装 `cognee[gliner]` 后不设置 `LLM_API_KEY`，同样的 `remember` 和 `recall` 会用本地的 GLiNER 模型抽取图谱，并用本地嵌入模型做向量化，两者首次使用时会下载。区别在于，这时 `recall` 返回的是匹配的段落，而不是生成的答案。[1]

无密钥时可用的功能包括文本导入、图谱抽取、检索匹配段落和会话存储；依赖大模型的改进阶段会自动跳过。需要密钥的是生成答案，以及需要视觉或转写模型的媒体内容。[1] 仓库说明也提醒，内置的 GLiNER 抽取器是小模型流程的演示版本。[1]

## 部署与存储

本地演示可以用 Docker 运行预构建镜像：[1]

```bash
docker run --rm -it -p 8000:8000 \
  -e LLM_API_KEY="sk-..." \
  -e ENABLE_BACKEND_ACCESS_CONTROL=false \
  -v cognee_storage:/cognee-storage \
  cognee/cognee:main
```

说明中特别指出，`ENABLE_BACKEND_ACCESS_CONTROL=false` 是单用户、本地使用的设置；不这样设置时，API 默认是多租户模式，每次调用都需要认证用户。`--rm` 会在退出时丢弃容器内数据，所以要用命名卷保存记忆。[1] 从源码启动 API、界面和 MCP 服务时，默认端口分别是 8000、3000 和 8001。[1]

存储方面，仓库说明称从 cognee 1.0 起可以把整个记忆层放在一个 Postgres 实例上，但把 Postgres 当图存储目前是作为演示功能发布的，生产可用版本是需要授权的产品。[1]

## 限制与注意

- 完整功能依赖大模型 API，调用会产生相应的模型费用；无密钥模式只能返回匹配段落。[1]
- 仓库公布的 BEAM 记忆评测分数为：10 万 token 上下文 0.79，1000 万 token 上下文 0.67。说明同时提醒，两种设置使用了不同的对话、导入模型和检索选择流程，1000 万 token 的结果属于探索性结果，比较前应阅读方法说明。[1] 这些是项目方自己报告的数字。
- v1.6.12（2026-12-04）有一项破坏性变更：存放在对象存储上的数据库仅限 LanceDB 和服务器型数据库。[1]
- 以下内容依据仓库说明整理，未在本机安装运行。

## 主要来源

资料核对至 2026-12-24（北京时间）。

1. [GitHub：topoteretes/cognee README](https://github.com/topoteretes/cognee)，2026-12-24 读取。
2. GitHub API：仓库 star 数、许可证与 [Releases](https://github.com/topoteretes/cognee/releases)，2026-12-24 读取。
3. [Cognee 文档](https://docs.cognee.ai/)。

持续验证：后续版本的接口变化；Postgres 图存储是否转为正式功能。
