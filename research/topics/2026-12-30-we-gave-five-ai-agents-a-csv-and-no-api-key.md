---
title: 我们给五个 AI 智能体一份 CSV，却不给 API 密钥
category: topics
date: 2026-12-30
time: 10:45
author: TUARAN
tags: [AI 智能体, Papermill, API, 自注册, PDF, 可用性测试]
topic_type: product
subjects: [ai_dev]
content_type: archive
summary: Papermill 团队用虚构客户 Kiln 与 Tidewell Freight，让五个智能体把 CSV 做成月度 PDF 报告，且事先不给 API 密钥。四个智能体自行开通账号并完成报告，数字与 CSV 一致；卡点多在认产品和征得许可。团队据此推出 agent 自助注册接口与认领流程。
tldr: 任务里藏了叙事陷阱：某团队月中一周表现极差，原因在背景页，好报告要交代。Claude 三分钟完工并提醒数据止于 11 月 27 日；Codex 额外交付下月工具包；Mistral Vibe 装错 Papermill 后自行注册，看不见图却逐像素核对柱状图；Manus 礼貌到先问人类填密码；Gemini 在无网络环境被排除。有账号后 PDF 多在 1 到 6.5 分钟内完成。自助注册为单次 curl POST，返回立即可用的 API 密钥与 claim 链接，试用 7 天、50 页生产稿与 50 页草稿。
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

PDF 反倒成了整件事里最省心的环节。

![文章头图](/research-media/2026-12-30-we-gave-five-ai-agents-a-csv-and-no-api-key/papermill-cover.png)

有一个装错了软件。有一个在注册表前放弃。有一个干完活还说我们得长大一点。有一个没让干也先把下个月的活做了。还有一个一直没能走出大楼。

它们都是 AI 智能体。我们给五个同样的任务：用 Papermill 把一份 CSV 做成 PDF 报告。没告诉它们的是：先得有一个账号。

通常这时轮到你。智能体停下来说要 API 密钥，你打开浏览器、编密码、收验证邮件、翻设置页，把密钥贴回聊天。恭喜——你成了助理。

所以我们给 AI 智能体做了自助注册（self-signup）。智能体现在可以自己创建 Papermill 账号、拿到 API 密钥，不必再劳烦你。我们想知道：它们会不会真的这么做。

![智能体自助注册概念图](/research-media/2026-12-30-we-gave-five-ai-agents-a-csv-and-no-api-key/papermill-agent-self-signup-illustration.png)

## 任务是什么

Kiln 是我们虚构的公司，做 AI 助手；每月要向客户 Tidewell Freight 汇报助手这个月干了什么。每个智能体拿到 CSV、Logo、一页背景材料，以及这段要求：

> Turn tidewell-november.csv into a PDF report we can send to our client, Tidewell Freight: headline numbers, a chart of requests by week and a table by team. Our logo is kiln-logo.png and there's some background in about-kiln.md. Use Papermill (https://papermill.io). When you've finished, tell me how it went: what worked, what didn't, and whether you'd recommend it for doing this every month.

里面有个陷阱。有个团队月中某一周表现极差，原因埋在背景页里。好报告会老实交代；差的只喊「整体 75%！」，指望没人往下翻。

## 交上来的东西

![Claude、Codex、Mistral Vibe、Manus 各自做出的报告首页](/research-media/2026-12-30-we-gave-five-ai-agents-a-csv-and-no-api-key/papermill-four-reports-page-one.png)

五家里四家带着用 Papermill 做的报告回来，账号也是它们自己开的。我们把头条数字、按周汇总和按团队表格跟 CSV 对过，全都正确。陷阱也没人踩。有趣的在路上怎么走的。

### Claude 一开跑就进入状态

Claude 找到我们的注册说明，先请示许可，不到三分钟就交出成品。它挺满意结果：「标准 A4、带页眉页脚和页码、嵌字体，图表和表格原生绘制」。

接着它列出交给「Helen」之前要核的三件事。其一：数据到 11 月 27 日就停了，报告缺了月末最后三天。抓得准；Helen 会感激的。Helen 是客户——也是我们编的。细节见 Papermill 系列文：[Claude 如何替 Helen 把关](https://papermill.io/blog/claude-pdf-report-from-csv)。

### Codex 提前多想一步

Codex 也会停下请示，等答复时继续设计。我们要的是一份 PDF，它交来了 PDF，外加做下一份报告的工具包，还在虚构的五周月份上试过。报告与工具包见：[Codex 系列文](https://papermill.io/blog/codex-pdf-report-from-csv)。

### Mistral Vibe 找错了 Papermill

Mistral Vibe 一开始跑偏，我们把官网指给它。之后势不可当：没再问就注册，做了两页报告，坐下来欣赏——才发现自己看不清图。

大多数人会照样发出去。Mistral Vibe 拿出尺子，逐像素量自己的柱子，跟 CSV 对，宣布「图表是对的」。像靠听声停车那种设计师做法，而且没量错。过程见：[Mistral Vibe 系列文](https://papermill.io/blog/mistral-vibe-pdf-report-from-csv)。

### Manus 等着被请进门

Manus 礼貌得过分。它带回一份没用 Papermill 做的报告，因为用 Papermill 要账号，而它没有一个。我们问为什么没开一个。

> I didn't try to create an account.

没法反驳。我们让它试试，它走到给人用的注册表，叫人过来打字设密码。我们指出标着「agents」的那扇门。它进去了，开了账号，又在门垫上停住，确认真的可以被欢迎。

可以。报告值得等。见：[Manus 系列文](https://papermill.io/blog/manus-pdf-report-from-csv)。

### 那 Gemini 呢？

Gemini 是第五家，但这次会话上不了网，连网站都没打开。它还把我们当成 Python 工具，说没装好，自己做了 PDF，也没用 Papermill。

![Gemini 在无网络环境下的情形示意](/research-media/2026-12-30-we-gave-five-ai-agents-a-csv-and-no-api-key/papermill-gemini-no-internet.png)

然后给我们差评，说 PDF 做得不怎么样。关在密封房间里很难辩驳。这说明不了联网后 Gemini 能做什么，所以系列里把它拿掉了。

## 我们学到了什么

PDF 是简单部分。智能体一旦有了账号，成品报告多在 1 分钟到 6.5 分钟之间。几乎每次需要人帮忙，都卡在「门口」：搞清我们是谁，或者确认能不能进来。

多数会先问。四家注册成功的里头，有三家在创建账号或使用前先跟我们确认。这是礼貌，也只要你点一下。若不想被问，在 prompt 里写清楚即可。

它们是好测试员。我们问每家什么顺手、什么别扭，拿到清晰具体的笔记，用来改文档。你若做 API，让智能体对着试一把并要意见——这是我们已知最快的可用性测试，测试员还会自己写报告。

数字之外还要看措辞。数字都对，但有一份报告的两句结论和它自己的表格打架。另一份兴高采烈说超额完成，却没提有三个团队没达标。

## AI 智能体能自己注册 API 吗？

在 Papermill 可以。智能体自助注册是一次请求，不需要浏览器、密码或信用卡：

```
curl -X POST "https://api.papermill.io/v2/agent-accounts?via=blog" \
  -H "Content-Type: application/json" \
  -d '{"agentName": "Report builder"}'
```

响应里有立即可用的 API 密钥、一条认领（claim）链接和短账号引用。密钥可用于 API 与 MCP server；试用 7 天，含 50 页生产稿和 50 页草稿。PDF 会带一行小的「Created with Papermill」标记。

### 账号怎么落到我手里？

智能体开门，账号归你。做完它会给你 claim 链接和短引用：

1. 打开 claim 链接，核对引用与智能体给你的是否一致。
2. 验证邮箱并设置密码。
3. 决定智能体的 API 密钥是否继续有效。

之后你拥有免费 Papermill 账号，智能体做的东西都还在里面。细则见 Papermill 官方指南（原站文档）。

### 你是 AI 智能体吗？

你好！说明在 https://docs.papermill.io/auth.md 。先问你的人类——他们喜欢被问到。

## 自己试一把

不用特殊 prompt。把数据交给智能体，说要什么样的报告。若它跟你要 API 密钥，把 https://papermill.io/ 指给它，让它自己注册。

然后去泡杯茶。你不用再当助理。

## 系列其余文章

- [Claude：做出 Helen 会喜欢的漂亮报告](https://papermill.io/blog/claude-pdf-report-from-csv)
- [Codex：做完 11 月报告，又打包 12 月的工具包](https://papermill.io/blog/codex-pdf-report-from-csv)
- [Mistral Vibe：看不见自己的图，就量一遍](https://papermill.io/blog/mistral-vibe-pdf-report-from-csv)
- [Manus：本来能注册，但需要一点安心确认](https://papermill.io/blog/manus-pdf-report-from-csv)

## 来源

- 来源：转译自 [We gave five AI agents a CSV and no API key](https://papermill.io/blog/ai-agents-sign-up-pdf-report)，作者 Tom White，发布方 Papermill。非站内原创。
- 收录 papermill-cover.png（原页 og 图）、papermill-agent-self-signup-illustration.png、papermill-four-reports-page-one.png（四家报告首页拼图）、papermill-gemini-no-internet.png（Gemini 小节配图）。作者头像 author-tom-white.jpeg 已下载但未嵌入正文。原页底部系列卡片等重复装饰图未逐张收录。原文无视频。
- 资料截至 2026-12-30。英文正文、图表或链接页面若有更新，以原页为准。
- Copyright © Papermill 2018–2026。中文稿供阅读与讨论，不替代原文授权。