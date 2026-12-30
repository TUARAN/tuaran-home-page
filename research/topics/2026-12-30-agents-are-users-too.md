---
title: 智能体也是用户
category: topics
date: 2026-12-30
time: 10:15
author: TUARAN
tags: [AI 智能体, Pure Effect, 开发者体验, 错误处理, 可观测性, 软件库]
topic_type: tech
subjects: [ai_dev]
content_type: archive
summary: Aycan Gulez 用 Pure Effect 库做实验：反复让 AI 智能体在真实数据库与 API 上搭预订、订单等系统，并收集「爱、喜欢、讨厌、恨」四份清单。智能体最讨厌沉默式失败；最爱能把选项名拼写纠回来的报错；replay 在调研里人人夸，修生产 bug 时却没人按下回放键。
tldr: Pure Effect 把业务逻辑和数据库、API 调用隔开，方便无 mock 测试，也能在笔记本上回放生产运行。作者本人写库，很难客观感受新手体验；智能体每次都可以当新人。实验通常并行四位智能体（两位 JavaScript、两位 TypeScript），分数长期在 7、8 分徘徊，不如清单有用。`redact` 打成 `redcat` 时库曾静默存下明文邮箱；进程半路被杀、退款清理失败也缺少足够记录。事后加 journal、undo 与更短的 README，并把设计理由写进 DESIGN.md。数百次反馈后，作者更信可复现的 bug 与跨轮重复的抱怨，而不信单个分数。
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

换句话说：我的库到底让 AI 智能体爱什么、恨什么。

![头图：Filiz Elaerts / Unsplash](/research-media/2026-12-30-agents-are-users-too/filiz-elaerts-C62Tb_iodQE-unsplash.jpg)

几个月前，有个 AI 智能体跟我说，我的库还有不少毛刺。我问是不是只是小不便，并让它真的去写点东西验证一下。

几分钟后，它带回一份很有说服力的缺陷清单，还附了怎么改的建议。

这个库叫 Pure Effect。它把业务逻辑和数据库、API 调用隔开，这样你可以不用 mock 做测试，还能在笔记本上回放一次生产运行。库也是我写的——这几乎让我在判断「新人上手是什么感觉」这件事上失了资格。

AI 智能体有个很大的好处：它们长期「失忆」，每次都可以当新人，除非我的库红到在训练数据里占了大块版面。考虑到它的函数式取向，后者可能性不大。

过去几个月，我一直在给它们库和真实任务，做完再问感受。后来我固定成四张清单：爱、喜欢、讨厌、恨。

一轮通常是四个智能体：两个写 JavaScript，两个写 TypeScript。它们会搭预订系统、订单服务之类的东西，接真实数据库和真实 API，我还明确说代码要上生产，出了问题得它们自己线上 debug。

刚开始我也要分数，并优先看分数，但平均分一直在 7、8 分左右，不管我感觉库有没有变好，分数都不怎么动。

清单比分数有用得多。智能体会把各种鸡毛蒜皮丢进「讨厌」，我更关心「恨」——那些真的惹毛它们的东西。

## 它们恨透了「装死」

Pure Effect 可以录下生产里发生的事。有个叫 `redact` 的选项会在保存前把个人数据藏起来。试想一下深夜很累，你把 `redact` 打成了 `redcat`。

好一点的库会说：「我不知道 redcat 是什么。」我的库什么都不说，把邮箱地址明文存了进去。有个智能体抓住这一点，归进「恨」。现在会抛错了。

「恨」里还有很多同样是静默失败。跟人一样，智能体也不喜欢被冷落。

进程跑到一半被干掉时，没有任何记录。有个智能体说，这种 run 恰恰是你最想留下来的。说得对。

清理失败也是坑：订单掉了、退款也失败，没配告警就永远听不到。我把告警配起来容易了些，但还是得用户自己做，智能体还是会抱怨。看来没法让所有人满意。

## 它们爱直截了当的答复

这类错误信息反复出现在「爱」和「喜欢」里：

> Retry has no option named ‘retrys’; its options are retries, delay, backoff, retryIf and onExhausted.

智能体很擅长照指令办事；如果一句提示能指对方向、省一次 tool call，它们会乐意接受。

听说崩溃抱怨之后，我加了 journal：每一步开始时写下来。进程死在扣款途中时，journal 会告诉你扣款正在进行，可能已经生效，也可能没有。

听起来不算多厉害的解释。有个智能体写：「这就是事实本身。」最近 16 份评审里，journal 都出现在「爱」的清单里。看来方向没错。

## 「文档里写了啊」

因为智能体，我让 Claude 重写文档的次数多得不想数。部分原因是 Opus 写东西出了名的又密又啰嗦，有时两样一起来。

README 一度超过 1.8 万词，快成小册子了；安全使用规则散在六到十个章节里。现在规则单独成文件，README 缩到大约 2500 词，其余搬进指南。

智能体还是说文档太长。它们大概是对的。

## 我忽略的抱怨，和不该忽略的那一条

新智能体老想同一套主意。我拒了一次，过一两轮又有人提。

最常见被拒的是录屏：现在录的是响应，不录函数参数，它们想要两者都有。我仍然说不，因为敏感数据常在参数里。后来折中：可以给一次调用贴标签，比如订单号，标签会进录制。

我搞错的是 undo。我曾决定库永远不提供内置撤销——比如付款失败时释放座位。智能体却一再手写这段逻辑，写错再来求助。现在 undo 在库里了，得承认加得不错。

我把决策理由记在 design 文档里，主要是为了防止 Claude Code 老提已经试过的东西；当智能体一次次要 undo，我可以回去看当初的理由，发现已经站不住脚了。

抱怨够多、够久，它们有时真能改观。

## 我当真对待的事

我都不记得上次从头到尾读文档是什么时候了。我问智能体，恐怕不只我这样。库要是把智能体搞糊涂，问它的那个人也会跟着倒霉。

读过几百份智能体反馈之后，我知道什么要当真：单个分数或癖好不太看；能复现的 bug、不同智能体反复提的抱怨会查到底。

## 人人最爱、却几乎没人用的功能

Pure Effect 能录一次生产运行，包括每次数据库和 API 调用返回了什么。你可以读文件，也可以 replay——在笔记本上再跑一遍代码，用录下来的答案顶替真实数据库和 API。

要是你问 Pure Effect 最好的是什么，我会说 replay。智能体也同意，一轮轮把它放在「爱」的榜首。有个说：「我会为这个功能买这个库。」要是它们有钱就好了 :)

后来我给一批新智能体一些生产 bug 修。bug 在本地复现不了，只能指望生产环境能给什么。日志里有请求怎么进来、怎么结束，但没有其他服务回了什么。只有日志的那批，10 次尝试里一个都没修好；同时有 recording 的那批，20 个里修了 18 个。

录制差别巨大，却没有智能体去 replay。第一轮测试环境误拦了 replay，我修好后又试，十个新智能体还是不用。它们直接打开文件，看见某个服务回了意料之外的东西，就改代码。

爱过 replay 的那些，是刚搭完东西、用 replay 确认能跑通。看来修生产 bug 时，读 recording 往往够用了——智能体读得快。只要能留下各次答案的 recording，不一定非得是我的实现。

## 你也可以试

大致会这么要求：

> Start 4 fresh agents in parallel and have each one build something realistic and fairly complex with this library. They should only see what’s in the published package, not this repo. Tell them their code is going to production, and that they’ll be the ones debugging it when something breaks. Have them use SQLite and real APIs with free tiers instead of fakes. When they’re done, ask each of them what they loved, liked, disliked, and hated about the library, with an example from their own code for each point. Ask them to be brutally honest.

从「恨」的清单看起，尽量别往心里去——毕竟你要求它们实话实说，没必要迁怒报信的人。

GitHub 仓库：[pure-effect](https://github.com/aycangulez/pure-effect)

## 来源

- 来源：转译自 [Agents are Users too](https://lackofimagination.org/2026/12/agents-are-users-too/)，作者 Aycan Gulez，发布日期 2026-12-25，栏目 Software。非站内原创。
- 收录头图 filiz-elaerts-C62Tb_iodQE-unsplash.jpg（摄影 Filiz Elaerts，经 lackofimagination.org 引用）。原页无其他正文配图。未收录站点装饰元素。原文无视频。
- 资料截至 2026-12-30。英文正文、图表或链接页面若有更新，以原页为准。
- © 2026 Aycan Gulez。中文稿供阅读与讨论，不替代原文授权。