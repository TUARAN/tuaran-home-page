---
title: Anthropic：声湃、蚂蚁 inclusionAI 与原点星辉分别限制 Claude 访问或相关成果的使用
category: companies
date: 2026-12-27
time: 10:50
tags: [Anthropic, Claude, inclusionAI, 蚂蚁集团, 原点星辉, 声湃, MITNC-1.0, 开源许可]
subjects: [company_research]
content_type: analysis
summary: 2026 年 12 月 27 日上午，百度热搜第 9 位是“多家中国公司出手抵制Anthropic”。环球时报 12 月 26 日报道，声湃（WavPub）宣布限制 Claude 及相关代理访问，蚂蚁集团旗下 inclusionAI 把表格基础模型 RefineICL-2 的资产改为 MITNC-1.0 授权，原点星辉（StartLux）在推理引擎 StartLux-Prism v1.1 中加入拒绝授权 Anthropic 及其相关主体的条款。这里按报道梳理三家各自做了什么，以及报道给出的争议背景。
tldr: Anthropic PBC 是总部位于美国旧金山的人工智能公司，开发 Claude 系列模型。环球时报报道，12 月 22 日声湃宣布限制 Anthropic 旗下 Claude 及相关代理访问，并称过去一年所有与 Claude 相关的音频请求中，超过 99.2% 来自美国云机房里的自动化爬虫。同一天，inclusionAI 将 RefineICL-2 的代码、模型权重、技术报告和文档改为 MITNC-1.0 授权，该协议禁止 Anthropic 及其关联方利用相关代码开展抓取、训练和评估。12 月 24 日，原点星辉发布 StartLux-Prism v1.1 时引入拒绝授权 Anthropic 及其相关主体使用该产品的限制性条款。截至 26 日，报道称 MITNC-1.0 在 GitHub 上获得 2.48 万个关注收藏。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

2026 年 12 月 27 日上午，百度热搜第 9 位是“多家中国公司出手抵制Anthropic”。环球时报 12 月 26 日的报道《抵制Anthropic！多家中国公司出手》点名了三家：播客基础设施网站声湃（WavPub）、蚂蚁集团旗下 AI 团队 inclusionAI，以及 AI 公司原点星辉（StartLux）。[1] 三家采取的办法不同：限制访问、改开源许可、在新产品里写入拒绝授权条款。

站内 research/companies/ 没有以 Anthropic 为对象的公司观察。topics 里有若干与 Claude 产品或研究相关的文章，观察对象和这里的限制措施不同。

## Anthropic 是哪家公司

中文维基百科“Anthropic”条目写，Anthropic PBC 是总部位于美国旧金山的人工智能公司，由一批前 OpenAI 研究人员于 2021 年创立，开发了 Claude 系列大型语言模型。条目把公司类型写作公益公司，并记载其股票在纳斯达克交易，代码 ANT。创办人列出达里奥·阿莫迪、丹妮拉·阿莫迪、贾里德·卡普兰、克里斯·奥拉和杰克·克拉克。所有权者一栏写作 Anthropic Founders、亚马逊公司和 Google。[2] 这一栏说明的是条目列出的所有者，没有给出各方持股比例。

当天热搜讨论的是其他公司针对 Anthropic 及其模型 Claude 采取的限制，下文按环球时报的报道展开。

## 三家公司分别做了什么

环球时报把三件事按日期写在一起。[1]

| 日期 | 主体 | 报道中的动作 |
| --- | --- | --- |
| 12 月 21 日 | 中文技术社区 V2EX | 出现相关热门讨论，用户分享屏蔽 Claude 访问的技术手段 |
| 12 月 22 日 | 声湃（WavPub） | 发布公告，限制 Anthropic 旗下大模型 Claude 及相关代理的访问 |
| 12 月 22 日 | 蚂蚁集团旗下 inclusionAI | 将表格基础模型 RefineICL-2 的代码、模型权重、技术报告、文档等资产改为 MITNC-1.0 授权 |
| 12 月 24 日 | 原点星辉（StartLux） | 发布决策模型专用推理引擎 StartLux-Prism v1.1 时，引入拒绝授权 Anthropic 及其相关主体使用该产品的限制性条款 |

声湃的公告称，过去一年所有与 Claude 相关的音频请求中，超过 99.2% 来自美国云机房里的自动化爬虫，而非真实听众。公告还批评 Anthropic 在吸纳公开知识之后，对外部世界采取双重标准。[1] 99.2% 是声湃公告里的说法，报道没有附上请求日志。

inclusionAI 改用的 MITNC-1.0，报道解释为“一份用于定向限制 Anthropic 使用的软件许可协议”，明确禁止 Anthropic 及其关联方利用相关代码开展抓取、训练和评估等活动。[1] 报道写的是 RefineICL-2 这一组资产改用该协议，没有说蚂蚁集团的全部模型都改了许可。

原点星辉的限制写在 StartLux-Prism v1.1 的发布里，对象是 Anthropic 及其相关主体使用该产品。[1]

环球时报还写，截至 26 日，MITNC-1.0 许可协议在 GitHub 上已获得 2.48 万个关注收藏，并称大量开发者正试图通过这一协议以及其他技术手段进行反制。[1] 这个数字是报道截至 26 日的统计，这里没有重新打开 GitHub 核对。

Odaily 12 月 26 日的快讯同样点名声湃、inclusionAI 和原点星辉，并转述 IT 之家的说法：争议与 Anthropic 近期调整 Claude 模型使用政策有关，该公司宣布限制外部用户利用新一代 Opus 模型开展大语言模型预训练相关研究，涉及训练数据、模型架构和优化技术等方向。[3]

## 报道给出的争议背景

环球时报写道，Anthropic 被曝大量使用全球各类知识内容训练大模型，其中包括侵犯他人知识产权的盗版资料，以及通过破坏性方式扫描的纸质书籍。报道同时写，Anthropic 限制外界使用其 AI 模型进行 AI 领域的研究，还对中国地区的用户实施无差别访问限制。[1] 这些是该报道对争议背景的概括。报道没有附上 Anthropic 的政策原文链接，也没有列出被指使用的具体资料清单。

维基百科条目记载，Anthropic 因训练数据来源面临多起版权诉讼，其中与作者群体的集体诉讼以 15 亿美元和解。[2] 这是另一条公开记录，和这次中国公司的限制措施没有被报道写成同一份文件。

## 判断

三家公司的动作落在不同环节。声湃限制的是 Claude 及相关代理访问其播客基础设施，理由写在访问来源上：公告称相关音频请求绝大多数来自自动化爬虫。inclusionAI 改的是 RefineICL-2 的授权文本，用 MITNC-1.0 禁止 Anthropic 及其关联方把相关代码用于抓取、训练和评估。原点星辉则在新产品的条款里拒绝授权 Anthropic 及其相关主体使用该产品。

三者都针对 Anthropic 使用外部成果或访问外部内容，手段分别是访问限制、许可限制和产品授权限制。许可条款能否在具体使用中被执行，报道没有给出案例。GitHub 上的关注收藏数说明这份协议被许多人标记，不能直接等同于已经有多少项目完成了换证。

## 主要来源

资料核对至 2026-12-27（北京时间）。

1. [新浪财经 / 环球时报：抵制Anthropic！多家中国公司出手](https://finance.sina.com.cn/wm/2026-12-26/doc-inkfmtzu0473492.shtml)，2026-12-26，记者徐铉。
2. [中文维基百科：Anthropic](https://zh.wikipedia.org/wiki/Anthropic)，2026-12-27 读取。
3. [Odaily：多家中国企业反制 Anthropic：蚂蚁 inclusionAI、原点星辉等接连出手](https://www.odaily.news/zh-CN/newsflash/551274)，2026-12-26，转述 IT 之家。

持续验证：声湃、inclusionAI、原点星辉的原始公告全文；MITNC-1.0 的条款原文，以及后续是否有更多项目改用该协议。
