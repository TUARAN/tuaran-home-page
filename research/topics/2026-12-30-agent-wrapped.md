---
title: 用 Agent Wrapped 看懂编程助手把额度花在哪儿
category: topics
date: 2026-12-30
tags: [Agent Wrapped, Codex, Claude Code]
summary: 从本机 Claude Code 和 Codex 日志生成使用报告，先分清缓存命中和新输入，再看哪些估算可以拿来比较。
tldr: 从本机 Claude Code 和 Codex 日志生成使用报告，先分清缓存命中和新输入，再看哪些估算可以拿来比较。
topic_type: tech
content_type: guide
author: TUARAN
assistance: Codex
review_ready: false
ad_eligible: false
pv: 0
---

一天只问了几句话，编程助手却读了几十万 token。打开聊天窗口往上翻，往往找不到同样长的文字。一次工具返回的日志，可能在后面几轮又跟着对话一起送进模型。

[Agent Wrapped](https://github.com/timasin/agent-wrapped) 的编程版适合同时用 Claude Code 和 Codex、想从本机记录查用量的人。它有两个入口。年度回顾用来找最忙的时段，Token Autopsy 可以把最近 30 个本地日历日拆开看。

## 先用虚构数据看一遍

装有 npm 的电脑可以在终端逐行运行。第一条只看示例，第二条读取指定年份的本地记录并输出文字，第三条打开用量分析面板。

```sh
npx @agent-wrapped/cli -demo
npx @agent-wrapped/cli -year 2026 -format text
npx @agent-wrapped/cli autopsy
```

首次安装需要联网下载可执行程序，先核对安装提示。用量分析由本机程序完成，无需填模型密钥。要是平时在两台电脑间切换，一台机器上的图表只覆盖那台机器能读到的文件，已经删除的会话也不会回来。

![一次请求，输入量怎样算？](/research-media/2026-12-30-agent-wrapped/example.svg)

## 最容易重复加的一列

假设一次请求读入一万 token，八千来自缓存。Codex 的输入总数已经包含这八千。把缓存读取量再加一遍，就会误算成一万八。Claude 的日志则把缓存读取单独列出。比较两种工具前，要把分母统一到全部输入。

再看报告里的金额。缓存写入也可能产生费用。工具会把按普通输入价全部重算的金额，与计入缓存写入等费用后的估价相减。这个差额表示按给定价目表估算已经节省的费用。拖动滑块模拟更多命中时，才是在估算还能省多少。

## 哪些数值得追到原始记录

面板把部分可见文字按每四个 UTF-8 字节约一个 token 分摊。中文、英文和代码的分词差别很大。若一张图把输入的大头归给某类工具，先回到当天会话，看看它是否反复输出同一份长日志。订阅账单要另查，不能拿模拟单价直接报销。

本地报告省略了原始提示、回复和工具参数，但用量面板可能显示项目目录名。分享前先看一遍，临时 HTML 用完可以删除。项目另有聊天回顾功能，把聊天导出文件上传给聊天服务商会交出文件内容，两种入口的数据去向不同。

## 来源

截至 2026 年 12 月 30 日。[项目使用说明、计费口径与隐私范围](https://github.com/timasin/agent-wrapped#token-autopsy) · [发行版本](https://github.com/timasin/agent-wrapped/releases)。命令按项目文档整理，未读取个人日志。
