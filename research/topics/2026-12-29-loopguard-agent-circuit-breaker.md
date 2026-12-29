---
title: LoopGuard：面向 AI 智能体的零依赖 HTTP/SSE 流式 LLM 断路器
category: topics
date: 2026-12-29
time: 11:30
tags: [LoopGuard, 断路器, AI 智能体, Claude Code, Cursor, LangGraph, 开源]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: LoopGuard（forlayo/loopguard，MIT）是零依赖的 HTTP 与 SSE 流式断路器，面向 Claude Code、Cursor、LangGraph、n8n 等智能体工作流。它在请求发出前约 3 毫秒内检测 A→A→A 重复工具调用与 A↔B 乒乓振荡，并以不可重试的 HTTP 402 终止循环，避免 SDK 对 429 的自动退避重试继续烧额度。支持按路径前缀隔离项目花费、5 分钟燃烧速率上限、美元硬顶与远程 Kill-Switch，可选 Slack、Discord、Telegram Webhook 告警。
tldr: 一行 npx 启动本地代理，通过改写 ANTHROPIC_BASE_URL 或 OPENAI_BASE_URL 接入，无需改 SDK。四条断路器：重复 tool_use 哈希、双动作乒乓、$/5min 速率、项目美元上限。状态仅存内存，开源 CLI 不含 24/7 托管与虚拟密钥；作者提供 LoopGuard Cloud 作为付费托管选项。适合自管 API Key、担心夜间智能体死循环的开发者与小团队。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

LoopGuard 是 GitHub 用户 forlayo 发布的开源项目，定位为零依赖的 HTTP 与 SSE 流式 **LLM 断路器（circuit breaker）与 Kill-Switch**，面向 Claude Code、Cursor、LangGraph、n8n、OpenAI 与 Anthropic 等智能体场景。仓库声明在 **小于 3 毫秒** 的预检阶段拦截失控的工具调用循环（`A → A → A` 与 `A ↔ B` 乒乓），用 **不可重试的 HTTP 402** 终止请求，避免官方 SDK 把 `429 Too Many Requests` 当作可退避重试从而继续消耗 Token。[1]

仓库地址：[github.com/forlayo/loopguard](https://github.com/forlayo/loopguard)。许可证 **MIT**。

## 解决什么问题

README 列出三类痛点：[1]

1. **组织级额度被单任务拖垮。** 一个后台编码智能体或错误配置的 Webhook 在凌晨循环调用，会耗尽整个 OpenAI/Anthropic 组织的月度上限，连带影响共用同一组织的生产客户。
2. **可观测工具偏事后。** Langfuse、LangSmith、Helicone 等擅长复盘「周一早上为何花了 318 美元」，无法在中途打断递归工具环。
3. **`429` 会触发自动重试。** 常规定速返回 429，官方 SDK 与编码智能体会退避后继续请求；LoopGuard 用 **402** 让循环干净停止，不再向上游计费。

## 快速开始

要求 Node.js **≥ 18.18**，可直接 npx 运行，无需安装依赖：[1]

```bash
npx github:forlayo/loopguard --port 8787 --max-usd 15 --max-5min 2.5 --max-loop 3
```

把智能体指向带项目前缀的本地代理（不改 SDK，只改 Base URL）：[1]

```bash
# Anthropic / Claude Code
export ANTHROPIC_BASE_URL="http://127.0.0.1:8787/anthropic/repo-checkout"

# OpenAI / Cursor / LangGraph / n8n self-hosted
export OPENAI_BASE_URL="http://127.0.0.1:8787/openai/client-acme/v1"
```

路径前缀（如 `/anthropic/<project>` 或 `/openai/<project>/v1`）为每个项目隔离花费计数、5 分钟窗口速率（`$/5m`）与手动远程 Kill-Switch。[1]

## 四条内置断路器

1. **直接工具环（A→A→A）。** 对 `messages[]` 中 assistant 的 `tool_use`（Anthropic）与 `tool_calls`（OpenAI）做参数 JSON 规范化与 SHA-256 哈希，检测连续相同调用；README 称不存储完整 prompt、不需要 Redis。[1]
2. **乒乓振荡（A↔B）。** 捕获在两个动作间无进展来回切换的模式（例如 `apply_patch` 与 `pytest` 失败循环）。[1]
3. **燃烧速率（$/5 min）。** 限制短时间并行子智能体或突发流量冲顶。[1]
4. **硬美元上限 + 远程 Kill-Switch。** 管理接口示例：[1]

```bash
curl http://127.0.0.1:8787/admin/status
curl -X POST http://127.0.0.1:8787/admin/kill/client-acme
curl -X POST http://127.0.0.1:8787/admin/resume/client-acme
```

可选 `--webhook` 向 Slack、Discord 或 Telegram 推送断路触发告警。[1]

## 适合谁

- 在本地或自托管环境跑 **Claude Code、Cursor、LangGraph、n8n** 等，并共用组织 API Key 的开发者与小团队。
- 需要 **按项目/客户隔离额度**、防止单一智能体任务夜里循环的 AI 代理商（agency）。
- 能接受 **本地进程或自备 24/7 服务器** 托管代理的用户；若使用 n8n Cloud、Make.com、Vercel 等无长期常驻主机的平台，README 指向作者提供的 **LoopGuard Cloud** 托管服务（付费，与 MIT 开源 CLI 并列）。[1]

## 限制与开源/云差异

| 能力 | 开源 CLI（本仓库） | LoopGuard Cloud（作者托管） |
| --- | --- | --- |
| A→A→A 与 A↔B 断路 | ✅ MIT | ✅ 边缘节点 |
| 零缓冲 SSE 流式 | ✅ | ✅ + 零保留声明 |
| n8n Cloud / Make 等免运维 HTTPS | ❌ 需自管 TLS 与常驻 | ✅ 虚拟端点 |
| 虚拟密钥、按月/日额度 | ❌ 透传 Header | ✅ |
| Telegram/Slack 一键暂停按钮 | Webhook 告警 | ✅ 交互按钮 |

开源版花费账本 **仅存内存**，进程退出即丢失；无客户账单 CSV/PDF 导出。[1] 402 中断是否被某一特定客户端/SDK 版本正确视为不可重试，需在各自环境实测。仓库提供 `npm test` 自动化循环模拟测试，需 clone 后本地运行。[1]

## 持续验证

- 各 coding agent 对 HTTP 402 的默认处理是否与「零重试」设计一致。
- 多租户路径前缀与真实 OpenAI `v1` 路径拼接是否覆盖全部兼容端点。
- 开源 CLI 与 Cloud 版本功能差距是否随发布缩小。

## 来源

1. [GitHub：forlayo/loopguard README](https://github.com/forlayo/loopguard)，2026-12-29 读取。