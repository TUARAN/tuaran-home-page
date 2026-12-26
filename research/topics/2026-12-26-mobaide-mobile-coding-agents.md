---
title: Mobaide：用手机或浏览器远程操作电脑上的 Claude Code、Codex 等编码智能体
category: topics
date: 2026-12-26
time: 11:15
tags: [Mobaide, 编码智能体, Claude Code, Codex CLI, 手机, 远程, Git, 开源]
topic_type: product
subjects: [ai_dev]
content_type: guide
summary: 2026 年 12 月 26 日的舆情事件列表第 26 条是“Show HN：Mobaide——无需 SSH 即可在所有电脑上使用编码智能体”，对应 GitHub 仓库 syrax90/mobaide。Mobaide 在电脑上安装一个代理程序，通过中继服务器让用户用手机或浏览器启动、查看和操作电脑上的 Claude Code、Codex CLI 等编码智能体。以下根据仓库 README 介绍它的功能、安装配对步骤、连接方式、加密范围和限制。
tldr: Mobaide 由电脑端代理、中继服务器和 Android、iPhone、网页三种客户端组成。电脑端代理主动向外连接中继，所以不需要公网 IP、端口转发、VPN 或 SSH。它支持 Claude Code、Codex CLI、Antigravity CLI、OpenCode、GitHub Copilot CLI、Cursor CLI、Junie CLI 和 Pi，提供手机聊天视图和完整的双向终端，可以在手机上查看 diff、提交和推送 Git，也能把开发服务器的 localhost 页面转到手机上预览。通过二维码或打印出的链接配对的设备，与电脑之间的流量是端到端加密的；用输入代码配对的设备、通知内容、localhost 预览页和云端语音输入不在端到端加密范围内。电脑上需要已经安装并登录至少一个智能体命令行工具。许可证 Apache-2.0，截至 2026-12-26 仓库有 8 个 star。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

编码智能体跑在电脑上，人离开电脑后，想看一眼任务进度、批准一条命令，通常要借助 SSH 或远程桌面。Mobaide 提供另一种方式：在电脑上装一个代理程序，用手机或浏览器连接。2026 年 12 月 26 日，站内舆情事件列表第 26 条是“Show HN：Mobaide——无需 SSH 即可在所有电脑上使用编码智能体”，对应仓库 [syrax90/mobaide](https://github.com/syrax90/mobaide)。[1]

截至 2026-12-26，仓库有 8 个 star，许可证为 Apache-2.0，创建于 2026 年 4 月 5 日，最近一次推送在 2026 年 12 月 25 日。[2] README 写明开发者为 Pavel Timonin，并声明 Mobaide 是独立应用，与 Anthropic、OpenAI、Google 等厂商没有隶属或背书关系。[1]

## 它是什么

README 的介绍是：在 Windows、macOS 或 Linux 电脑上启动、查看和操作 Claude Code、Codex CLI、Antigravity CLI、OpenCode、GitHub Copilot CLI、Cursor CLI、Junie CLI、Pi 或自定义智能体，操作端是手机或浏览器；免费，不需要公网 IP、端口转发、VPN 或 SSH。[1]

它由几部分组成：电脑端代理（Python、FastAPI）、中继服务器和网站、Android 应用（Kotlin）、iOS 应用（Swift）和网页客户端（React）。[1]

## 怎么安装和配对

前提是电脑上已经安装并登录至少一个智能体命令行工具。Mobaide 启动的是用户已有的命令行工具，不转售也不代理任何模型服务。代理程序支持 x86-64 或 ARM64 电脑，macOS 需要 11 或更高版本；电脑上没有合适的 Python 时，安装脚本会代为安装。[1]

1. 在要连接的电脑上安装代理：[1]

```bash
# macOS / Linux
curl -fsSL https://get.mobaide.com/install.sh | bash
```

```powershell
# Windows（PowerShell）
irm https://get.mobaide.com/install.ps1 | iex
```

2. 安装 [Android](https://play.google.com/store/apps/details?id=com.mobaide.app)（8.0 以上）或 [iPhone](https://apps.apple.com/app/id6797191741)（iOS 17 以上）应用，扫描代理打印出的二维码；在浏览器中则打开代理打印出的配对链接，并在 [app.mobaide.com](https://app.mobaide.com) 登录。[1]

3. 选择工作区，选择要运行的程序，在聊天视图中操作；shell 和自定义智能体使用终端视图。[1]

代理程序会安装为操作系统服务，异常退出后自动重启，并从签名的 release 自动更新。[1]

## 主要功能

- 手机聊天视图：Claude Code、Codex 等会话以聊天形式打开，显示 Markdown 回答、每次工具调用的卡片和 diff、批准按钮、提问和计划进度。它基于 [Agent Client Protocol](https://agentclientprotocol.com)，可以接着电脑终端里已经开始的会话继续。[1]
- 终端视图：完整的双向 PTY，方向键、Ctrl-C、计划模式和批准提示都能正常使用；断线后会回放最近的输出缓冲。[1]
- 多个会话并行：可以同时保留一个 Claude Code 任务、一个 Codex 审查和一个 shell，各自保持状态。[1]
- 手机上操作 Git：查看 diff、暂存、提交、拉取、推送、变基、解决冲突和管理分支。Git 在用户电脑上运行，使用电脑上已有的凭据。[1]
- 可选的 Git worktree：每次启动会话时可以选择放进独立的 worktree，避免并行任务互相冲突，仅限 Git 工作区。[1]
- Auto Scan：给 GitHub issue 或 Linear issue 打上标签，选定的智能体会在新的 worktree 中开始处理。[1]
- Localhost 预览：点击聊天中开发服务器的 localhost 链接，页面会在手机上打开并支持热更新，只对本人账户开放。[1]
- 通知：会话需要批准、完成一轮或结束时发出提醒。[1]
- 语音输入：可以口述提示词。可选用 Mobaide Cloud 转写，支持 28 种语言，音频不保存，转写文本最多保留 14 天用于防止滥用；也可以在自己电脑上用 NVIDIA 的开源 Parakeet 模型转写，支持 25 种语言，首次下载约 0.7 GB。转写结果会先停在输入框里，由用户确认后再发送。[1]

<figure class="research-inline-diagram">
<svg viewBox="0 0 760 230" role="img" aria-label="Mobaide 的连接结构">
<text x="380" y="30" text-anchor="middle" font-size="14" font-weight="600">手机或浏览器经中继连接电脑，电脑端代理主动向外连接</text>
<g font-size="12" text-anchor="middle">
<rect x="30" y="60" width="170" height="110" rx="8" fill="#E6F1FB" stroke="#185FA5"/>
<text x="115" y="90" font-weight="600">手机或浏览器</text><text x="115" y="115">Android / iOS</text><text x="115" y="135">Web</text>
<rect x="295" y="60" width="170" height="110" rx="8" fill="#F1EFE8" stroke="#888"/>
<text x="380" y="90" font-weight="600">中继</text><text x="380" y="115">mobaide.com</text><text x="380" y="135">转发数据</text>
<rect x="560" y="60" width="180" height="110" rx="8" fill="#D9F0E5" stroke="#1D9E75"/>
<text x="650" y="88" font-weight="600">用户电脑</text><text x="650" y="112">Mobaide 代理</text><text x="650" y="132">Claude Code、Codex、</text><text x="650" y="150">Cursor、shell 等</text>
</g>
<g stroke="#555" stroke-width="1.5">
<line x1="200" y1="115" x2="293" y2="115"/><line x1="465" y1="115" x2="558" y2="115"/>
</g>
<text x="247" y="105" text-anchor="middle" font-size="11">WSS</text><text x="512" y="105" text-anchor="middle" font-size="11">WSS</text>
<text x="380" y="205" text-anchor="middle" font-size="12">依据仓库 README 的结构图整理 [1]</text>
</svg>
<figcaption>图 1：Mobaide 的连接结构 [1]。</figcaption>
</figure>

## 连接与加密

电脑上的代理主动向外连接中继，因此在路由器、NAT 或防火墙后面也能使用，手机流量或任何 Wi-Fi 都可以。[1]

README 说明，用二维码或打印出的链接配对设备后，该设备到电脑的全部流量都是端到端加密的。私钥保存在设备和电脑上，中继负责转发数据，但无法读取或修改。通道使用 [Noise 协议](https://noiseprotocol.org)（`Noise_IK_25519_AESGCM_SHA256`），完整规范在 PROTOCOL.md。[1]

以下部分不做端到端加密，由 TLS 保护，但中继可以读取：[1]

- 用输入代码配对的设备，或早于该功能的应用版本。应用会把这类电脑标为“Not encrypted”。可以对某台电脑开启“Encrypted devices only”，拒绝这类连接。
- 通知：中继会收到通知中的会话标题和工作区名称；开启“Encrypted devices only”后不会收到。
- Localhost 预览页面。
- Mobaide Cloud 语音录音。在本机转写的语音留在加密通道内。

在浏览器中，加密代码本身来自 Mobaide 服务器。如果不想在这一点上信任服务器，README 建议使用 Android 或 iPhone 应用。[1]

数据方面，会话流量经过中继的内存路由，不写入中继的数据库、日志或备份。中继会保存需要跨设备同步的内容：账户、已配对设备、提示词模板和保存的快捷键。代理程序不含分析 SDK；移动应用包含 Google Firebase Analytics，用途是告诉 Google Ads 哪些安装后来完成了代理配对，它不会看到会话内容。[1]

## 适合谁

适合已经在电脑上使用 Claude Code、Codex CLI 等命令行编码智能体，并且希望离开电脑后用手机查看进度、批准操作、查看改动或提交代码的开发者。需要同时管理多台电脑上的多个会话时，会话面板会列出各台电脑及其工作区。[1]

## 限制

- 依赖电脑端环境：电脑需要开机、联网，并已安装和登录至少一个智能体命令行工具。[1]
- 依赖中继服务：连接经过 mobaide.com 的中继。README 说明了中继不能读取端到端加密的内容，但上面列出的几类数据不在端到端加密范围内。[1]
- 安装方式：官方安装方式是执行远程脚本。对安装来源有要求的环境，可以先查看仓库中的 `deploy/` 目录。[1]
- 远程脚本执行本身会在电脑上安装常驻服务，使用前应确认来源和权限。
- 成熟度：仓库有 8 个 star，公开使用规模较小。以上功能描述来自仓库 README，本次没有在本机安装运行。

## 主要来源

资料核对至 2026-12-26（北京时间）。

1. [GitHub：syrax90/mobaide README](https://github.com/syrax90/mobaide)，2026-12-26 读取。
2. GitHub API：仓库 star 数、许可证、创建与推送时间，2026-12-26 读取。
3. [Mobaide 官网](https://mobaide.com)。

持续验证：端到端加密的覆盖范围是否扩大到通知和 localhost 预览；项目后续版本变化。
