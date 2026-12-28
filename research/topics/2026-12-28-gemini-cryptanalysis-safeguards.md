---
title: 为 Gemini 增设专门的密码分析防护
category: topics
date: 2026-12-28
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Google DeepMind, Gemini, 密码分析, AI 安全, 后量子密码, 生成式 AI 禁止使用政策, 双重用途]
summary: Google DeepMind 宣布更新《生成式 AI 禁止使用政策》，更明确地禁止用其模型降低广泛使用的密码的安全性，并已开始在最新的 Gemini 模型（目前是 Carbon 和 Neon）上推出专门的密码分析防护。这些防护针对破解广泛使用的密码方案、削弱密码学依赖的困难性假设，以及以影响密码学的方式缩小计算复杂度类别之间差距的请求。DeepMind 表示会尽量减少对防御性安全、教育和科学研究的影响，防御方仍可用 Gemini 迁移到后量子密码、做安全审查，学术场景下的密码学教学和数学证明工作也会继续得到支持。
tldr: 现代密码学保护着私人通信、金融系统、软件更新和云基础设施，而 AI 用于密码分析正在加快破解广泛使用的密码的风险。12 月 2 日，美国国家安全局、网络安全和基础设施安全局与国家网络总监办公室发布建议，敦促加快迁移到后量子加密，DeepMind 与另外七家 AI 实验室和互联网公司一起承诺支持这一过渡。DeepMind 将更新《生成式 AI 禁止使用政策》，并已开始在 Gemini 的 Carbon 和 Neon 模型上推出防护。DeepMind 预计这些护栏只会影响数量有限、非常具体的请求，防御性安全工作、密码学教学和数学证明仍可照常使用 Gemini。DeepMind 承认 AI 防护偶尔会造成不必要的拒绝，并表示正在持续改进以减少误报。
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

防止有人用 Gemini 破解广泛使用的密码方案

现代密码学支撑着互联网的安全，从私人通信、金融系统，到软件更新和云基础设施，都靠它来保护。不过，密码分析（研究如何攻击密码方案的领域）最近的进展表明，如果攻击者手里有 AI 或量子计算机，一些广泛使用的密码方案就没有过去人们以为的那么安全。尤其是，把 AI 用在密码分析上，正在迅速加大广泛使用的密码被破解的风险。

本月早些时候，这类进展促使美国国家安全局、网络安全和基础设施安全局以及国家网络总监办公室在 12 月 2 日发布了一份建议，敦促各方加快迁移到后量子加密。后量子加密指的是一类即使面对未来的量子计算机，也被设计为仍然难以破解的加密方法。我们与另外七家 AI 实验室和互联网公司一起，[承诺投入力量](https://blog.google/innovation-and-ai/technology/safety-security/post-quantum-cryptography-statement/)支持这一关键过渡。

在与防御方进行广泛讨论、并与美国政府沟通之后，同时与我们对网络攻击以及化学、生物、放射性或核（CBRN）滥用等风险的既有限制保持一致，我们将更新《生成式 AI 禁止使用政策》，更明确地写明：禁止使用我们的模型来降低广泛使用的密码的安全性。

配合这次政策更新，我们已经开始在最新的 Gemini 模型（目前是 Carbon 和 Neon）上推出防护措施。这些措施旨在防止有人用 Gemini 去做三类事情：破解广泛使用的密码方案；削弱密码学所依赖的困难性假设（也就是密码学赖以成立的“某些计算问题极难求解”这一前提）；或者以影响密码学的方式，缩小不同计算复杂度类别之间的差距。

我们知道，开发者和研究人员能够不间断地使用 Gemini 有多么重要。因此，我们非常小心地尽量减少新防护措施对防御性安全、教育以及科学其他领域的影响。采取这些步骤后，我们预计这些护栏只会影响数量有限、非常具体的请求。

具体来说，从事网络安全工作的防御方仍然可以用 Gemini 把代码迁移到后量子密码，并用密码库保护自己的软件。在密码用途之外，他们也可以像以前一样继续保护自己的软件和系统，例如开展安全审查、重写系统的某些部分以增强安全性，或者执行防御性安全操作。

在学术研究方面，Gemini 会继续支持对密码学和密码分析算法的教学与教科书式学习。Gemini 也会继续协助生成和检查数学证明，例如我们用 [AlphaProof Code](https://deepmind.google/blog/introducing-alphaproof-code/) 对 Signal 协议做形式化验证的工作，同时也会继续协助更广泛的数学和科学问题。

我们承认，针对密码分析这类双重用途操作（同一项能力既能用于正当目的，也能被用来造成危害）的 AI 防护，偶尔会导致不必要的拒绝。我们正在持续改进这些防护措施，以减少误报。

我们也会继续与网络防御方合作，包括通过我们的 [Fairwind Program](https://deepmind.google/fairwind-program/)，推动针对网络威胁的稳健防御，最终提升所有人的网络安全水平。

## 来源

- 来源：转译自 [Dedicated cryptanalysis safeguards for Gemini](https://deepmind.google/blog/dedicated-cryptanalysis-safeguards-for-gemini/)，作者为 Google DeepMind（原页未署名个人作者），发布日期 2026-12-27，栏目为 Models，副题为 “Preventing the use of Gemini for breaking widely used cryptographic schemes”。非站内原创。
- 原文正文没有配图、表格或视频，页面上的图片只有导航栏与页脚的产品图标和站点标志。原页的社交分享图（og:image）只是印有英文标题的标题卡，未收录。因此中文稿没有配图，媒体目录 /research-media/2026-12-28-gemini-cryptanalysis-safeguards/ 为空。正文中的三个链接保持原文。
- 资料截至 2026-12-28。英文正文、图表或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。