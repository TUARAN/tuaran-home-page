---
title: 从神经元到笔记：AI 智能体为什么学不会
category: topics
date: 2026-12-11
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Dor Cohen, 神经网络, 大语言模型, 智能体, 持续学习, 记忆, 权重]
summary: Dor Cohen 说明神经网络学到的东西存在权重里，而模型发布后权重冻结；聊天助手和智能体之后得到的新知识只能作为输入里的文字出现，所以它们会道歉、会记笔记，却不会因为你告诉它而改掉权重。
tldr: GPT-3 论文把 few-shot learning 定义成不允许更新权重的设定，学习却意味着权重改变。再训练会遗忘，而且一个模型要同时服务所有人。于是记忆、技能、检索和所谓的“大脑”，都是在决定每次把哪段文字放进提示。目前还没有产品能在不遗忘的情况下，从每个用户那里实时学习。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

![Dor Cohen 文章头图：From Neurons to Notes: Why AI Agents Can't Learn](/research-media/2026-12-11-dor-cohen-from-neurons-to-notes/header.png)

2020 年，OpenAI 把 GPT-3 论文题为 “Language Models are Few-Shot Learners”。同一篇论文把 few-shot learning 定义为 “no weight updates are allowed”。[1] 可学习意味着改变权重，而这里权重从未改变。五年后，Andrej Karpathy 这样说：“They don’t have continual learning. You can’t just tell them something and they’ll remember it.”[2]

你大概自己见过。向聊天助手或编码智能体指出一个错误，它会道歉。除非有什么把这件事写下来，下一次会话还会犯同样的错。这些工具仍然很有用。下面解释它们为什么不会从你告诉它们的事情里学习。

![图 1：核心论点一览——训练时权重改变，发布后冻结，使用阶段只读取、不学习；难以靠用户纠正再训而不遗忘，因此把知识写成文本（记忆、技能、检索、「大脑」）。](/research-media/2026-12-11-dor-cohen-from-neurons-to-notes/fig-01-argument-overview.png)

一张图里的论证：先训练，权重改变；再发布，权重冻结；然后使用，它读取，却不学习。若根据用户教它的内容再训练，它可能遗忘，而且一个模型要服务所有人。所以我们把这些写成文字：记忆、技能、检索、“大脑”。下面逐步展开，并附上来源。

下面用到的八个词：

- **神经网络**：由多层组成的函数，由从数据中学到的数字决定。
- **LLM**：大语言模型，一种预测下一个 token 的神经网络。ChatGPT 和 Claude 都运行在它上面。
- **Token**：一个词或词的一部分，是 LLM 读写的单位。
- **权重（w）**：网络内部学到的数字，它知道的一切都存在这里。
- **预训练**：最初也是最大的阶段：在大量文本上预测下一个 token。
- **后训练（微调）**：预训练之后、在更小且更有针对性的数据上继续训练，包括监督微调（SFT）和强化学习（RL）。
- **上下文窗口**：模型一次读入的文本：它是输入，不是权重，聊天结束后就消失。
- **遗忘**：在新东西上训练，损害了网络原本已经会做的事。

## 一个定义，从感知机到 LLM

我的硕士论文使用标准定义。[3] 神经网络是一个函数 fw，其中 w 是它的权重集合。它是若干层的复合：一层的输出是下一层的输入。每一层乘以一个矩阵，加上偏置，再施加非线性，例如 ReLU，g(x) = max(0, x)：

fw(x) = fk( … f2( f1(x) ) )

fi(x) = gi( Wi x + bi )

分类器随后选出最高分。下面是我论文里的玩具网络，附示例数字：

![图 2：带示例数字的微型分类器。](/research-media/2026-12-11-dor-cohen-from-neurons-to-notes/fig-02-tiny-classifier.png)

一个很小的分类器，附示例数字。输入 x = (0.80, 0.40)，w21 = 1.00。第 1 层得到 h = 0.60，第 2 层得到 y = (0.60, 0.56)，最高分对应类别 1。把 in1 拖到 0.7 以下，标签会翻转。提高 w21，类别 1 会覆盖更多输入。改变一个权重，就会改变网络的行为。这些权重只是示意。

网络知道的一切都在这些权重里。Rosenblatt 在 1958 年谈到感知机时就这样说，那是最早的网络之一：“the information is contained in connections or associations”。[4]

CNN（卷积神经网络）会复用权重。它们为图像而建，让一个小滤波器在画面上滑动，到处使用同一组权重。LeCun 1989 年的邮政编码识别器有 64,660 条连接，却只有 9,760 个不同的权重。[5] 我在上一篇文章里把这种内建假设叫作先验。2012 年，AlexNet 把这个想法放大到 6000 万个权重，赢得 ImageNet 图像识别竞赛，错误率 15.3%，亚军是 26.2%。[6]

LLM 改变的是输入和输出。CNN 的输入已经是数字：像素值。文本不是。所以 LLM 先把它切成 token，第一层再用训练中学到的查找表，把每个 token 变成一个数字向量（embedding）。这张表也是 w 的一部分。其余部分形式相同，但最后一层给词表里的每个 token 打分：Llama 3 的词表有 128,000 个。[7] 而且它循环运行。它选出一个 token，接到自己的输入后面，再把整个网络跑一遍：

![图 3：循环——打分、选取、拼接、重复。](/research-media/2026-12-11-dor-cohen-from-neurons-to-notes/fig-03-token-loop.png)

这个循环是：打分、选出、接上、重复。每个 token 以向量进入：cat → token #9,246 → [0.12, −0.80, 0.33, …]，Llama 3 405B 里是 16,384 个数。示意里，下一步的候选及份额是 mat 46%、floor 25%、sofa 19%、roof 8%、moon 2%。每按一次，整个网络运行一次并加上一个 token。分数、token ID 和向量是示意，百分比是这五个候选之间的份额；真实模型每一步都会给整个词表打分。

所以层变得更复杂了，但它仍然是函数 fw，它知道的东西存在 w 里。

## 改变 w 的三种方式

现代 LLM 分阶段训练，每个阶段改变的是同一组权重：

三个阶段，一组权重。

![图 4：三个阶段，同一套权重。](/research-media/2026-12-11-dor-cohen-from-neurons-to-notes/fig-04-three-stages.png)

1. **预训练：预测下一个 token → 知识。** Llama 3.1 405B：15.6 万亿个 token。[7] 一行代码会变成许多例子，每次都把下一个 token 藏起来。模型按它给真实 token 的概率被打分，然后权重被轻轻推动。在数万亿个 token 上重复。
2. **监督微调：模仿理想答案 → 格式。** 一项研究（LIMA）：1,000 个精选例子，没有 RL。[8] 每个例子是一个提示和我们想要的答案。打分方式和预训练一样，逐 token 进行，只是现在对着人们写下的答案。
3. **强化学习：追逐一个分数 → 更好的答案。** DeepSeek-R1-Zero 在一场数学竞赛上：解出率从 15.6% 到 77.9%。[9] 没有理想答案。模型去试，检查器给每次尝试打分。得分高的答案变得更可能出现。自动检查，例如最终答案是否正确，是常见的奖励。[10][9]

这些训练例子是示意。

让我意外的是，后面这些阶段，也就是后训练，有多便宜。例如 InstructGPT 是 GPT-3 被训练来遵循指令的版本。它的 RL 阶段用了 60 petaflop/s-days（一种总计算量单位），GPT-3 的预训练用了 3,640。大约是 1.6%。[11]

DeepSeek-R1 的训练成本大约是 DeepSeek-V3 的 5%，后者是它出发的模型。[12][13] 这两个比例是我根据论文里的数字自己算的。

如果后训练这么便宜，为什么你用的模型不会随着每一次纠正而更新？有两个原因。

## 再训练可能把事情弄坏

第一，只有一个模型，所有人共用，它得同时吸收每个用户的纠正。第二，也更重要，每一轮训练都可能损害模型已经知道的东西。后来的一篇综述说，McCloskey 和 Cohen 早在 1989 年就描述过这一点。[14] LLM 仍然受此困扰。你可以在一个小到能在浏览器里训练的网络上看见它发生：

![图 5：在浏览器里先后教微型网络两个任务。](/research-media/2026-12-11-dor-cohen-from-neurons-to-notes/fig-05-forgetting-demo.png)

试一试：让一个很小的网络先后学习两个任务。网络是 2 个输入 → 8 个隐藏单元（tanh） → 2 个输出（softmax）。损失是交叉熵。优化器是普通的随机梯度下降，一次一个例子，学习率 0.01。每个任务 80 个点。一个 epoch 是按打乱顺序把这些点过一遍。每个按钮会训练到该任务 97% 的训练点正确为止，最多 40 个 epoch。混入 A：把任务 A 的那一部分点加进任务 B 的训练集。每次使用相同随机种子，所以运行可以完全重复。

这是一个 2 输入、8 个隐藏单元的网络，在你的浏览器里现场训练。每个任务是分辨它的两种颜色。先在 A 上训练，再在 B 上训练，看 A 的曲线往下掉。然后按 Reset，选 30%，再训练 A 接着训练 B：A 会下降，然后部分回来。（一个 epoch 是把训练点过一遍。）

把旧数据混回去有帮助，演示里能看到。但 A 必须重新学会，这比遗忘花的时间更长，而且旧数据很少时，它回不到原来的水平。对 LLM 来说，这意味着保留一部分旧训练数据，每次训练时混进去。

真实的 LLM 也会这样遗忘。学会新事实之后，一个模型在先前知识测试上的分数，用普通微调下降了 89%。Meta 提出的办法是只更新一个特殊记忆层里的少数槽位，把下降减到 11%，但不是零。[15]

怎么训练也有关系。一项对小型 Llama 模型的研究里，监督微调让其他任务的分数下降 28% 到 39%，强化学习最多大约下降 3%，尽管它仍然可能遗忘。[16]

换句话说，我们可以在每次发布时训练一次模型，但要让它为每个用户持续训练、又不损害它已经知道的东西，仍然是未解决的问题。

## 其余的都是文字

所以权重在发布时冻结，从那以后，你教给模型的东西只能作为输入到达。这就是 GPT-3 标题里的那个 “learning”：它发生在 “within the forward-pass”，也就是模型阅读的时候。[1]

智能体呢？AI 智能体，例如编码智能体，是在循环里运行的 LLM。它读提示，使用终端或浏览器这类工具，并把需要的东西存进文件，下次再读。所以智能体“学会”的东西存在那些文件里，模型本身保持不变。

聊天助手也一样。ChatGPT 或 Claude 说它会记住某件事时，它保存一条笔记（或搜索过去的聊天），下次再读。[17][18] 基本上，每个记忆产品都在决定每次把哪段文字放进提示。

把新知识交给一个冻结模型的四种方式：

![图 6：给冻结模型塞新知识的四种方式。](/research-media/2026-12-11-dor-cohen-from-neurons-to-notes/fig-06-four-ways.png)

- **记忆**：从过去的聊天里保存的、关于你的笔记。例如：用户偏好简短回答，并用 Python 写代码。权重不变。
- **技能**：某项任务的说明，任务出现时再加载。例如：发布说明按领域归类变更，并链接每个 pull request。权重不变。
- **检索**：通过搜索你的文档找到的段落。例如：policy.md 写着 30 天内可退款。权重不变。
- **“大脑”**：从你公司数据里取出的事实。例如：账单团队负责退款；例外情况去 #payments。权重不变。

示例笔记是示意。这些描述跟随各类产品对自己的说法。[17][19][20][21][22]

这有用吗？有用，但有限度。2024 年，商业助手和长上下文模型在 LongMemEval 这个长对话记忆测试上出现了 “a 30% accuracy drop”。[23] 模型使用长提示中间部分的能力，也常常不如开头和结尾。[24] 笔记仍然有帮助。Anthropic 自己在一个数据库任务上的测试里，记忆把模型的平均分从 0.655 提高到 0.838。[25]

## 谁在设法解决它

自己调模型的情况好坏参半。Google 仍为 Gemini 提供调优。[26] 但 OpenAI 正在逐步停止自助微调，[27] Anthropic 的 API 不提供这项能力。[28] 有一个较早的 Claude 模型曾可通过 Amazon 调优，直到今年退役。[29] 我觉得这说明调优比看上去更难。

人们仍在三个层面上做这件事：

- **一家公司：** Google 在自己的代码上微调了一个模型，[30] 一家叫 Engram 的初创公司在客户自己的数据上训练模型。[31]
- **所有用户一起：** 2025 年，Cursor（现为 Grok Build）描述过根据人们接受哪些建议， “frequently throughout the day” 更新它的自动补全模型。[32][33]
- **每个用户：** 最近的预印本给每个用户一小份自己的权重附加，或一个学到的数字向量，并随着反馈到来而更新。[34][35]

就我所知，还没有产品能在不遗忘的情况下，从每个用户那里实时学习。今天的模型和智能体照样很好用，更好的模型或架构将来也许能补上这个缺口。在那之前，LLM 会继续像 GPT-3 那样“学习”：阅读我们放进提示里的东西。

合理的反对意见：

- **“我的聊天反正会训练下一个模型。”** 有些会：除非你选择退出，OpenAI 可能使用消费者聊天；Anthropic 让你选择是否允许。[36][37] 那是在训练下一个模型，并且和所有人的数据混在一起。Anthropic 还指出，“models released today began development 18 to 24 months ago”。[36]
- **“不向用户学习是一项特性。”** 部分如此。Microsoft 的 Tay 本想通过互动变好，24 小时内 “a coordinated attack by a subset of people exploited a vulnerability”。[38] 用 10 个有害例子，就能把 GPT-3.5 Turbo 的安全训练去掉。[39]
- **“上下文就是学习。”** 这是 Letta 的立场：“The weights are temporary; the learned context is what persists.”[40] 我认为这是合理的设计。我的意思只是，这种学习存在笔记里，权重保持不变。

细节说明：

- 分类器和下一个 token 的数字是示意。论文用符号写出了那个网络。
- token 查找等同于用一个 one-hot 向量（全是 0，只在该 token 的 ID 处为 1）乘以 embedding 矩阵。真实代码只是读取那一行。
- V3 的成本不含更早的研究和实验，R1 的成本不含其预备实验；5% 比较的是 R1 的 147K GPU 小时（一块芯片运行一小时）和 V3 的 2.788M。
- 若干来源是预印本，不是经过同行评审的论文。参考文献列表作了标注。

## 参考文献

1. Brown et al. Language Models are Few-Shot Learners. NeurIPS 2020. §1, §2, Fig. 1.1.
2. Karpathy & Patel. Andrej Karpathy: AGI is still a decade away. Dwarkesh Podcast, October 17, 2025. Transcript.
3. Cohen & Strichman. Automated Repair of Neural Networks. arXiv 2207.08157, 2022 (based on my M.Sc. thesis, Technion). §2.3, App. A. Preprint.
4. Rosenblatt. The Perceptron: A Probabilistic Model for Information Storage and Organization in the Brain. Psychological Review 65(6), 1958. p. 387.
5. LeCun et al. Backpropagation Applied to Handwritten Zip Code Recognition. Neural Computation 1, 1989. p. 546.
6. Krizhevsky, Sutskever & Hinton. ImageNet Classification with Deep Convolutional Neural Networks. NeurIPS 2012.
7. Llama Team, AI @ Meta. The Llama 3 Herd of Models. arXiv 2407.21783, 2024. §1, §3.2 (Table 3), §3.3. Preprint.
8. Zhou et al. LIMA: Less Is More for Alignment. NeurIPS 2023. §2.
9. Guo et al. (DeepSeek-AI). DeepSeek-R1 incentivizes reasoning in LLMs through reinforcement learning. Nature 645, 2025. The first arXiv version reported 71.0% instead of 77.9%.
10. Lambert et al. (Ai2). Tülu 3: Pushing Frontiers in Open Language Model Post-Training. arXiv 2411.15124 (v5). §4.3, §5, §6. Preprint.
11. Ouyang et al. Training language models to follow instructions with human feedback. NeurIPS 2022. §3.4, §5.1.
12. DeepSeek-AI. DeepSeek-V3 Technical Report. arXiv 2412.19437, 2024. Table 1. Excludes research and ablations. Preprint.
13. Guo et al. (DeepSeek-AI). DeepSeek-R1, Supplementary Information. Nature, 2025. §2.4.4, Table 4. Excludes the base model.
14. Mermillod, Bugaiska & Bonin. The stability-plasticity dilemma: investigating the continuum from catastrophic forgetting to age-limited learning effects. Frontiers in Psychology, 2013. On McCloskey & Cohen (1989).
15. Lin et al. (Meta FAIR). Continual Learning via Sparse Memory Finetuning. arXiv 2510.15103, 2025. Preprint.
16. Chen et al. Retaining by Doing: The Role of On-Policy Data in Mitigating Forgetting. ICML 2026. Table 1 (Llama 3.1 8B), App. A.1.
17. OpenAI. Memory and new controls for ChatGPT. February 13, 2024, updated April 10, 2025.
18. Anthropic. Bringing memory to Claude. September 11, 2025.
19. Anthropic. Managing context on the Claude Developer Platform. September 29, 2025.
20. Zhang, Lazuka & Murag (Anthropic). Equipping agents for the real world with Agent Skills. October 16, 2025.
21. Lewis et al. Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks. NeurIPS 2020. §1, §4.5.
22. Cognee, Supermemory & Zep. Product homepages (Zep shown). Marketing copy read December 3, 2026; also cognee.ai and supermemory.ai.
23. Wu et al. LongMemEval: Benchmarking Chat Assistants on Long-Term Interactive Memory. ICLR 2025.
24. Liu et al. Lost in the Middle: How Language Models Use Long Contexts. TACL 2024.
25. Martin (Anthropic). The components of agent memory. November 6, 2026. CL-Bench database task, Claude Opus 5.5.
26. Google Cloud. Tune Gemini models (Vertex AI docs). Read December 10, 2026.
27. OpenAI. Supervised fine-tuning (API docs). Wind-down notice; read December 10, 2026.
28. Anthropic. Glossary: Fine-tuning (Claude API docs). Read December 10, 2026.
29. Amazon Web Services. Amazon Bedrock: legacy and end-of-life models. Claude 3 Haiku. Read December 10, 2026.
30. Kini, Chandra et al. Customizing an LLM for Enterprise Software Engineering. arXiv 2605.16517, 2026. Abstract. Preprint.
31. Engram. Product homepage. Read December 10, 2026.
32. Jackson, Kravtsov & Jain (Cursor). Improving Cursor Tab with online RL. September 12, 2025.
33. Hall (9to5Mac). SpaceX gives Cursor a new name and faster interface. November 30, 2026.
34. Xie et al. WASP: Continual Weight Adaptation for Streaming LLM Personalization. arXiv 2611.30134, 2026. Preprint.
35. Cao et al. COPE: Continual Personalization of LLMs under Sparse User Feedback via User Embeddings and Self-Evaluation. arXiv 2609.26853, 2026. Preprint.
36. Anthropic. Updates to Consumer Terms and Privacy Policy. August 28, 2025.
37. OpenAI. How your data is used to improve model performance. Help Center, read December 4, 2026.
38. Lee (Microsoft). Learning from Tay's introduction. Official Microsoft Blog, March 25, 2016.
39. Qi et al. Fine-tuning Aligned Language Models Compromises Safety, Even When Users Do Not Intend To!. ICLR 2024. Abstract.
40. Letta. Continual Learning in Token Space. December 11, 2025.

这里的每个数字都来自上面链接的论文和页面，或者如文中所说由它们算出，并已对照来源核对。产品页面的阅读日期是 2026 年 12 月 3 日、4 日、6 日和 10 日。如果发现错误，我很乐意知道。

## 来源

- 来源：转译自 Dor Cohen 所著 [From Neurons to Notes: Why AI Agents Can't Learn](https://dorcohen.dev/posts/from-neurons-to-notes/)，2026-12-10。非站内原创。
- 文首头图来自原文页面，已存于本站 `/research-media/2026-12-11-dor-cohen-from-neurons-to-notes/header.png`。正文 6 张示意图（初始可见状态截图）存于同目录 `fig-01-argument-overview.png` … `fig-06-four-ways.png`。
- 资料截至 2026-12-11。引文、数字与参考文献以原文为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
