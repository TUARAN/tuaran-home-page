---
title: 认识新的 Gemini 智能体，为你抢先一步
category: topics
date: 2026-12-22
time: 10:40
topic_type: product
subjects: [ai_dev]
content_type: archive
tags: [Google, Gemini, Gemini 智能体, Gemini Live, AI 智能体, 个人助理]
summary: Google 介绍新的 Gemini 智能体：在一个连续对话里，主动整理收件箱和日程，在后台处理日常杂事。新的“Agent”标签页把快速提问、持续计划和后台杂事放在一起；每天早上给出个性化概览，只在值得提醒时打扰用户。Gemini 可以跨应用处理任务、经许可通过 Google Password Manager 登录、用 Google Pay 结账，并按用户指示给商家打电话。Gemini Live 获得新的智能体能力，可以边看摄像头或屏幕边交谈，并把任务交出去在挂断后继续完成。
tldr: 新的 Gemini 智能体从今天起在美国、加拿大、澳大利亚和韩国推出，覆盖移动端、网页、macOS 和 Windows，免费提供。它每天早上汇总优先事项、日程冲突和收件箱、日历里的关键更新，能发现未付款发票、重复预订和紧急邮件。发送消息、完成购买等重要操作需要语音或一键确认；后台网页操作运行在由 Google Cloud's Agent Compute Engine 支持的专用硬件隔离虚拟机中。Gemini Live 的新智能体能力由新的 Gemini 4 Live 模型驱动，在全球 70 多种语言和方言中免费提供。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

每天都有数百万人找 Gemini 回答小问题、一起解决难题，或者划掉待办清单上的杂事。现实生活很少能被整齐地分门别类，这些时刻会在一天之中连在一起：学校发来的一封邮件改变了下午的日程，一次随手查询变成了需要打的一个电话，通勤路上的一个粗略想法变成了想要推进的计划。

今天，我们朝着让 Gemini 成为通用 AI 助理的愿景迈出了一大步。Gemini 已经能在 [190 多个国家](https://blog.google/innovation-and-ai/products/gemini-app/tasks-in-gemini-free-new-features/)免费完成日常任务。在此基础上，我们推出[新的 Gemini 智能体](https://gemini.google/overview/agent/)：一种个人化、主动、强大的方式，让你在一个连续对话里把事情办完。它从美国、加拿大、澳大利亚和韩国开始推出，同时把新的智能体能力带到全球的 Gemini Live<sup>1</sup>，全部免费。

## 介绍新的 Gemini 智能体

从 Gemini 获得帮助，应该像和一位值得信赖的助理交谈一样简单。因此，我们推出一种使用 Gemini 的新方式，它能从早到晚跟上你一天的节奏。从今天起，在美国、加拿大、澳大利亚和韩国，新的 Gemini 智能体把个人化、主动、强大的帮助放进一个连续对话，覆盖移动端、网页、macOS 和 Windows，打字或说话都可以。

- **一条持续的对话线，记得你上次停在哪里：** 一天里不必从头开始，也不必随着事情推进切换模式。快速提问、持续计划和后台杂事，现在都放在新的“Agent”标签页里，处于同一个连续对话中。问一下博物馆几点开门，把买票的事交出去，然后去做别的，Gemini 会在幕后处理这些跑腿工作。
- **主动帮忙，只在要紧的时候出现：** 每天早上，你会在对话里看到一份为你定制的概览，汇总最优先的事项、日程冲突，以及收件箱和日历里的关键更新。一天之中，除非有值得提醒的事，Gemini 会保持安静：在滞纳金产生之前标出一张未付的发票，发现日程重复预订，找出一封需要回复的紧急邮件，或者发现一件没完成的待办，比如即将入住酒店却还没租好的车。想让 Gemini 关注其他类型的更新？用日常语言告诉它，它就会调整。
- **一眼看懂的实时视觉提示：** 随着 Gemini 从“知道”走向“去做”，我们的 Gemini 标志会实时动起来，显示 Gemini 正在做什么：聆听、思考、在后台安静地工作，或者停下来等你输入。它在各个应用之间工作时，甚至会变成 Gmail、日历和购物等熟悉的 Google 图标。

:::video[原文演示视频：在各个 Google 应用之间保持持续对话](/research-media/2026-12-22-google-new-gemini-agent/01-ongoing-conversations.mp4)

这一切都以你所期待的 Google [隐私和安全保障](https://blog.google/security/how-geminis-defense-in-depth-approach-works/)为基础。你可以随时在“活动”里查看实时进度，自己接手屏幕操作，并通过语音或一键批准，确认发送消息、完成购买等重要操作。后台的网页操作运行在专用的硬件隔离虚拟机中，由 [Google Cloud's Agent Compute Engine](https://cloud.google.com/blog/topics/ai-infrastructure/agent-compute-engine-deep-dive) 提供支持；我们更新后的[隐私控制](https://blog.google/innovation-and-ai/products/gemini-app/updated-controls/)让你可以清楚、独立地管理自己的历史记录和已连接的应用。

你那些单独的、专注的聊天不会消失。当你想要一个干净的起点，去解决一个复杂问题、起草有分量的内容、写代码或深入使用 Notebooks 时，它们还在原来的地方。随着时间推移，聊天和任务也会在那里汇合，这样 Gemini 会根据你的提示自动知道该做什么，你不用再去切换开关。

:::video[原文演示视频：一次完成多项任务](/research-media/2026-12-22-google-new-gemini-agent/02-multiple-tasks.mp4)

## 为完成实际工作而打造

Gemini 的独特之处，在于它从第一天起就能轻松地开展工作。你的 Gmail、日历、Drive、Photos、保存的登录信息等都已经安全地放在同一个 Google 体系下，所以不需要复杂的设置。借助 [Personal Intelligence](https://blog.google/innovation-and-ai/products/gemini-app/personal-intelligence/)，Gemini 会连接你所选 Google 应用中的信息，已经了解你的日程、偏好和正在进行的计划。

无论你是在处理一项任务，还是一次交出好几项，Gemini 都会在你的应用和网页上完成这些跑腿工作：

- **在你的日常应用之间工作：** 把截止日期或家里的邮件加到你的 Google 日历上，在 Gmail 里准备好回复草稿，在网页上研究产品和价格，不用在几十个打开的标签页之间来回切换。
- **按你的条件登录：** 当一件杂事遇到登录页面时，经你许可，Gemini 可以通过 Google Password Manager 安全登录，不会暴露你的密码，从而自己把事情做完。
- **在合适的时候安全购买：** 让 Gemini 监控任意商品的优惠，在促销出现时用 Google Pay 安全结账。<sup>2</sup> 对于符合条件的商品，结账功能很快将由 [Universal Commerce Protocol (UCP)](https://developers.google.com/merchant/ucp) 提供支持，让整个过程更快、更可靠。你仍然可以获得银行卡的奖励，并在钱包里查看收据。
- **不用再听等待音乐：** 当你需要比较当地维修店的报价、查询门店库存或预约服务时，Gemini 可以在你的指示下给商家打电话，并在聊天里直接给出一份简洁的摘要。<sup>3</sup>
- **掌握你的短信动态：** 这项功能很快将在 Android 上以测试版推出。<sup>4</sup> 你可以选择连接 Google 信息，让 Gemini 从你的短信中提取细节，帮你了解聊天进展，并协助起草和发送回复。你的完整消息记录仍然只对你本人可见。你可以在设置中开启，或者下次在 Android 上打开 Gemini 时按提示开启。

## Gemini Live 的新智能体能力

语音正迅速成为最简单、最自然的求助方式之一，尤其是在生活最忙、双手腾不开的时候。

从今天起，我们在 Android 和 iOS 上的 Gemini Live 中推出[新的智能体能力](https://blog.google/innovation-and-ai/products/gemini-app/new-gemini-live-agent/)，由我们新的 Gemini 4 Live 模型驱动。Gemini Live 现在是唯一一个你可以边聊边梳理事情、展示你所看到的内容，并把任务交出去、在你挂断后继续执行的地方，在 70 多种语言和方言中免费提供。

现在，你可以从实时视频和自然对话，直接过渡到 Gemini 在后台采取实际行动：

- **展示你看到的内容，然后据此行动：** 把摄像头对准周围，或者共享屏幕，把眼前的东西变成有条理的行动。比如把商店里的商品扫描进一份节日心愿单，扫描一整架收纳箱，把里面的东西登记到一张 Google 表格里，或者在网上比较商品并把它们保存到一个 Google 文档中。
- **继续说，随时调整方向：** 一口气说出好几件杂事，停下来边想边说，或者话说到一半改变方向，Gemini 会同时在 Gmail、日历、Drive、文档、表格和网页上并行处理。
- **挂断后进度仍在继续：** 锁屏或者去开会，Gemini 会继续完成你交代的事情，并在你的文档、表格、邮件草稿或研究结果准备好可以查看时通知你。

:::video[原文演示视频：Gemini Live 的实时摄像头](/research-media/2026-12-22-google-new-gemini-agent/03-live-camera.mp4)

## 现在就试试，免费

- **新的 Gemini 智能体：** 今天开始推出，并在接下来几天逐步扩大范围，面向美国、加拿大、澳大利亚和韩国符合条件的用户免费提供，覆盖 Android、iOS、网页、macOS 和 Windows，明年初扩展到更多国家。打开 Gemini 应用，从左侧菜单选择新的“Agent”标签页（或点按主屏幕上的提示）即可开始。
- **移动端升级后的 Gemini Live：** 今天在全球范围内免费推出，覆盖 Android 和 iOS 上 Gemini Live 可用的 70 多种语言。点按 Gemini 应用里的 Live 图标，就可以开始交谈、共享摄像头或屏幕，并解放双手把杂事交出去。

这周清单上堆了什么，就拿它来试试，并告诉我们你的想法。

<sup>1</sup> 目前不包括英国和欧洲经济区。

<sup>2</sup> Google Pay 功能仅在美国可用。

<sup>3</sup> 通话功能仅在美国、加拿大、澳大利亚和新西兰可用。

<sup>4</sup> 仅在美国面向 Google AI 订阅用户的移动端提供。

## 来源

- 来源：转译自 Google 官方博客文章 [Meet the new Gemini agent, built to stay steps ahead](https://blog.google/innovation-and-ai/products/gemini-app/new-gemini-agent/)（作者 Josh Woodward，Vice President, Labs, Gemini app, and AI Studio），2026-12-14 发表于 Google Blog（Gemini App 栏目）。非站内原创。
- 原文正文有 3 段内嵌演示视频，替代文字分别为“Keep ongoing conversations across Google apps”“Complete multiple tasks at once”“Live camera in Gemini”。本站收录这 3 段视频（保留原文件），存于本站 `/research-media/2026-12-22-google-new-gemini-agent/`。页首 AI 生成摘要、作者介绍和相关文章未译入。原文脚注按原编号保留。链接保持原文。
- 资料截至 2026-12-22。英文正文、视频或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
