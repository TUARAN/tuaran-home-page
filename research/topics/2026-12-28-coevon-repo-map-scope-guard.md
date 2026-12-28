---
title: Coevon：不调用大模型的仓库架构地图，以及给 AI 编程智能体划定改动范围的守卫
category: topics
date: 2026-12-28
time: 11:15
tags: [Coevon, 仓库地图, 范围守卫, 编程智能体, 静态分析, MCP, Rust, 开源工具]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: Coevon 是 rockpunkgod 在 GitHub 发布的开源工具，Apache-2.0 许可证，核心用 Rust 编写，提供命令行、MCP 服务和 Windows、macOS、Linux 三套原生桌面窗口。它用本机静态分析把代码库画成可逐层下钻的架构地图，允许使用者指定 AI 可以改动的文件范围，并在改动之后生成白话报告，说明改了什么、影响哪里、是否越界、测试是否通过。README 称地图事实来自本机静态分析，首次生成地图不调用模型、不联网。截至 2026-12-28，最新版本为 v1.3.2，仓库有 10 个 star。
tldr: 一行脚本即可安装，macOS 和 Linux 用 curl 安装到 ~/.local，Windows 用 PowerShell。常用命令包括 coevon map . 画地图、coevon report --allow <路径> --test "<测试>" 出验收报告、coevon trace 从报错定位代码、coevon init --agents 接入 Claude Code、Codex 或 Cursor。编辑守卫会拦截 Codex 和 Claude Code 对范围外文件的直接编辑，范围外的其他改动在报告和提交检查时被发现。已知边界包括：AI 通过终端命令做的修改无法提前拦截，提交检查可以被人主动跳过，运行时才决定的调用可能不在地图上；对外分发的便携安装包尚未代码签名，Mac 版未做苹果公证。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

Coevon 是一个围绕 AI 编程工具工作的开源工具，README 把它描述为共享模型交互（Shared Model Interaction，SMI）的 harness：把任意代码库变成可以阅读、点击下钻的地图，帮助使用者说明哪些部分可以改，并用白话报告 AI 工具做了什么。地图依据的事实来自本机静态分析。它可与 Claude Code、Codex、Cursor 等工具配合，支持 Windows、macOS 和 Linux。[1]

仓库地址为 [github.com/rockpunkgod/coevon](https://github.com/rockpunkgod/coevon)，许可证 Apache-2.0，项目主页为 [rockpunkgod.github.io/coevon](https://rockpunkgod.github.io/coevon/)。仓库创建于 2026 年 11 月 26 日（北京时间），截至 2026-12-28 上午有 10 个 star、1 个 fork，最新发布版本为 v1.3.2（2026-12-27 发布）。[2][3]

## 解决什么问题

README 列出的痛点包括：架构图画完就开始过时；改一个函数或审查大的拉取请求时，影响范围难以看清；AI 智能体悄悄修改范围外的文件，或对自己的工作直接放行；多个智能体在同一工作区互相冲突。[1] 中文 README 把对应能力概括为三件事：看得懂、改得稳、验得明。[4]

- **看得懂。** 地图上的每一步都连着真实代码。`coevon trace` 从报错、网址或调用栈追到对应代码行。桌面版可以按需让使用者选择的小模型把功能讲成日常语言。[1]
- **改得稳。** 允许改动的功能显示为绿色，锁定的显示为红色。Codex 和 Claude Code 直接编辑范围外文件会被拦下；通过其他方式改动的文件，提交检查会阻止其进入提交。桌面版可以先在独立副本里试改，合入后也能一键撤销。[1]
- **验得明。** `coevon report` 适用于任何工具做出的改动，说明改了什么、哪些地方用到它、是否留在允许的文件范围内、测试是否通过、哪些地方需要人工检查。Claude Code 和 Codex 可以在每次任务结束时自动生成这份报告。[1]

为了减少智能体读取的内容，`entry`、`blast` 和 `slice` 默认每次返回 500 字节，索引只重读改过的文件。MCP 是可选接入方式。[1]

## 安装

一行安装会下载发布包、校验 SHA-256，并为当前用户安装命令行、原生桌面应用和代码读取器，不需要 sudo、Rust 或 Python。[1]

```sh
# macOS / Linux
curl -fsSL https://rockpunkgod.github.io/coevon/install.sh | sh
```

```powershell
# Windows PowerShell
irm https://rockpunkgod.github.io/coevon/install.ps1 | iex
```

升级时再运行一次同样的命令。卸载命令为 `curl -fsSL https://rockpunkgod.github.io/coevon/install.sh | sh -s -- --uninstall`。Windows 也可以下载便携 ZIP，用其中的 `coevon-install.exe` 安装到独立目录。[4]

桌面窗口在 Windows 上使用 WinUI，macOS 上使用 AppKit，Linux 上使用 GTK 4，共用一个引擎。Linux 桌面版需要 GTK 4.14 和 libadwaita 1.5，对应 Ubuntu 24.04、Debian 13、Fedora 40 或更新版本。[1]

## 基本用法

首次运行不需要配置文件，也不需要登录 AI 账号：[1]

```sh
coevon map .                                       # 画出项目并打开地图
coevon report --allow src/orders --test "npm test" # 改了什么、影响哪里、是否越界
```

`coevon map .` 会在浏览器中打开可下钻的地图页面，界面支持六种语言，不会向仓库写入文件。[1] 其他常用命令：[1][4]

| 命令 | 作用 |
| --- | --- |
| `coevon trace "报错或网址"` | 定位报错或网址背后的代码 |
| `coevon entry` | 只列出 AI 工具下一步需要读的内容 |
| `coevon blocked` | 显示被守卫拒绝的编辑，以及这些文件是否与允许的文件相关 |
| `coevon slice path:15-35` | 只读取指定行 |
| `coevon blast <ID>` | 查看附近的依赖 |
| `coevon guide` | 列出可以放行的编号 |
| `coevon first-map --out docs/arch-map.json` | 不调用模型，起草一份架构图 |
| `coevon build --html` | 导出可离线打开的单文件交互式 HTML 地图 |

接入 AI 工具并让它自动出报告、限制提交：[1]

```sh
coevon init --agents --report --test "npm test"
coevon init --agents --allow file:src/orders.py --commits
```

MCP 接入用 `coevon mcp-config`，它会显示将要做的修改、询问确认、备份原设置，然后连接 Claude Code、Codex 或 Cursor。只读模式 `--read-only` 只提供 `where`、`impact`、`owners`、`criteria` 四个查询工具，适合独立评审。[1][4]

桌面版从功能地图开始：选中某个功能，查看哪些页面可能需要检查，确认允许改动的文件后再创建试用副本。任务报告会指出超出范围的改动，区分测试结果和作者的描述，并建议一项人工检查。[1]

## 规模与案例

README 给出的零模型首图基准覆盖 7 个真实代码库，起草时间为 2.8 到 8.2 秒，例如 rustls（110 个源文件）2.8 秒、mitmproxy（255 个源文件）8.2 秒。[1] 项目还公开了 Linux 内核的离线地图，规模为 96,080 个文件、6,284 个目录。[1]

README 称，一个修正 ethtool 文档中 C33 PSE 子状态列表的补丁在定位 UAPI 枚举时使用了 Coevon，该补丁已被应用到 `netdev/net.git`，提交为 `5a448d46a7cc`，尚未进入 Linus 的主线树或已发布内核。另一个 `iio-rescale` 模块的定点缩放符号问题，是在 Coevon 地图上追踪调用链时发现的，相关补丁以 v4 版本提交到内核邮件列表。[1] 这些案例由项目方自行陈述。

## 适合谁

适合在较大代码库中使用 Claude Code、Codex 或 Cursor 的开发者，尤其是需要限制智能体改动范围、并在合并前核对实际改动的场景。README 也把不写代码、但需要理解或管理软件项目的人列为目标用户，桌面版的功能地图和白话报告面向这类使用者。[1] 适用项目类型方面，中文 README 列出 Web、后端、微服务，桌面应用与插件，以及嵌入式固件；英文 README 说明 Web 项目和 Python 得到的支持最充分。[1][4]

## 限制与成熟度

- **守卫覆盖范围。** 编辑守卫只管直接编辑。AI 用终端命令改动的文件，会在报告和提交时被发现，无法提前拦截；提交检查也可以被人主动跳过。[1]
- **地图完整性。** 运行时才决定的调用可能不在地图上。报告无法判断改动是否符合使用者的本意。[1]
- **真实模型联调。** 中文 README 写明，真实模型从派工、实施、验收到合入的端到端流程，以及 Claude 在线回复，仍在持续联调；macOS 和 Linux 窗口用示例数据逐页检查过，还没有用登录过的 AI 账号测试真实回复。[4]
- **签名与公证。** 对外分发的便携安装包尚未加代码签名，Mac 版没有做苹果公证。[4]
- **项目规模。** 仓库创建约一个月，star 数较少。[2]
- 以上描述来自 README、中文 README 和发布说明，没有在本机安装运行。

## 持续验证

- 真实模型端到端流程和 macOS、Linux 桌面版的真实回复测试是否完成。
- 安装包代码签名和 Mac 公证的进展。
- 终端命令改动的拦截能力是否补上。

## 来源

1. [GitHub：rockpunkgod/coevon README](https://github.com/rockpunkgod/coevon)，2026-12-28 读取。
2. GitHub 仓库信息：star 数、fork 数、许可证与创建时间，2026-12-28 读取。
3. [GitHub：Coevon v1.3.2 发布说明](https://github.com/rockpunkgod/coevon/releases/tag/v1.3.2)，2026-12-28 读取。
4. [GitHub：rockpunkgod/coevon 简体中文 README](https://github.com/rockpunkgod/coevon/blob/main/README.zh-CN.md)，2026-12-28 读取。
5. [Coevon 在线演示](https://rockpunkgod.github.io/coevon/).