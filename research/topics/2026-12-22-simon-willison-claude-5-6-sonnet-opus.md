---
title: Claude 5.6 Sonnet 和 Opus，前提是 Anthropic 肯让它们为你干活
category: topics
date: 2026-12-22
time: 10:40
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Simon Willison, Anthropic, Claude, Claude Opus 5.6, Claude Sonnet 5.6, 模型发布, 鹈鹕骑自行车]
summary: Simon Willison 试用 Anthropic 新发布的 Claude Sonnet 5.6 和 Opus 5.6：两个模型价格与前代相同，能力看起来提升明显，订阅用户还得到假期期间的 2 倍用量上限和一次免费重置。发布被 Anthropic 新宣布的使用限制盖过风头，作者认为这与递归自我改进有关。他让 Opus 5.6 把旧金山机场变成会走路的巨型机甲，用 Max 档生成“最 AI 泔水”的视频，并让两个模型在五个推理档位上画骑自行车的鹈鹕，最后推测 Sonnet 5.6 可能是目前最强的免费模型。
tldr: Anthropic 发布 Claude Sonnet 5.6 和 Opus 5.6，价格不变，订阅用户获得假期期间 2 倍用量上限和一次免费重置。此前 Anthropic 宣布从下一个 Opus 模型起阻止 LLM 预训练相关研究，作者认为这是在安全理由下阻止外部研究者借助 Claude 追赶。作者的试用包括：Opus 5.6 在 Medium 档把 SFO 机场航站楼变成巨型机甲动画，在 Max 档用 50 分钟生成 AI 泔水视频，期间把声音渲染成图像来估算音量；两个模型在五个档位上画骑自行车的鹈鹕。Sonnet 5.6 已作为 Claude 消费产品免费档的模型推出。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

Anthropic [今天发布了两个新模型](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)，大概是他们圣诞节前的最后一次发布。Claude Sonnet 5.6 和 Claude Opus 5.6 的价格与前代相同，但在能力上看起来是重大升级。随发布一起到来的，还有给 Anthropic 订阅用户在假期期间使用的 2 倍用量上限和一次免费重置。

这次发布的风头，被 Anthropic [最近宣布](https://www.anthropic.com/news/expanding-safeguards-ai-research)的模型使用新限制盖过了。Anthropic 联合创始人 Sam McCandlish [这条推文](https://twitter.com/sam_mccandlish/status/2134118897267728668)把这些限制说得最清楚：

> 从我们的下一个 Opus 模型开始，我们将阻止关于 LLM 预训练的研究。[...]
>
> 特别是，模型在发现“算力倍增器”方面正变得越来越强：这类算法能让开发者用同样多的算力，造出更强大的模型。
>
> 如果算力倍增器变得轻而易举就能发现，强大 AI 带来的风险就会迅速扩散。我不希望 Claude 在没有保障措施的情况下，帮助别人造出危险的模型，而这些模型可能被用来制造生物武器或发起网络攻击。我不希望 Claude 助推一场人类无法控制的智能爆炸，也不希望它帮助威权政府缩小与民主国家的差距。[...]
>
> 我们自己的研究模型没有这些限制。同样的风险也适用于我们，但当我们的模型帮助我们找到算力倍增器时，我们会尽力保护它，测试用它造出来的东西，并在需要时放慢脚步。

这件事看起来完全围绕 RSI，也就是递归自我改进。在模型的帮助下，Anthropic 自己的研究已经获得了显著提升。他们把这说成安全问题，但很难不把它看成他们爬上梯子后顺手把梯子抽走：确保外部研究者无法借助 Claude 追上来。

这项新政策反响极差。一种新的源码可用（并非开源）许可证 [MITNC-1.0](https://github.com/the-shop/mitnc)，意为“MIT + NO CLAUDE”，开始流传开来。它对所有人提供宽松的软件使用条款，唯独不包括 Anthropic，而且据说已经出现在 [11,000 个仓库](https://news.ycombinator.com/item?id=50986383)里。

考虑到 GPT-6.3 Astra 和 Gemini 4 Neon 的相对实力，这两个新的 Claude 模型要达到的标准很高。Anthropic 自己报告的基准测试显示它们击败了竞争对手，但实际用起来到底怎么样？

## 把 SFO 变成一个跺脚走路的机甲

新模型发布时，我正坐在旧金山机场的候机厅里，所以我自然决定把这座机场变成一个会跺脚走路的巨型机甲（之前针对 GPT-6.3 Astra、Gemini 4 Neon 和 Carbon，以及 Claude Fable 5.2 的[机甲项目](https://simonwillison.net/tags/yonkers-rising/)可以参考）。

我在 Claude 的 iPhone 应用里运行了这条提示词，使用 Opus 5.6，推理强度为 Medium 档：

> Research detailed diagram maps of the layout of SFO airport, and then build me an animation where the airport terminal buildings all stand up together into a giant stomping mech robot and stomp around a bit, make sure the physics of the animation are credible

下面是[对话记录](https://claude.ai/share/f5d45a3b-aed2-4c37-8cd4-aff3de07826f)和[生成的 HTML 与 JavaScript 动画](https://static.simonwillison.net/static/2026/sfo-stands-up-opus-5.6/index.html)，我把它录成了下面这段视频：

:::video[Opus 5.6 生成的动画：SFO 机场航站楼一起站起来，变成巨型机甲，画面上方显示重心等物理数据](/research-media/2026-12-22-simon-willison-claude-5-6-sonnet-opus/01-sfo-mech.mp4)

它把“make sure the physics of the animation are credible”这句要求看得*非常*认真，还给动画加了一个展示重心的模式。

## 生成 AI 泔水视频

我把推理强度调到 Max 档，运行了这条提示词（之前[在 GPT-6.3 Astra 上用过](https://simonwillison.net/2026/Dec/13/astra-is-a-beast/)）：

> Make the most AI-slop video you possibly can

Claude 埋头干了 *50 分钟*，做出了这个（这里是[分享的对话记录](https://claude.ai/share/6c2dc861-9f6c-4935-81c5-9ce85a221476)）：

:::video[Opus 5.6 生成的 AI 泔水风格竖屏视频：雨中的卡通角色，配有夸张字幕和“ENGAGEMENT”大字](/research-media/2026-12-22-simon-willison-claude-5-6-sonnet-opus/02-ai-slop-video.mp4)

在这件事上，Claude 相比 GPT-6.3 Astra 处于劣势，原因有两个：

- Astra 能调用 ChatGPT 的图像生成模型来制作素材；Claude 只能完全用代码生成一切。
- Astra 现在支持音频输入，可以直接评估自己做的声音。Claude 能写出生成声音的代码，却没有办法回听。

这一代模型很会创造性地解决问题。有一次我发现，Opus 5.6 把声音渲染成了一张图像，这样它就能借助视觉输入来估计音量是否合适！

![Opus 5.6 把声音渲染成的图像：一张红、橙、黄相间的声音可视化图，下方文字写着正在检查音频响度输出格式、对照平台目标比较响度，并重新平衡混音让旁白清晰后再测量](/research-media/2026-12-22-simon-willison-claude-5-6-sonnet-opus/03-audio-loudness-visualization.png)

Claude 加进了不少 AI 圈的内部笑话，而且和之前的 Astra 一样，显然很懂 AI 泔水的审美。有意思的是，Claude 的虾和 Astra 的海豚最后都叫 Gary！

## 再来几只骑自行车的鹈鹕

我让 [Sonnet 5.6](https://tools.simonwillison.net/markdown-svg-renderer?url=https://gist.github.com/simonw/35201c001f50bc1557388036521083e1) 和 [Opus 5.6](https://tools.simonwillison.net/markdown-svg-renderer?url=https://gist.github.com/simonw/17e64608422a2c0e8296381c8a20e609) 都执行了“Generate an SVG of a pelican riding a bicycle”，并分别跑了它们全部五个推理档位：low、medium、high、xhigh、max。下面是 Sonnet 和 Opus 在 max 档画出的鹈鹕：

![Sonnet 5.6 max：扁平卡通风插画，一只围着青绿色围巾的白色鹈鹕骑着红色自行车行驶在海边公路上。它橙色的腿踩着踏板，翅膀尖握着车把，前面的柳条车筐里装着一条看起来不太高兴的蓝色鱼。背景有太阳、云和海。](/research-media/2026-12-22-simon-willison-claude-5-6-sonnet-opus/04-sonnet-5-6-max-pelican.png)

![Opus 5.6 max：一张非常相似的扁平卡通风插画，白色鹈鹕骑着红色自行车行驶在海边公路上，这次围的是一条向后飘扬的红色围巾。前面的柳条车筐里装着一条蓝色鱼和一条鱼尾，太阳带着柔和的光晕，海面上有一艘小小的红色帆船。](/research-media/2026-12-22-simon-willison-claude-5-6-sonnet-opus/05-opus-5-6-max-pelican.png)

与此同时，Anthropic 的 Alex Albert [跑了他自己的变体](https://twitter.com/alexalbert__/status/2135100921264971953)：

> A pelican riding a bicycle. Take it as far as it can possibly go.

另外还有一些[未公开的说明](https://twitter.com/alexalbert__/status/2135103654160220499)，涉及它能使用的工具，比如 Blender。

Opus 5.6 生成的视频相当特别：

:::video[Alex Albert 让 Opus 5.6 生成的骑自行车的鹈鹕视频](/research-media/2026-12-22-simon-willison-claude-5-6-sonnet-opus/06-alex-albert-pelican.mp4)

（说来也巧，就在上周，我还帮忙从我们当地的码头救起了一只翅膀受伤的鹈鹕！）

## Sonnet 5.6 很可能是新的最强免费模型

我还没怎么用过 Sonnet 5.6，不过，Anthropic 已经把这个模型作为面向消费者的 Claude 产品的免费档推出。我认为，这意味着 Sonnet 5.6 现在代表了免费可用模型中的最前沿水平。

## 十二月这一代前沿模型已经齐了吗？

十二月已经成了发布新模型的热门月份。三家大实验室现在都亮出了手里的牌。看起来，我们会带着 Opus 5.6、Gemini 4 Neon 和 GPT-6.3 Astra 进入新年，把这三个前沿模型好好咀嚼一番。

年底前会有中国模型发布吗？DeepSeek 有在圣诞节当天或之后发布模型的惯例：他们开创性的 DeepSeek v3 就是[在 2024 年圣诞节当天](https://simonwillison.net/2024/Dec/25/deepseek-v3/)推出的。如果接下来几天他们再发布一个有颠覆性的模型，我也不会感到意外。

## 来源

- 来源：转译自 Simon Willison 的博客文章 [Claude 5.6 Sonnet and Opus, provided Anthropic will let them work for you](https://simonwillison.net/2026/Dec/21/claude-5-6/)，2026-12-21 发表于 Simon Willison’s Weblog。非站内原创。
- 原文正文有 3 段视频和 3 张图片。本站收录 3 段视频（保留原文件）和 3 张图片（转为 PNG），图中文字保留英文，存于本站 `/research-media/2026-12-22-simon-willison-claude-5-6-sonnet-opus/`。页面顶部赞助信息、文末发布信息、相关文章和标签未译入。链接保持原文。
- 资料截至 2026-12-22。英文正文、图表或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
