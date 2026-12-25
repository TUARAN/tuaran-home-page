---
title: Gemini DemoLab：Google 团队公开的四个 Agent Skills，覆盖深度研究、前端设计、视差页面和研究配图
category: topics
date: 2026-12-25
time: 10:55
tags: [DemoLab, Gemini, Agent Skills, 深度研究, 前端设计, Claude Code, Codex, Cursor, 开源]
topic_type: product
subjects: [ai_dev]
content_type: guide
summary: 2026 年 12 月 25 日的舆情事件列表中有“Demolab：用于 Gemini 模型演示的技能、提示词和脚本”。DemoLab 是 google-gemini 组织下的开源仓库，收录 Gemini 团队制作和测试的 Agent Skills。以下根据仓库说明，介绍它是什么、里面有哪四个技能、怎样装到常见编程助手里，以及官方支持范围和评测数字的限度。
tldr: DemoLab 的仓库说明称，它是 Gemini 团队构建和复现模型演示所用的技能、提示词和脚本库，许可证为 Apache-2.0。目前列出四个技能：deep-research、gemini-frontend-design、nano-banana-parallax、research-visuals。可以用 Vercel 的 skills CLI、Context7、Antigravity、Claude Code、Cursor 或 Codex 安装。仓库声明这不是 Google 官方支持的产品。截至 2026-12-25，GitHub 约 9453 个 star。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

让编程助手做网页、做调研或配图时，常见做法是把要求一遍遍写进提示词。Agent Skills 换了一种放法：把一套可复用的做法写成技能文件，在任务需要时再交给助手。2026 年 12 月 25 日，站内舆情事件列表中有“Demolab：用于 Gemini 模型演示的技能、提示词和脚本”一条，对应仓库 [google-gemini/demolab](https://github.com/google-gemini/demolab)。[1] 这里整理它提供了什么、适合谁、怎么安装。

截至 2026-12-25，该仓库约有 9453 个 star，许可证为 Apache-2.0，创建于 2026 年 10 月 20 日，最近一次推送在 2026 年 12 月 24 日。[2]

## 它是什么

仓库首页的标题是 Gemini DemoLab，副标题是“来自 Gemini 团队的创意、前端和实验性 agent skills 库”。说明文字把 Skills 描述为一种轻量、开放的做法：在任务需要时，给编程助手提供可复用的 craft、设计方向和工作流指导，而不把每一条提示词都写得很长。[1]

仓库名称和舆情标题强调“演示”，正文则把用途落在设计并构建应用、网页界面和交互演示上。它提供的是技能文件和安装方式，使用者仍然需要自己的编程助手和相应模型。

## 四个技能

| 技能 | 仓库说明中的用途 |
| --- | --- |
| deep-research | 针对复杂主题做深度、多智能体研究：派出并行子代理，分别检索、核对一手来源，再综合成带引用的报告 |
| gemini-frontend-design | 按需求设计和构建网站、Web 应用，覆盖开屏形式、布局、颜色、字体、自定义图像、文案，以及创建或改版时的动效 |
| nano-banana-parallax | 构建随滚动推进的 4K 多层 2.5D 视差叙事网站，使用 Gemini Nano Banana 3 的原生透明能力、Node.js 与 sharp 的 RGBA 流程，以及 Playwright 像素对比检查 |
| research-visuals | deep-research 的配套技能，把已核对的证据做成图表、示意图、硬件剖视、编辑或科学插图和地图，使用 HTML/SVG 与 Gemini Nano Banana 3，表格保持原生形式 |

来源：仓库 README。[1]

仓库还给出了这些技能的评测结果，都是 Gemini 团队自己的评估：[1]

- deep-research：在数百次盲评中，使用 Gemini 4 模型时，评审更偏好加上该技能后的输出，比例超过 90%。
- gemini-frontend-design：用户偏好带该技能生成的前端设计，对比不使用技能时为 67%，对比流行的第三方前端设计技能时为 75%。
- nano-banana-parallax：面向 Gemini Nano Banana 3，说明称这是首个具备原生图像透明能力的 Nano Banana 模型。默认侧重摄影驱动的叙事网站；如需结账流程等额外页面，可以再要求助手补上。
- research-visuals：在 40 个主题的盲评中，deep-research 搭配 research-visuals，对比 deep-research 单独使用并渲染 Mermaid 图，在 80 次定向比较中赢了 78 次。

这些比例来自仓库自述，评测设置没有在这里复现。它们可以说明团队希望技能解决什么问题，不能直接当成在其他模型和任务上的效果。

<figure class="research-inline-diagram">
<svg viewBox="0 0 760 230" role="img" aria-label="DemoLab 四个技能的分工">
<g font-size="12" text-anchor="middle">
<rect x="20" y="55" width="170" height="110" rx="8" fill="#E6F1FB" stroke="#185FA5"/>
<text x="105" y="90" font-weight="600">deep-research</text><text x="105" y="114">并行检索与核对</text><text x="105" y="134">带引用的报告</text>
<rect x="205" y="55" width="170" height="110" rx="8" fill="#E6F1FB" stroke="#185FA5"/>
<text x="290" y="90" font-weight="600">research-visuals</text><text x="290" y="114">把证据做成</text><text x="290" y="134">图表、示意图、地图</text>
<rect x="390" y="55" width="170" height="110" rx="8" fill="#D9F0E5" stroke="#1D9E75"/>
<text x="475" y="90" font-weight="600">gemini-frontend-design</text><text x="475" y="114">布局、颜色、字体</text><text x="475" y="134">文案与动效</text>
<rect x="575" y="55" width="165" height="110" rx="8" fill="#F2C9B8" stroke="#D85A30"/>
<text x="657" y="90" font-weight="600">nano-banana-parallax</text><text x="657" y="114">滚动驱动的</text><text x="657" y="134">2.5D 视差页面</text>
</g>
<text x="380" y="200" text-anchor="middle" font-size="12">research-visuals 是 deep-research 的配套技能；另外两个面向网页与演示页面 [1]</text>
</svg>
<figcaption>图 1：DemoLab 当前列出的四个技能 [1]。</figcaption>
</figure>

## 适合谁

适合已经在用编程助手、并且经常做这几类任务的人：需要带出处的资料综述，需要改网页视觉，或者想做滚动视差一类的展示页。技能本身不替代模型，说明里的评测也绑定 Gemini 4 或 Nano Banana 3，换用其他模型时效果需要自己看。

如果要找的是 Gemini API、Live API 和官方 SDK 的技能，仓库指向另一个项目 [google-gemini/gemini-skills](https://github.com/google-gemini/gemini-skills)。[1]

## 怎么安装

仓库列出了几种安装方式。建议按需安装单个技能。[1]

用 Vercel 的 skills CLI：

```sh
npx skills add google-gemini/demolab --skill deep-research
npx skills add google-gemini/demolab --skill gemini-frontend-design
npx skills add google-gemini/demolab --skill nano-banana-parallax
npx skills add google-gemini/demolab --skill research-visuals
npx skills add google-gemini/demolab --list
```

用 Context7：

```sh
npx ctx7 skills install /google-gemini/demolab deep-research
```

在 Claude Code 中：

```sh
/plugin marketplace add google-gemini/demolab
/plugin install demolab@demolab
```

在 Cursor 中，使用编辑器命令 `/add-plugin google-gemini/demolab`。在 OpenAI Codex 中：

```sh
codex plugin marketplace add https://github.com/google-gemini/demolab
codex plugin add demolab@demolab
```

Antigravity 则通过 AGY CLI 安装：`agy plugin install https://github.com/google-gemini/demolab`。[1]

以上命令依据仓库说明整理，没有在本机逐个安装验证。

## 限制

- 支持范围：仓库声明这不是 Google 官方支持的产品，也不在 Google 开源软件漏洞奖励计划范围内。[1]
- 模型依赖：部分技能明确针对 Gemini 4 或 Gemini Nano Banana 3，说明中的偏好比例也来自这些模型上的评估。[1]
- 技能数量：当前目录列出四个技能，后续可能增减，以仓库当时的说明为准。
- 费用：仓库本身是开源的；调用模型、生成图像是否产生费用，取决于所用助手和模型服务，仓库说明没有给出价格。

## 主要来源

资料核对至 2026-12-25（北京时间）。

1. [GitHub：google-gemini/demolab README](https://github.com/google-gemini/demolab)，2026-12-25 读取。
2. GitHub API：仓库 star 数、许可证、创建与推送时间，2026-12-25 读取。

持续验证：技能列表和安装命令是否随版本变化；自述评测是否有单独的评测说明。
