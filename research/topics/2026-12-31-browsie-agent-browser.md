---
title: Browsie：供 AI 智能体使用的已登录浏览器与手机端人工确认资源整理
category: topics
date: 2026-12-31
time: 14:00
tags: [Browsie, 智能体, 浏览器自动化, 开源, 隐私]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: Browsie（GitHub mahdidaemon/browsie，MIT）在本地为每个智能体维护独立、可保持登录状态的浏览器环境，默认在敏感操作前暂停并请用户在手机端完成登录、验证码或「最后一击」确认。整理其安装架构、任务流、与 Browser Use / Playwright MCP 的差异、数据出境与 last-click 护栏边界。
tldr: 适合在自己电脑上重复执行需登录账号的网页任务、又希望保留人工门禁的团队。需要 Linux、或 macOS/Windows 下通过 VM/WSL 运行；勿将管理端暴露到公网。页面内容会发给所选 AI 引擎及可选的第三方点击/翻译服务，详见 docs/policy.md。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

**Browsie** 是开源项目 [mahdidaemon/browsie](https://github.com/mahdidaemon/browsie)：在 **用户自己的电脑** 上为 AI 智能体提供 **已登录的独立浏览器**，遇到登录、验证码或发帖/下单前的「最后一击」时，可在 **手机** 上接管页面，人工完成后智能体继续执行。[1]

- 仓库：[https://github.com/mahdidaemon/browsie](https://github.com/mahdidaemon/browsie)
- 许可：**MIT**（组件栈见 `NOTICE.md`，含 Neko、jev-ultrafast 等）

## 它是什么

**核心对象：**「Agent（智能体）」各自拥有浏览器 profile、账号 Cookie 与登录态；任务在 **容器内的一次性浏览器副本** 中运行，默认只把 **你亲手完成的登录** 与站点续期写回 agent profile。[1]

**典型交互：**[1]

```text
用户一句话下达任务 → AI 在已登录浏览器副本中操作
        ↓ 需登录 / 验证码 / 发布前确认
手机端打开等待页 → 用户完成 → 继续 → 输出「收据」（结果、文件、耗时等）
```

**可视化：**界面用「球」标示点击与输入位置；配置代理时可批量并发多页面（README 称公网场景下可隐匿源 IP，见 `docs/proxy.md`）。[1]

**默认安全闸：**在 Post、Send、Buy、Delete 等动作前暂停，展示待提交内容，用户 **Sign** 一次或亲自点击；规则基于英/法文关键词表，可在 `docs/policy.md` 关闭或调整，**非沙箱级隔离**。[1]

## 适合谁

- 已使用 **Claude Code、Codex、Gemini CLI、OpenCode** 等编码智能体，希望把「查站内后台、填表、抓列表」从一次性 Playwright 脚本升级为 **可重复、保登录** 的工作流。
- 愿意在 **本机或家庭实验室** 部署约 2.4GB 浏览器镜像，并接受 Mac/Windows 通过 Linux VM/WSL 运行的用户。[1]
- 需要 **人机回环** 合规场景：自动化做到 99%，关键提交由人签字。

不太适合：寻求完全托管、多租户云浏览器的 SaaS（README 指向 [Browser Use](https://github.com/browser-use/browser-use) 等）；只想在聊天里偶发打开网页（可用 [Playwright MCP](https://github.com/microsoft/playwright-mcp)）；不愿维护 Docker/Podman 与 Tailscale 内网暴露策略的团队。

## 怎么安装与使用

**Linux / macOS 一键脚本：**[1]

```bash
curl -fsSL https://raw.githubusercontent.com/mahdidaemon/browsie/main/install.sh | sh
```

**Windows 11：** PowerShell 执行 `install.ps1`；若无 WSL 会引导安装 Ubuntu 并可能需重启。[1]

安装会检查 git、Podman 或 Docker，按需安装 `uv`，将 Browsie 置于 `~/browsie` 并下载浏览器运行时。重复执行可用于更新。[1]

**CLI 示例：**[1]

```bash
bin/admin profile add work
bin/admin task add work "Read the 12 newest listings on example.com" --sites example.com
bin/admin claude 1
bin/admin skill install   # 让现有编码智能体调用 Browsie
```

手机访问：README 建议用 **Tailscale** 在内网提供 Web UI，并 **不要** 绑定公网地址——否则取得访问权者即控制已登录浏览器。[1]

**AI 引擎：**支持本机 Claude Code / OpenCode / Pi（自动发现）、通过 skill 的 CLI 智能体、OpenRouter 等 OpenAI 兼容 API、本机 Ollama/vLLM；告警可走 Telegram 或 ntfy（见 `docs/engines.md`）。[1]

## 与相近方案的对比（README 自述）

| 需求 | README 指向 |
| --- | --- |
| 云端一次性浏览器任务 | Browser Use |
| 代码内写 Playwright 自动化 | Stagehand |
| 聊天内浏览器工具 | Playwright MCP |
| 多账号队列 + 手机做人机步骤 | Browsie |

## 安全、隐私与局限

**数据留在哪：**登录态在本地；**所选 AI** 会收到任务与所读页面文本（含登录后页面）。可选 **Jev** 点击助手与接管页翻译服务也会接触页面内容；若全部选用本地模型，README 称页面内容可不离机。[1]

**外联：**项目会查询公网 IP、Google Chrome 版本号等；完整列表见 [docs/policy.md](https://github.com/mahdidaemon/browsie/blob/main/docs/policy.md)。[1]

**平台：**浏览器在 Linux 容器内无 GPU 绘制，以降低站点指纹检测；Mac 需 macOS 14+、8GB 内存起。[1]

**合规：**自动化可能违反部分网站服务条款；README 建议优先使用官方 API。[1]

**last-click 护栏：**非常规按钮文案或纯图标可能绕过英文/法文关键词表，不能替代人工审阅。[1]

## 持续验证

- 各宿主智能体 skill 与 `bin/admin skill install` 的版本兼容。
- 容器运行时（Podman/Docker）升级后浏览器镜像是否需重建。
- `docs/policy.md` 与 GDPR/企业 DLP 要求的映射（项目自述，非法律意见）。

## 来源

1. [GitHub: mahdidaemon/browsie README](https://github.com/mahdidaemon/browsie/blob/main/README.md)，2026-12-31 读取。