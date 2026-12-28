---
title: 用 Claude 和 Flux 设计电路板
category: topics
date: 2026-12-28
time: "11:33"
author: TUARAN
tags: [电路板, Claude Code, Flux]
summary: 先查元件和数据手册，再把设计要求交给 Flux 画原理图、布板，最后到嘉立创下单。
tldr: 付费绘图前先确认方案，付款制板前再核对引脚和额定参数。
topic_type: tech
content_type: archive
assistance: Codex
model: gpt-6.3-astra
review_ready: false
ad_eligible: false
pv: 0
---

想做一块印刷电路板（PCB），可以给 [Claude Code](https://claude.com/claude-code) 装上 flux-pcb-design 这个技能。它配合 [Flux.ai](https://www.flux.ai) 设计电路板，还能帮你在[嘉立创](https://jlcpcb.com)下单，让工厂把元件也装好。

Claude 先做调研、选元件、核对数据手册，把方案写成 Markdown 文档。等 Flux 开始画原理图、安排元件和走线时，手里已经有了一份完整的设计要求，可以少花些 Flux 点数（ACU）在返工上。

这套做法和费用数字来自一个实际项目，一块用 ESP32 做的温度传感器板。数字只供参考，你做另一块板会花多少钱，不能照此推算。

## 要准备什么

- Claude Code
- 还有可用点数的 Flux.ai 账号
- Python 3，只用标准库
- 读取数据手册用的 `pdftotext`，可用 `brew install poppler` 或 `apt install poppler-utils` 安装

## 安装

```bash
git clone https://github.com/chrissnell/flux-pcb-design.git ~/.claude/skills/flux-pcb-design
```

以后更新时，运行 `git -C ~/.claude/skills/flux-pcb-design pull`。

进入硬件项目所在的目录，接上 Flux 的 MCP 服务器。

```bash
claude mcp add --transport http --scope project flux https://app.flux.ai/mcp
```

启动 Claude Code，运行 `/mcp` 登录 Flux。

## 怎么用

说清楚你想做什么板子。

```text
/flux-pcb-design 我想做一个用电池供电的 ESP32 温度传感器
```

Claude 会先问你一组问题，再定总体方案、设计各个子系统、复核数据手册、画原理图、布板，最后下单。技能要求 Claude 在开始使用 Flux 的付费功能前停下来，等你同意。

## 脚本也可以单独用

```bash
python3 scripts/parts.py lookup C2913202                      # 查库存、价格和基础库或扩展库分类
python3 scripts/parts.py search "100nF 0603 X7R" --basic      # 找符合条件的元件
python3 scripts/parts.py bom-check bom.md --boards 5          # 按五块板核对物料清单的库存、元件数值和封装
python3 scripts/parts.py datasheet C2913202 --grep "Pin"      # 下载数据手册并搜索文字
python3 scripts/flux_msg.py check msg.txt                     # 检查消息有没有超过 Flux 的长度限制
```

`parts.py` 用的是嘉立创和立创商城网站背后的接口。它们没有公开的 API 文档，改动时也可能不另行通知。

## 目录里有什么

| 路径 | 用途 |
|---|---|
| `SKILL.md` | 基本规则和项目从头到尾的步骤 |
| `references/` | 各阶段的详细说明，以及特定元件容易出错的地方 |
| `assets/` | 交接和验证模板 |
| `scripts/` | 查询元件、处理发给 Flux 的消息 |

## 付款前请自己复核

请亲自核对引脚排列、额定参数和最终订单，再付制板费。本项目与 Flux.ai、嘉立创、立创商城和 Anthropic 均无隶属关系。

项目采用 [MIT 许可](https://github.com/chrissnell/flux-pcb-design/blob/HEAD/LICENSE)。

## 来源与许可

Chris Snell，[flux-pcb-design](https://github.com/chrissnell/flux-pcb-design)，README 更新于 2026 年 12 月 28 日。转译自原作，非站内原创。

```text
MIT License

Copyright (c) 2026 flux-pcb-design contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
