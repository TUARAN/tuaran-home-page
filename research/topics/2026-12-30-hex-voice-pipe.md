---
title: 用 Hex Voice Pipe 一边看界面，一边口述带截图的批注
category: topics
date: 2026-12-30
tags: [Hex Voice Pipe, macOS, 语音笔记]
summary: 说一句开始，停下来换窗口、复现问题，再说一句结束。工具把这段讲解和截图放进同一条记录。
tldr: 说一句开始，停下来换窗口、复现问题，再说一句结束。工具把这段讲解和截图放进同一条记录。
topic_type: tech
content_type: guide
author: TUARAN
assistance: Codex
review_ready: false
ad_eligible: false
pv: 0
---

检查一个按钮为什么被挤到下一行，往往要先缩小窗口，等界面重排，再把窗口拉宽。普通听写软件可能在你停下来拖动鼠标时就把前半句话交了出去。

[Hex Voice Pipe](https://github.com/davidjbeveridge/hex-voice-pipe) 把一句口令当成批注的句号。它适合在 Mac 上做设计走查、复现界面故障，或需要把语音笔记交给本地脚本的人。菜单栏应用要求 macOS 14 或以上版本，实时语音识别还依赖 [Hex](https://anoma.ly/hex) 的本地串流接口。

## 给同一个按钮拍两张图

按项目说明装好应用并连接 Hex，先用一张没有私人信息的测试页面。打开自动截图，选好输出去向，然后做一次对照。

| 说什么 | 这时做什么 | 记录里留下什么 |
|---|---|---|
| `annotation` | 让宽窗口在最前面 | 开始批注，拍下初始画面 |
| 描述按钮位置 | 拖窄窗口，停下来观察 | 静默期间仍保留这条批注 |
| `take screenshot` | 等按钮换行后再说 | 追加第二张图 |
| `end annotation` | 结束描述 | 输出一行结构化记录 |

这样交给同事的两张图有了先后关系。第一张说明原来在哪里，第二张说明什么操作改变了它。说开始口令时就会触发截图，临时切换到聊天窗口再开始，很可能拍错对象。

![把窗口变化留在同一条批注里](/research-media/2026-12-30-hex-voice-pipe/example.svg)

## 先看一行输出，再接自动化

项目也提供命令行工具。安装后可以用它自带的分段模式输入两行文字，单独检查开始和结束口令。

```sh
printf "Annotation sidebar cramped\nEnd annotation\n" | hex-voice-pipe frame
```

这个小测试只检查文字怎样组成一条批注。真正从麦克风说话时，还要检查语音识别和屏幕录制权限。命令行默认向标准输出写 NDJSON，每行是一条独立的 JSON 记录。最初可以把结果留在本地，确认文字和图片对应后，再决定是否转给 OpenCode、其他命令或 HTTP 回调。

## 接收端能看到什么

菜单栏里可以切换目标会话和工作目录。上一个项目的会话若还选着，下一条批注就可能发错地方。自动批注模式还会在空闲时按每个识别完成的片段截屏。需要逐条控制截图时，先关掉这个模式。即使语音在本机识别，外部回调仍会把交给它的数据送出电脑。

## 来源

截至 2026 年 12 月 30 日。[官方仓库与安装说明](https://github.com/davidjbeveridge/hex-voice-pipe) · [作者的开发记录](https://david.beveridge.io/insights/hex-voice-pipe)。口令和示例依据项目文档，未在本机启用麦克风或截屏。
