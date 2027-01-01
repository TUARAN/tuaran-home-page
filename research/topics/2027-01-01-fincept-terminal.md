---
title: Fincept Terminal：开源的桌面金融终端，能做什么、怎么装、有哪些限制
category: topics
date: 2027-01-01
time: 11:15
tags: [Fincept Terminal, 金融终端, 开源, 量化, AI 智能体, 资源推荐]
topic_type: tech
subjects: [ai_dev]
content_type: resource
summary: Fincept Terminal（GitHub Fincept-Corporation/FinceptTerminal）是一款免费、开源的桌面金融终端，支持 Windows、macOS 和 Linux，用 C++20 和 Qt6 编写并内置 Python，覆盖股票研究、AI 分析、回测、模拟与实盘交易、期权定价、组合风险和经济数据。开源版采用 AGPL-3.0 许可，数据需要用户自己连接数据源或 API 密钥；另有收费的 Enterprise 版本。
tldr: 适合想在本机研究市场、做回测和数据分析，又不想依赖闭源商业终端的个人投资者、学生和研究人员。限制包括：软件不附带行情数据，各数据源有自己的使用条款；AGPL 对分发修改版或对外提供服务有开源义务；README 中的 Enterprise 价格标注有效期至 2026 年 12 月 31 日，当前价格需看官网。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

> 风险与合规提示：金融数据和分析结果用于研究与学习，交易决策需自行判断并遵守所在市场的规则和数据源条款。

**Fincept Terminal** 是托管在 GitHub 的开源金融终端：[https://github.com/Fincept-Corporation/FinceptTerminal](https://github.com/Fincept-Corporation/FinceptTerminal)。README 称它是一款面向 Windows、macOS 和 Linux 的免费开源金融终端，一个原生桌面应用覆盖股票研究、AI 分析、回测、模拟和实盘交易、期权定价、组合风险和经济数据；它用 C++20 和 Qt6 编写，内置 Python，并非 Electron 应用。[1]

## 它能做什么

README 按任务列出了主要能力：[1]

| 任务 | 包含内容 |
| --- | --- |
| 行情、研究、新闻和交易界面 | 50 多个界面 |
| AI 股票分析 | 37 个 AI 智能体、对话、智能体团队，可通过 Ollama 使用本地大模型 |
| 接入编程智能体 | 在本机运行内置 MCP 服务器，可连接 Claude Code 或 Codex |
| 算法交易 | 策略构建器、扫描器，以及美国、欧洲和印度的券商 API |
| 回测与模拟交易 | 五种引擎、滚动前推测试、蒙特卡洛、模拟下单 |
| 期权、DCF 与风险 | 期权定价、希腊值、波动率曲面、DCF 模型、VaR |
| 加密货币与预测市场 | 14 家交易所、订单簿、Polymarket 和 Kalshi |
| 经济数据 | FRED、IMF、世界银行、欧洲央行、Eurostat 等 |
| 中国市场 | 通过 AkShare 获取 A 股、港股、基金和期货数据 |

README 还写到，数据目录共有 205 个连接器，其中 144 个无需 API 密钥即可使用。[1]

本地大模型方面，支持 Ollama、LM Studio、vLLM 或 llama.cpp；也可以用自己的密钥接入 OpenAI、Anthropic、Gemini、DeepSeek、Qwen、OpenRouter 等服务，以及任何兼容 OpenAI 对话格式的服务。[1]

## 适合谁

README 建议：用开源版学习、做个人投资和学术研究；如果是机构，或者靠这个终端赚钱，则使用 Enterprise 版。[1]

- 想在本机搭建研究环境、查看多市场行情和经济数据的个人投资者。
- 学习量化、回测和期权定价的学生和研究人员。
- 想把行情数据接入编程智能体，通过 MCP 查询的开发者。

## 怎么安装

README 列出的最新版本是 v4.5.4：[1]

| 平台 | 安装方式 |
| --- | --- |
| Windows x64 | 下载安装程序后运行，启动 FinceptTerminal.exe |
| Linux x64（Flatpak，任意发行版） | flatpak install --user ./FinceptTerminal-*.flatpak |
| Linux x64（Ubuntu 22.04+ / Debian 12+） | sudo apt install ./FinceptTerminal-*.deb |
| macOS Apple Silicon | 打开 DMG，拖入“应用程序” |

下载入口：[GitHub Releases](https://github.com/Fincept-Corporation/FinceptTerminal/releases/latest)。首次启动时需要创建免费的 Fincept 账户并登录，安装程序会自行安装所需的 Python。从源码构建需要固定版本的工具链：CMake 3.27.7、Ninja 1.11.1、Qt 6.8.3、Python 3.11.9。[1]

## 开源版与 Enterprise 版

| | 开源版（本仓库） | Enterprise |
| --- | --- | --- |
| 许可 | AGPL-3.0，强著佐权 | 专有许可 |
| 费用 | 免费，另付自己的数据和大模型费用 | 按用户、按 30 或 90 天收费 |
| 数据 | 在本机从自己的数据源和 API 密钥获取 | 私有数据集、更长历史、时点数据 |
| AI | 自带大模型密钥 | 含一定额度的 credits |
| 运行方式 | 桌面应用 | 桌面应用和浏览器 |

开源版账户免费，也可以选择每月 10 美元的 Pro，获得每月云端 credits、更高的 API 限额和优先支持。[1] README 顶部列出的 Enterprise 价格注明“有效期至 2026 年 12 月 31 日”，当前价格以[官网定价页](https://finceptterminal.ai/pricing)为准。

## 限制与边界

- **不附带行情数据。** README 说明，Fincept 拥有仓库中的代码，但不拥有用它查看的市场数据，也不通过它供应、出售或转售交易所价格数据。行情由终端在用户电脑上直接从用户选择的数据源获取。[1]
- **数据源条款各自适用。** 交易所和券商通常只允许把数据用于个人用途，公开展示或转给他人一般需要交易所授权。[1]
- **AGPL 的开源义务。** 分发修改后的版本，或者把它作为服务供他人访问，需要以相同许可证公开修改。个人使用、不分发则没有这一义务。[1]
- **更新节奏。** README 写明仓库每月发布一个版本，因为团队的日常工作在 Enterprise 版上；issue 和 PR 仍会被审阅。[1]
- **平台覆盖。** 下载表中 macOS 只列出 Apple Silicon 版本。[1]
- **商标。** “Fincept”“Fincept Terminal”及标识是 Fincept Corporation 的商标，在分支或商业产品中使用需事先书面许可。[1]

## 持续验证

- 最新版本号和各平台安装包是否更新。
- Enterprise 与 Pro 的当前价格。
- AkShare 等中国市场连接器的可用性和数据质量。

## 来源

1. [GitHub: Fincept-Corporation/FinceptTerminal README](https://github.com/Fincept-Corporation/FinceptTerminal/blob/main/README.md)，2027-01-01 读取。
2. [GitHub API：Fincept-Corporation/FinceptTerminal 仓库信息（许可证 AGPL-3.0）](https://api.github.com/repos/Fincept-Corporation/FinceptTerminal)，2027-01-01 读取。
3. [Fincept Terminal 定价页](https://finceptterminal.ai/pricing)
