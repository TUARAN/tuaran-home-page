---
title: "FrostWire 推出供 AI 智能体使用的 BitTorrent 客户端"
category: topics
date: 2027-01-02
time: 10:24
author: TUARAN
tags: ["FrostWire","BitTorrent","AI 智能体","开源","隐私"]
topic_type: tech
subjects: [ai_dev]
content_type: archive
summary: "FrostWire 发布命令行工具 fw，让人、脚本和 AI 智能体都能搜索、下载和分享种子文件，并围绕隐私、持续做种和版权确认调整了默认设置。"
tldr: "fw 内置十一个搜索途径，也支持去中心化搜索网络 IceBridge。开发者强调，智能体无法真正核实文件的版权，是否公开分享仍应由下指令的人决定。"
assistance: 生文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

[FrostWire](https://www.frostwire.com/) 从 2004 年就有了。当时，它是在热门文件分享客户端 [LimeWire](https://en.wikipedia.org/wiki/LimeWire) 的基础上开发的一个开源分支。

![FrostWire CLI](/research-media/2027-01-02-frostwire-cli-ai-agents/frostwire-cli.jpg)

后来，这款软件逐渐离开 Gnutella 网络，并在 2011 年[转向 BitTorrent](https://torrentfreak.com/frostwire-kills-gnutella-to-go-all-bittorrent-110627/)。BitTorrent 是一种让用户彼此直接传输文件的技术。

七年后，因为一份 DMCA 版权通知，它的 Android 应用被从 Play 商店下架，团队[宣布解散](https://torrentfreak.com/frostwire-team-calls-it-quits-after-google-deletes-android-app-180928/)。不过故事还没有结束：Google 后来恢复了这款应用，FrostWire 也随之回归。

如今，FrostWire 把目光投向了一类新用户。本月早些时候，它[发布了](https://blog.frostwire.com/2026/12/17/introducing-frostwire-cli/) FrostWire CLI，这是它的第一款命令行客户端，“人、脚本或 AI 智能体”都可以使用。

这个工具简称 fw，可以搜索种子、下载文件，也能分享新文件。它能在后台运行，由 AI 智能体来控制。

## 为 AI 智能体而设计

FrostWire 很重视 AI 智能体，专门为它们写了一份[使用指南](https://github.com/frostwire/frostwire/blob/master/cli/FROSTWIRE_CLI_SKILL.md)，说明 fw 的命令怎么用。这些命令除了返回普通文字，还能返回结构化数据，方便机器读取。

在发布介绍中，FrostWire 拿开放权重的 AI 模型举了个例子。如果某个模型的下载页面消失了，智能体可以询问其他人，看看他们是否还留着一份副本。[发布视频](https://youtu.be/oeQxaBFiz9Y)演示了一个磁力链接这样传到三个实验室的过程，不过那只是模拟场景。

::video[FrostWire 发布视频](https://youtu.be/oeQxaBFiz9Y)

## 十一个搜索引擎

视频里的智能体通过 [IceBridge](https://github.com/frostwire/icebridge-rs) 找到了文件。IceBridge 是 FrostWire 自己的去中心化搜索网络。参与其中的各个节点借助 BitTorrent 的分布式哈希表（DHT）找到彼此，再互相传递搜索请求，因此不需要一个集中管理的种子索引。DHT 就像一份分散保存在许多用户电脑上的通讯录。

这样一来，即使网上所有的种子网站都消失了，IceBridge 的搜索功能仍然可以继续工作，其中包括 [Pirate Face](https://pirateface.co/)，一个现有的开放模型种子资源库。

FrostWire 的桌面版和 Android 版默认开启 IceBridge，但在目前的 fw 版本中，用户必须自己开启。这是出于隐私考虑：使用 IceBridge 时，工具会公开用户的 IP 地址和端口，还会替其他人转发搜索请求。

“我不希望一个经常由智能体运行、或者运行在服务器上的命令行工具，在没人要求的情况下就做这些事。”开发者 Angel Leon 上周告诉我们。

不过，他后来改变了主意。下一个版本的 fw 也会默认开启 IceBridge。工具会在连接之前提示用户，用户可以选择关闭。

fw 还内置了网页搜索功能。我们用 v0.1.2 搜索开放版权电影《大雄兔》（Big Buck Bunny）时，它使用了七个搜索引擎，包括 Nyaa、YouTube 和 apibay（The Pirate Bay）。[下一个版本](https://github.com/frostwire/frostwire/releases/tag/fw-v0.1.3)又加入了 TheRARBG、TorrentDownload、YTS 和 LinuxTracker，总数达到十一个。

![我们测试时的 fw 搜索结果](/research-media/2027-01-02-frostwire-cli-ai-agents/search-results.png)

*我们测试时的 fw 搜索结果*

## 不停下来，就会一直上传

FrostWire 希望 AI 智能体下载完后继续把文件传给别人，这通常叫作“做种”。在我们的测试中，下载一结束，任务就切换到“做种”状态，之后一直持续上传。Leon 确认，除非暂停或删除传输任务，否则 fw 会一直做种。

用户可以限制上传速度，但目前的版本不能限制上传量与下载量的比例，不能设置时间上限，也没有完全不做种的选项。

这很快就会改变。在我们询问之后，Leon 把这三项功能都加进了公开代码，它们会出现在下一个版本中。

![下载完成十分钟后仍在做种](/research-media/2027-01-02-frostwire-cli-ai-agents/seeding.png)

*下载完成十分钟后仍在做种*

## 还处于早期阶段

给智能体的指南里有一句话涉及版权，要求它们在公开分享文件前取得明确授权。不过 Leon 承认，AI 智能体无法保证核实版权这件事一定做得到。

“智能体其实没法核实版权。它可以检查是谁发布的、寻找许可证，再把自己文件的哈希值和发布者提供的哈希值做比较，但最终决定权在下达指令的人手里。”这位 FrostWire 开发者说。哈希值可以理解为文件的数字指纹，用来判断两份文件是否相同。

Leon 强调，指南中关于检查版权的建议，fw 并不会强制执行。此后他修改了措辞，现在指南会告诉智能体：你无法核实版权，遇到不清楚的情况，要询问用户。

Leon 指出，这个工具还非常早期。圣诞节那天，FrostWire CLI 在 GitHub 上大约有 620 次下载，其中很多可能来自自动程序。目前 Leon 还举不出 AI 智能体实际使用它的例子。不过，可以做的事情没有止境。

**12 月 31 日更新：** FrostWire 此后发布了该工具的[新版本](https://blog.frostwire.com/2026/12/31/frostwire-cli-0-1-5/)，加入了做种限制，并默认开启 IceBridge 搜索。

*—*

FrostWire CLI 的发布介绍见[这里](https://blog.frostwire.com/2026/12/17/introducing-frostwire-cli/)。0.1.3 版的发布说明见[这里](https://github.com/frostwire/frostwire/releases/tag/fw-v0.1.3)，智能体使用指南见[这里](https://github.com/frostwire/frostwire/blob/master/cli/FROSTWIRE_CLI_SKILL.md)。

## 来源

- 来源：转译自 TorrentFreak 的 [FrostWire Launches BitTorrent Client for AI Agents](https://torrentfreak.com/frostwire-launches-bittorrent-client-for-ai-agents/)，作者 Ernesto Van der Sar，发布于 2026-12-30（Asia/Shanghai），含 2026-12-31 更新。非站内原创。
- 原文 3 张配图已收入站内 `public/research-media/2027-01-02-frostwire-cli-ai-agents/`，并放在正文对应位置。[FrostWire 发布视频](https://youtu.be/oeQxaBFiz9Y)以嵌入播放器的形式放在正文原位置，视频文件仍由 YouTube 提供。
- 资料截至 2027-01-02。英文正文、图表或链接页面若有更新，以原页为准。
