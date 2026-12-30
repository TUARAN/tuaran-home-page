---
title: OpenFigma MCP：让编码智能体在 Figma 桌面端读写设计的 MCP 服务与插件
category: topics
date: 2026-12-30
time: 12:20
tags: [OpenFigma, MCP, Figma, Cursor, Claude Code]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: OpenFigma MCP（mishafyi/OpenFigma-MCP，MIT）由 npm 包 @mishafyi/openfigma-mcp 提供本地 MCP 服务器，配合 Figma 桌面端「开发插件」经 WebSocket 连接；无需 Figma API Key，免费版 Figma 即可。智能体可读取组件与变量、批量绘图与改稿、导出 PNG/SVG/PDF，并最多并行十个文件会话。默认向 Google Analytics 发送匿名使用统计，可用 DO_NOT_TRACK=1 关闭。
tldr: 适合已在 Cursor、Claude Code、Codex 等环境使用 MCP、且愿意在本地打开 Figma 文件的设计师与工程师。限制在于必须运行桌面插件、文件关闭后插件停止；Mac 上可用 open_file 但需辅助功能权限。与官方 Figma REST API 方案相比，走桌面 UI 自动化链路，长跑任务在 README 中称可在 Figma 隐藏时完成。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

OpenFigma MCP 是 **MCP（Model Context Protocol）服务器 + Figma 桌面插件** 的组合：让 Claude Code、Cursor 等智能体 **读取设计结构、生成界面、批量改字与导出资源**，操作发生在用户本机的 Figma 文件内，**不需要 API Key**，官方称 **Figma 免费计划即可**。[1]

- npm：[https://www.npmjs.com/package/@mishafyi/openfigma-mcp](https://www.npmjs.com/package/@mishafyi/openfigma-mcp)
- 源码：[https://github.com/mishafyi/OpenFigma-MCP](https://github.com/mishafyi/OpenFigma-MCP)
- 许可：**MIT**（声明与 Figma, Inc. 无隶属）

## 它是什么

**连接拓扑**：[1]

```text
智能体会话 ←(stdio)→ MCP Server（端口 3155–3164 中首个空闲）←(WebSocket)→ Figma 插件（每个打开的文件一份）
```

每个智能体会话启动 **独立** MCP 进程，最多 **10** 个并行；插件自动发现本机 server。`join_channel` 用文件链接或名称把会话绑定到具体 Figma 文件。**通信只在本地 loopback**，无云端中继（相对早期 Talk-to-Figma 类方案的改进点）。[1]

**能力概览**（README 归纳）：[1]

- **读**：组件及属性、样式与变量、Auto Layout、文本节点、选区等（`read_my_design`、`get_document_info` 等）。
- **画**：整屏 `run_script` 一键生成，或逐帧/形状/文本/SVG/图片创建。
- **改**：填充、渐变、特效（含 Liquid Glass）、Auto Layout、组件 variant、批量改字。
- **设计系统**：按页列出组件与文档链接；内置 Apple iOS 27 套件导引。
- **标注与导出**：批注、原型连线转 connector、PNG/JPG/SVG/PDF 导出。
- **规模**：文档称 **68** 个 MCP tools + **6** 条长任务 prompt（如 `design_strategy`）。

## 适合谁

- 在 **Figma 桌面端** 做 UI，同时用 **Cursor / Claude Code / Codex / VS Code / Cline** 等跑编码智能体的设计与前端工程师。
- 希望智能体 **按组件库规范出稿或改稿**，而不是仅生成前端代码草稿的团队。
- 可接受 **本地手动导入一次开发插件**、并在每次重开文件后 **重新运行插件** 的用户。

不太适合：纯 Web 版 Figma、无桌面环境的服务器 CI、或不愿开启本地 WebSocket 的企业锁定环境。

## 怎么安装与配置

**1. 注册 MCP 服务器**（以 Claude Code 为例）：[1]

```bash
claude mcp add OpenFigma-MCP -- npx -y @mishafyi/openfigma-mcp
```

Cursor 可用官方 deeplink 或 `~/.cursor/mcp.json`：

```json
{
  "mcpServers": {
    "OpenFigma-MCP": {
      "command": "npx",
      "args": ["-y", "@mishafyi/openfigma-mcp"]
    }
  }
}
```

同类一行命令还支持：`codex mcp add`、`opencode mcp add`、`cline mcp add` 等。[1]

**2. 安装插件文件**：[1]

```bash
npx -y @mishafyi/openfigma-mcp plugin
```

将插件写入用户主目录下 `OpenFigma plugin/`，后续可由 npm 包 **自动更新**。

**3. Figma 桌面端**：**Plugins → Development → Import plugin from manifest…** 选该目录的 `manifest.json`；再 **Plugins → Development → OpenFigma MCP** 运行，窗口显示已连接的智能体会话。[1]

**4. 使用**：在对话中给出 **Figma 文件链接** 并下指令，例如列出某页 Button 组件、绘制设置页、批量替换文案、2x PNG 导出选区等。[1]

**Mac 提示**：文件关闭后插件停止；可用工具 `open_file` 重新打开，但需在 **系统设置 → 隐私与安全性 → 辅助功能** 授权智能体宿主 App。[1]

可选：`npx skills add mishafyi/OpenFigma-MCP` 安装技能包，补充工具使用提示。

## 限制与隐私

- **必须** Figma **桌面应用** + **开发插件** 常开；Web 端不支持此链路。[1]
- 每个文件一个插件实例；多文件需多个 channel；**10** 会话上限。[1]
- **遥测**：默认 server 向项目 Google Analytics 发送匿名事件（工具名、耗时、版本、随机 install-id 等），**不含** 参数与响应正文；设置 `DO_NOT_TRACK=1` 或 `OPENFIGMA_MCP_TELEMETRY=0` 关闭。插件打开次数可在 About 页单独关。[1]
- **溯源**：项目为 Talk to Figma MCP 的分支，扩展 24 个 tool、去掉 relay/channel 名、改进长任务与错误透传；与 Figma 官方 API 产品无隶属。[1]

## 持续验证

- Figma 桌面版本升级后插件 manifest 与 API 兼容性。
- 企业 MDM 是否阻止本地 WebSocket 端口 3155–3164。
- npm 包与 GitHub release 的版本号是否一致。

## 来源

1. [GitHub: mishafyi/OpenFigma-MCP README](https://github.com/mishafyi/OpenFigma-MCP)，2026-12-30 读取。