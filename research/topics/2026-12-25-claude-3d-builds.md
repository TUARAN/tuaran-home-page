---
title: 用 Claude 3D Builds 把想法变成实体物件
category: topics
date: 2026-12-25
time: 10:30
topic_type: product
subjects: [ai_dev]
content_type: archive
tags: [Anthropic, Claude, Claude 3D Builds, 3D 建模, 3D 打印, CAD, Claude Opus 5.6, Claude Sonnet 5.6]
summary: Claude 3D Builds 是一种用来和 Claude 一起设计三维物体的新作品形式，目前处于测试版。描述想做的东西，或提供照片、草图、CAD 文件，Claude 会建出三维模型；你可以继续修改，在带真实物理效果的模拟里试用，再导出文件去 3D 打印或自己动手做。开始之前不需要计算机辅助设计经验。它面向 Claude Pro、Max 和 Ultra 套餐。
tldr: Claude 3D Builds 让你用对话设计三维物体：先描述想法，Claude 做出模型；再在模拟里拉动、推动或做应力测试，看看零件会怎样动、可能在哪里弯折；最后下载零件清单和文件，用于 3D 打印或其他制作方式。它目前是测试版，适用于 Claude Pro、Max 和 Ultra 套餐，每次设计消耗的用量比一次普通聊天更多。
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

今天，我们推出 [Claude 3D Builds](https://claude.ai/new/3d-builds)。这是一种新的作品形式（artifact），用来和 Claude 一起设计三维物体。描述你想做的东西，比如定制收纳，或者会自己动起来的玩具，Claude 就会建出一个三维模型。你可以继续和 Claude 一起修改这个模型，然后把它导出，拿去 3D 打印，或者自己动手做。开始之前，不需要有任何计算机辅助设计（CAD）经验。

这是一次早期展示，看看 Claude 怎样帮你设计可以做出来的实物。它也体现了 Claude Opus 5.6 和 Sonnet 5.6 在视觉推理和空间感知上的进步。

Claude 3D Builds 今天以测试版形式提供，适用于 Claude Pro、Max 和 Ultra 套餐。

![Claude 3D Builds 中一个壁挂式 LED 显示屏外壳的三个视图：完成后的显示屏显示时间、天气和下一班列车；设计被拆开，露出各个零件；中间部分正在做应力测试](/research-media/2026-12-25-claude-3d-builds/01-led-display-case.png)

*用 Claude 3D Builds 和 Opus 5.6 设计的壁挂式 LED 显示屏外壳。把设计拆开，可以看到各个零件怎样拼在一起；再做一次应力测试，可以估计它可能在哪里弯曲。*

## 设计它，试用它，把它做出来

每一次构建都从一段对话开始，最后得到一些文件。你可以用 3D 打印机把它们做成真实的实物，也可以只用剪刀和纸板。过程是这样的：

**设计它：** 描述你想做的东西，比如一个看起来像你家房子的鸟屋，或者发一张照片、一张草图，或一个 CAD 文件。写上关键尺寸，以及你打算怎么把它做出来。Claude 会做出第一版。之后，你可以在聊天里提出修改，直接在设计上留言标出要改的地方，或者调整尺寸和规格。这个设计很容易改来改去，而且随时可以回到更早的版本。

**试用它：** 在做出来之前，先看看设计能不能用。拉一拉挂在兔子造型衣架上的外套，或者推一下带轮子的玩具，看它怎么动。这些都发生在一个带有真实物理效果的模拟里。你也可以做一次应力测试，提前估计某个零件可能在哪里弯曲或断裂。凡是要承重、或者关系到安全的东西，也要在现实里测试这些零件。

**把它做出来：** Claude 会列出你需要的零件、每个零件怎么做，以及它们怎样拼在一起。下载这些文件，在 3D 打印软件里打开，或者继续在别的 CAD 程序里修改。不用 3D 打印？Claude 也可以帮你用别的方式来做，包括可打印的模板。

:::video[用 Claude 3D Builds 和 Fable 5.2 设计的有翅膀的独角兽玩具。推着它走，齿轮会让它的腿迈步，翅膀扇动](/research-media/2026-12-25-claude-3d-builds/02-winged-unicorn.mp4)

*用 Claude 3D Builds 和 Fable 5.2 设计的有翅膀的独角兽玩具。推着它走，齿轮会让它的腿迈步，翅膀扇动。*

## 开始使用

开始时，打开一个聊天，请 Claude 使用 3D Builds，并描述你想做的东西。Claude 会直接在对话里打开这个新的作品，并开始设计。你也可以从作品菜单里新建[一个 3D Build](https://claude.ai/new/3d-builds)。

这里有两个可以试试的提示词：

```
Use 3D Builds to design a low bookshelf with two shelves that fits under my window, 48 inches wide and 28 inches tall. I have a saw and a drill, and I want to use wood from the hardware store. Include a shopping list and assembly steps.
```

意思是：用 3D Builds 设计一个能放在窗下的矮书架，两层，宽 48 英寸，高 28 英寸。我有锯子和电钻，想用五金店买来的木头。请附上购物清单和组装步骤。

```
Use 3D Builds to make a winged unicorn that walks and flaps its wings when I push it. Show off the gears, skip the motors, and make sure I can print it on a home 3D printer.
```

意思是：用 3D Builds 做一个有翅膀的独角兽，我推它的时候，它会走路、扇翅膀。把齿轮露出来给人看，不要用电机，并确保我能用家用 3D 打印机把它打印出来。

3D Builds 的设计会计入你套餐的用量上限，而且每一次设计消耗的用量比一次普通聊天更多。我们的使用政策不允许武器和受版权保护的角色，Claude 会拒绝这类请求。关于套餐用量、文件格式，以及目前支持哪些能力，可以阅读我们的[帮助中心文章](https://support.claude.com/en/articles/19151300)。

## 来源

- 来源：转译自 Claude 官方文章 [Turn ideas into physical objects with Claude 3D Builds](https://claude.com/resources/articles/claude-3d-builds)，2026-12-21 发布，栏目为 Product updates，产品为 Claude apps，页面标注阅读时间 4 分钟。副题为 “Go from idea to 3D model with Claude 3D Builds, now in beta.” 页面未署名作者。非站内原创。
- 原文正文有 1 张图和 1 段视频：壁挂式 LED 显示屏外壳的三个视图，以及有翅膀的独角兽玩具演示。本站已收录这张 PNG 和这段 MP4，位置与原文一致，图注已译成中文。页面上的相关文章、订阅区和页脚未译入。两个示例提示词保留英文原文，并在各自下方附上中文意思。链接保持原文。媒体文件存于本站 /research-media/2026-12-25-claude-3d-builds/。
- 资料截至 2026-12-25。英文正文、图表或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
