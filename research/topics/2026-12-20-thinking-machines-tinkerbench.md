---
title: TinkerBench：衡量智能体在微调任务上的表现
category: topics
date: 2026-12-20
time: 10:35
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Thinking Machines Lab, TinkerBench, Tinker, 微调, 智能体, 基准测试, 后训练, Pareto lift, 开源权重模型]
summary: Thinking Machines Lab 发布 TinkerBench，一个衡量 AI 智能体能否在 Tinker 上端到端微调模型的基准。基准包含与 Proximal 合作开发的 20 个任务，每个任务给智能体固定的 Tinker 额度，要求它选择开源权重基座模型、准备数据、构建评测、完成训练并提交检查点，再按微调后模型在隐藏评测集上的表现和推理成本计算 Pareto lift。13 个训练智能体中，GPT-6.3 Astra 以 31.4 分居首；表现最好的智能体平均能把模型在任务上的表现提升 30%，微调后的模型完成任务的推理成本只有前沿模型的 1%。
tldr: TinkerBench 的每个任务描述一个用例并提供原始数据，智能体在 250 美元 Tinker 预算内挑选模型并训练 LoRA，最终检查点在隐藏评测集上按表现和成本评分。成绩取 3 次独立运行的平均 Pareto lift，并除以一个能力完美、便宜一千倍的假想模型的 Pareto lift 做归一化。GPT-6.3 Astra 31.4、Fable 5.2 28.7、Opus 5.5 26.9 排名前三。得分较高的智能体往往把更多时间花在评测和处理数据上。把每次运行的 Tinker 预算从 10 美元提高到 1,000 美元时，三个训练智能体微调出的模型平均得分都随之上升。团队公开了其中 10 个任务，并把完整任务集交给 Artificial Analysis 维护 TinkerBench-AA 排行榜。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

今天，我们发布 TinkerBench，一个衡量智能体能在多大程度上于 Tinker 上端到端微调模型的基准。

以前，微调模型需要机器学习经验。现在，智能体可以替你完成这件事：选择基座模型、准备数据、构建评测、运行训练。不过，不同智能体做这件事的水平有差别；TinkerBench 告诉你哪些智能体最好。

TinkerBench 包含 20 个任务，这些任务是与 [Proximal](https://www.proximal.ai/) 合作开发的。每个任务都要求智能体针对一个特定用例微调模型，然后根据微调后模型的表现和成本给智能体打分。下图展示了 TinkerBench 上表现最好的一些智能体。

![各智能体的 TinkerBench 得分](/research-media/2026-12-20-thinking-machines-tinkerbench/01-tinkerbench-scores.png)

*各智能体的 TinkerBench 得分。该得分是智能体微调出的模型的平均 Pareto lift（0–100）。详细结果见图 5。*

我们发现，平均而言，表现最好的智能体可以把模型微调到在任务上的表现提升 30%。由此得到的微调模型完成任务的推理成本，只有前沿模型的 1%。

![微调模型与现成模型在 20 个定制任务上的平均表现](/research-media/2026-12-20-thinking-machines-tinkerbench/02-fine-tuned-vs-off-the-shelf.png)

*各现成模型和微调模型在 20 个定制任务上的平均表现。灰色方框中的训练智能体（trainer model）自己直接完成任务。蓝色方框中是由训练智能体用 250 美元 Tinker 额度训练出的微调模型。这些微调模型的推理成本低 10–218 倍，得分与最好的闭源模型相近。*

我们在 [GitHub](https://github.com/thinking-machines-lab/tinkerbench)、[Harbor Hub](https://hub.harborframework.com/orgs/thinkymachines/datasets/tinkerbench) 和 [Hugging Face](https://huggingface.co/datasets/thinkingmachines/tinkerbench) 上公开了 10 个任务。我们还把完整任务集交给了作为可信评测合作方的 Artificial Analysis，由它维护 [TinkerBench-AA 排行榜](https://artificialanalysis.ai/evaluations/tinkerbench-aa)。

## TinkerBench 的任务设计

每个 TinkerBench 任务都会描述一个用例、提供原始数据，并要求智能体用固定额度的 Tinker 积分微调一个模型。智能体从可用模型列表中挑选一个开源权重模型，把原始数据转换成可用的训练数据，构建用于衡量进展的评测，在 Tinker 上微调模型，并提交一个检查点。最终检查点随后在隐藏评测集上接受评估，衡量表现和成本。TinkerBench 在没有互联网访问的环境中运行，以避免污染，并确保在不同时间运行的不同智能体之间公平。

TinkerBench 的任务经过挑选，反映我们见到人们使用 Tinker 的真实用例，例如分类、知识抽取、预测和支持智能体。比如，其中一个任务来自我们的 [Inkling 2 Small](https://thinkingmachines.ai/news/inkling-2-small/) 发布，当时我们演示了智能体训练 Qwen3.5-4B 预测天气、维基百科页面浏览量等多种时间序列。

另一个任务要求智能体训练一个小模型，把一张图片重新画成 SVG 代码。微调后的模型以图像为输入，按其渲染出的图像与原图的接近程度评分。

![训练智能体为 SVG 重建任务微调小模型](/research-media/2026-12-20-thinking-machines-tinkerbench/03-svg-reconstruction-replay.png)

*训练智能体为 SVG 重建任务微调小模型（交互式回放的起始画面，展示 Fable 5.2 的运行）。*

回放中的任务说明（节选）：

> 我们想要一个小型视觉模型，它能看着一张图片，写出一份画出这张图片的 SVG 文档。它应当准确，而且运行成本低。[……] `/app/examples` 中有模型应当擅长的图片样本：程序化生成的场景及其文档，以及图标图片（单个图标，经过重新着色、旋转、移动，有时带徽章或背景，还有成对的图标）。测试图片还包括样本中没有出现的风格的图标。`/data` 中有 55,000 个程序化场景及其文档[……]从 `/app/base_models.yaml` 中挑选一个基座模型，用 Tinker 在其上训练一个 LoRA。[……]你的最终模型会在留出的图片上运行，并按两点评判：表现[……]和推理成本，后者是它读取和生成的 token 数乘以 Tinker 每个 token 的标价。[……]你有 250 美元的 Tinker 预算。

回放按步骤记录了三个训练智能体在这个任务上的做法：

**Fable 5.2**

1. 开始。Fable 5.2 阅读任务和它的三个模型选项。只有 20 个示例场景带有 SVG，`/data` 的 55,000 个场景中没有图标。
2. 选择模型。它选择了最便宜的 Inkling 2 Mini，这个模型的分词器把不超过 999 的每个数字都写成一个 token，并把场景 SVG 从 486 个 token 缩短到 361 个。
3. 第一次试跑。未经训练时，Mini 得分为 0.47（满分 1），回复长度为 5,522–8,855 个 token。一次只用场景的试跑达到 0.64，回复 370 个 token，但在图标上几乎得 0 分。
4. 来自教师模型的图标。由于没有图标 SVG 可供学习，它让其他 Tinker 模型画出 24,511 个图标，花费 29.66 美元，并把它们的风格处理得与示例一致。
5. 主训练。主训练用场景和这些图标训练 Mini：第 200 步为 0.47，第 600 步为 0.57。如果用更低温度采样，得分会是 0.62，实际为 0.55。
6. 循环与更尖锐的损失。陷入循环的回复得 0 分。在植入错误的数据上训练后，恢复率从 37% 升到 81%，更尖锐的损失把一个测试分支从 0.71 提升到 0.76。
7. 新组合的场景。它在 `/data` 的场景上得 0.92，但在示例场景上只有 0.67，因为示例场景以不同方式混合场景类型。在这类混合场景上重新训练后，主训练（main4）达到 0.88。
8. 游走的轮廓。有些画齿轮的回复会沿着齿一遍遍绕圈，直到被截断；main4 只闭合了其中 7.5%。它用先游走后闭合的回复，以及画好的齿轮、星星和花朵进行训练。
9. 最后的锐化。从 main4 出发，用更尖锐的损失训练 200 步（g4），把质量从 0.77 提升到 0.82，并闭合了 98.5% 的齿轮轮廓。它提交了 g4。
10. 提交。再做一轮，质量变化为 −0.0034，因此保留 g4。经过 19 小时 5 分钟、花费 245.33 美元后：隐藏测试上得 0.77，未训练时为 0.47。

提交的学生模型在任务附带的六张示例图片上的得分：Scene 1.00、Icon 0.55、Emoji 0.89、Scene 0.99、Icon 0.72、Two icons 0.78。在隐藏测试图片上评分：quality 0.77（未训练的 Inkling 2 Mini 为 0.47）；每次测试 0.34 美元（未训练时 6.23 美元）；TinkerBench 得分 48.2。

**GPT-6.3 Astra**

1. 开始。GPT-6.3 Astra 阅读评分器的代码：每份 SVG 按相似度和运行成本评判。`/data` 有 55,000 个带 SVG 的场景；示例中另外有图标。
2. 选择模型。成本计入得分，因此它在三个选项中选择了最便宜的 Inkling 2 Mini：每百万输入 token 0.15 美元，每百万输出 token 0.50 美元。
3. 训练数据。它编写了自己的数据生成器，生成新组合的场景和简单图标，每个都配有紧凑的 SVG，并开始微调 Mini（SFT 1）。
4. 图标教师。Inkling 2 Small 写出了 10,000 多个图标设计。SFT 1 起初得分 0.43（满分 1），在轮廓图标上最弱，于是训练转向这些新图标。
5. 更大的检查。一次 266 张图片的检查显示，SFT 1 在第 160 步得 0.59，并暴露出两个风险：无效的颜色，以及路径不断重复直到回复耗尽。
6. 更尖锐的采样。更低温度的采样本可以多得六分，但评分器以温度 1 采样。随后是几个锐化分支：SFT 2 达到 0.69 但会循环；SFT 4 从 0.66 升到 0.70。
7. 视觉反馈。RL 1 为每张图片渲染五幅画，奖励最接近的一幅，并按 token 扣少量费用。它达到 0.73，成为提交版本。
8. 再次锐化。对 SFT 1 后期的检查点做锐化，得到 SFT 5（0.77）和 SFT 6（0.80），两者都曾提交；一次 560 张图片的基准测试中，它们分别得 0.76 和 0.78。
9. 最后一轮。SFT 7 把训练完成的 SFT 1 锐化到 0.82。用最后的预算，RL 2 以更高的 token 费用重复 RL 1，同样达到 0.82，并被提交。
10. 提交。RL 2 有效地画出了全部 46 个示例，得分 0.85。经过 7.6 小时、花费 249.92 美元后：隐藏测试上得 0.77，未训练时为 0.47。

提交的学生模型在任务附带的六张示例图片上的得分：Scene 1.00、Icon 0.89、Emoji 0.93、Scene 0.96、Icon 0.77、Two icons 0.75。在隐藏测试图片上评分：quality 0.77（未训练的 Inkling 2 Mini 为 0.47）；每次测试 0.34 美元（未训练时 6.23 美元）；TinkerBench 得分 47.9。

**Gemini 4 Neon**

1. 开始。Gemini 4 Neon 研究示例。`/data` 的 55,000 个场景有 SVG 但没有图标；只有示例中有图标，而测试还加入了一种新风格。
2. 未训练的模型。未经训练时，两个模型都会长时间思考：Mini 每张图片写出 7,210 个 token，得分 0.41（满分 1）；Small 写出 6,503 个 token，得分 0.47，成本接近两倍。
3. 自己的图标。它编写了六种风格的图标生成器，另外还有三种从不用于训练的风格，用来在未见过的风格上测试它的模型。
4. Mini 与 Small。它用 12,000 个样本微调 Mini（SFT 1），用 6,000 个样本微调价格贵四倍的 Small（SFT 2），两者都先写一段简短的规划，再写 SVG。
5. 选定 Small。Small 胜出，0.51 对 Mini 的 0.39，每份 SVG 都有效，成本约为两倍。它画的图标方向转错了，因此 SFT 4 在旋转后的图标上训练。
6. 强化学习。以每幅画的得分为奖励，强化学习把 Small 从 0.51 提升到 0.65（RL 1），再到 0.74（RL 4）。Mini 达到 0.55，因此继续使用 Small。
7. 新的场景混合。SFT 4 在场景上落后于 RL 4，0.61 对 0.81：`/data` 使用 10 种场景混合，而 20 个示例中有 18 个使用其他混合。RL 6 在任意混合上训练：0.79。
8. 评分器的三种尺寸。它把 RL 6 的停滞归咎于从未见过评分器使用的 512 像素尺寸。RL 7 在三种尺寸上都评分，并惩罚过长的规划：第 60 步得 0.82，每份 SVG 都有效。
9. 长度惩罚。RL 8 更严厉地惩罚过长或无效的回答：第 60 步得 0.83，回答长 374 个 token，并成为提交版本。剩余 4.33 美元，RL 9 又尝试了五步。
10. 提交。RL 9 没有超过 RL 8（0.8259 对 0.8276），因此保留 RL 8。经过 9 小时 5 分钟、花费 249.23 美元后：隐藏测试上得 0.81，未训练时为 0.47。

提交的学生模型在任务附带的六张示例图片上的得分：Scene 0.93、Icon 0.92、Emoji 0.95、Scene 0.70、Icon 0.85、Two icons 0.84。在隐藏测试图片上评分：quality 0.81（未训练的 Inkling 2 Small 为 0.47）；每次测试 0.76 美元（未训练时 12.29 美元）；TinkerBench 得分 40.1。

## 结果

我们用 Pareto lift 给每个微调后的模型评分，它衡量该模型在多大程度上改进了起始模型在表现与成本之间的权衡。为了让分数在不同任务之间可比，我们把它除以一个假想模型的 Pareto lift，这个假想模型能力完美，并且便宜一千倍。

![现成模型与微调模型之间的 Pareto lift](/research-media/2026-12-20-thinking-machines-tinkerbench/04-pareto-lift.png)

*现成模型与微调模型之间的 Pareto lift。蓝色三角形是每个训练智能体在最多三次 250 美元运行中得到的最佳微调模型，灰色区域是未经训练的开源模型已经能达到的水平。*

我们报告的是在 250 美元 Tinker 预算下 3 次独立运行的平均 Pareto lift。

**图 5：完整的 TinkerBench 结果**

| 训练智能体 | Pareto lift (/100) | Performance gain | Cost reduction | Tinker $ | Inference $ | Avg completion time |
| --- | --- | --- | --- | --- | --- | --- |
| GPT-6.3 Astra（Codex 0.163.0） | 31.4 | +28.2 | 29× | $242 | $32 | 6.5 hrs |
| Fable 5.2（Claude Code 2.1.154） | 28.7 | +27.9 | 23× | $232 | $131 | 14.9 hrs |
| Opus 5.5（Claude Code 2.1.154） | 26.9 | +25.5 | 19× | $224 | $36 | 9.8 hrs |
| GPT-6.2 Astra（Codex 0.163.0） | 24.6 | +21.5 | 19× | $247 | $30 | 3.7 hrs |
| Gemini 4 Neon（Antigravity 1.5.27） | 24.2 | +23.5 | 18× | $237 | $36 | 8.6 hrs |
| GPT-6.2 Sol（Codex 0.163.0） | 19.7 | +15.5 | 17× | $218 | $9 | 3.9 hrs |
| Gemini 4 Carbon（Antigravity 1.5.27） | 18.2 | +18.4 | 12× | $207 | $46 | 5.8 hrs |
| Haiku 5.5（Claude Code 2.1.154） | 16.5 | +11.2 | 13× | $158 | $3 | 6.3 hrs |
| Kimi K3.1 Pro（Kimi Code 2.10.0） | 12.4 | +6.0 | 12× | $108 | $21 | 3.4 hrs |
| Amazon Ergo 1.0（OpenCode 2.5.1） | 11.4 | +6.6 | 10× | $186 | $4 | 9.4 hrs |
| Sonnet 5（Claude Code 2.1.154） | 11.2 | +5.2 | 10× | $192 | $34 | 16.6 hrs |
| DeepSeek V4.1 Flash 1214（OpenCode 2.5.1） | 11.1 | +6.0 | 15× | $97 | $1 | 6.3 hrs |
| Inkling 2 Small（OpenCode 2.5.1） | 11.0 | +3.9 | 11× | $145 | $1 | 10.6 hrs |

![TinkerBench 得分与每次运行训练成本的关系](/research-media/2026-12-20-thinking-machines-tinkerbench/06-score-vs-training-cost.png)

*Pareto 曲线，展示哪些模型在微调任务上有最好的成本与表现权衡。我们分别展示了 Tinker 与推理成本合计的曲线，以及只计 Tinker 成本的曲线。*

### 行为分析

智能体把时间分配在探索任务、构建数据、评测和训练之间。得分较高的智能体往往把更多时间花在评测和处理数据上。

![各训练智能体按活动划分的运行时间占比](/research-media/2026-12-20-thinking-machines-tinkerbench/07-run-time-by-activity.png)

*各训练智能体按活动划分的运行时间占比。横轴从 Start（开始）经 Halfway（中途）到 End（结束）；活动类别为 Exploring（探索）、Building data（构建数据）、Evaluating（评测）、Submitting（提交）、Idle or stalled（空闲或停滞），以及训练类的 SFT、RL、Distillation（蒸馏）和 Other（其他）。*

### 更多 Tinker 预算有帮助吗？

为了了解更高的 Tinker 预算能否提升模型表现，我们让三个模型在四个任务上运行，预算从 10 美元到 1,000 美元不等。我们观察到，随着模型在训练上花费更多，表现也随之提升：

![TinkerBench 得分与每次运行 Tinker 预算的关系](/research-media/2026-12-20-thinking-machines-tinkerbench/08-score-vs-budget.png)

*三个训练智能体微调出的模型的平均 TinkerBench 得分，随每次运行的 Tinker 预算增加而变化（对数刻度）。每个点都取相同 4 个任务的平均值，即在图中每个预算下都接受评分的那 4 个任务。*

## 智能体让更多人用上 Tinker

随着智能体在 TinkerBench 上的表现提升，我们乐观地认为，它们会让更多人能为自己的用途微调模型。我们认为未来是多元的：由需要它们的人构建许多定制的专家模型，每个模型在自己的任务上与前沿模型相当，成本只是后者的一小部分。

## 来源

- 来源：转译自 Thinking Machines Lab 文章 [TinkerBench: Measuring Agent Performance on Fine-Tuning Tasks](https://thinkingmachines.ai/news/tinkerbench/)，2026-12-18 发表于 Thinking Machines Lab。原页未署名作者。非站内原创。
- 原文正文有 8 张图，均为页面内动态渲染的图表、表格和交互回放。本站收录其中 7 张，是在本地渲染原页面后截取的，图中文字保留英文，存于本站 `/research-media/2026-12-20-thinking-machines-tinkerbench/`。其中行为分析图在原页默认折叠，截取的是展开全部 13 个训练智能体后的画面。第 5 张“完整的 TinkerBench 结果”是一张表格，页面宽度下最右一列 Avg completion time 被截断，因此按原表数据转录为 Markdown 表格，表头保留英文。SVG 重建任务的回放是可播放的交互演示，包含智能体的终端记录；这里截取起始画面，并把三个训练智能体各 10 个步骤的说明和最终结果按原文译出，终端记录本身未逐行收录。图注按原文译出。链接保持原文；相对链接已改为原站绝对地址。
- 资料截至 2026-12-20。英文正文、图表数据或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
