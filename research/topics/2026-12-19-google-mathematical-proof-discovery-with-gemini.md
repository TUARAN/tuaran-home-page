---
title: 用 Gemini 发现数学证明
category: topics
date: 2026-12-19
time: 10:45
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Google Research, Gemini, Cogentic, 数学证明, 多智能体, Lean 4, 数论, 博弈论, 学习理论, 组合数学]
summary: Google Research 介绍基于 Gemini 模型构建的多智能体系统 Cogentic 近几个月在数学与理论计算机科学中取得的一组结果：Cohen–Lenstra 启发式的首个新精确情形、整数分解首个可证明达到 L_N[1/3] 的算法、两人博弈 1/5-近似纳什均衡、虚拟博弈的收敛速度、所有路径上的 Erdős–Hajnal 猜想、图的边重构、log-rank 猜想的平方根壁垒，以及 VC 类的多项式样本压缩；并说明 Cogentic 的编排方式，以及形式化验证、可读阐述和学术署名三项发布原则。
tldr: Cogentic 从一段问题陈述出发，协调分工不同的 AI 智能体去发现、检验、打磨并形式化研究级证明，所用模型包括 Gemini 4 Argon、Gemini 4 Carbon 和 Gemini 4 Neon。文中列出的八项进展覆盖数论、博弈论与算法经济学、学习理论、组合数学与复杂性，例如把近似纳什均衡的多项式时间保证从 1/3 推进到 1/5，把图边重构所需的边数条件从 Ω(n log n) 降到 1000n，把 VC 类样本压缩的界从 O(d^2 · 2^d) 改进到 O(d^2 log^2 d)。这些结果或经人类专家验证，或在 Lean 4 中端到端机器检查；遇到与同期人类工作重合的情形，团队会直接联系作者并明确标注前人工作。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

AI 在数学研究中扮演的角色越来越重要，对这一领域各类开放研究问题的贡献也越来越多。这里介绍我们团队以及内外部领域专家借助 Gemini 模型（包括 Gemini 4 Argon、Gemini 4 Carbon 和 Gemini 4 Neon）近期取得的几项研究里程碑。

## 研究突破

借助 Cogentic，也就是我们基于 Gemini 构建的多智能体系统，我们在理论计算机科学和纯数学的若干问题上取得了实质性进展。以下是过去几个月的部分精选结果：

| 研究领域 | 问题 |
| --- | --- |
| **数论** | • **Cohen–Lenstra 启发式**（O_ε(X^{1/4+ε}) → 恰好为 2）<br>• **整数分解与离散对数**（L_N[1/2] → L_N[1/3]） |
| **博弈论与算法经济学** | • **近似纳什均衡**（1/3 → 1/5）<br>• **虚拟博弈的缓慢收敛**（T^{−1/3} → T^{−Θ(1/√N)}） |
| **学习理论、组合数学与复杂性** | • **所有路径上的 Erdős–Hajnal 猜想**（P_5 → 所有 P_k）<br>• **图的边重构**（Ω(n log n) → 1000n）<br>• **突破 log-rank 猜想的平方根壁垒**（√r → r^{1/2 − ε}）<br>• **VC 类的多项式样本压缩**（O(d^2 · 2^d) → O(d^2 log^2 d)） |

### 数论

- **Cohen–Lenstra 启发式（O_ε(X^{1/4+ε}) → 恰好为 2）：** 类群的研究可以追溯到高斯 1801 年的《[算术研究](https://en.wikipedia.org/wiki/Disquisitiones_Arithmeticae)》（*Disquisitiones Arithmeticae*），它衡量的是在更大的数系中[素因数分解的唯一性](https://en.wikipedia.org/wiki/Fundamental_theorem_of_arithmetic)如何失效。1984 年，Cohen 和 Lenstra [预测](https://doi.org/10.1007/bfb0099440)了类群的平均行为，但这些预测几乎都没有得到证明。我们基于 Gemini 构建的系统与数论学家 Carlo Pagano 合作，证明了[1971 年](https://doi.org/10.1098/rspa.1971.0075)以来首个新的精确情形：把一个关键平均值（[5-挠](https://en.wikipedia.org/wiki/Torsion_subgroup)）[精确确定为 2](https://github.com/google-deepmind/superhuman/blob/main/cohen_lenstra/average_5_torsion.pdf)，并给出了另一个情形（3-挠）的变化幅度的[上界](https://github.com/google-deepmind/superhuman/blob/main/cohen_lenstra/second_moment_3_torsion.pdf)。
- **整数分解与离散对数（L_N[1/2] → L_N[1/3]）：** 把一个整数分解成素因数，最快能有多快？自 [1992 年](https://doi.org/10.1090/s0894-0347-1992-1137100-0)以来，可证明的最佳运行时间一直停留在 L_N[1/2]，而广为人知的[数域筛法](https://en.wikipedia.org/wiki/General_number_field_sieve)在启发式意义上被认为运行时间为 L_N[1/3]。Gemini 给出了[首个*可证明*达到](https://github.com/google-research/google-research/blob/master/cogentic_research_papers/integer_factorization/paper.pdf)这一 L_N[1/3] 指数的算法，弥合了这个长期存在的理论证明缺口，尽管该算法在实践中比现有分解方法慢得多。它还给出了首个亚指数的[确定性算法](https://github.com/google-research/google-research/blob/master/cogentic_research_papers/deterministic_factoring_l34/paper.pdf)（L_N[3/4]），并打破了小特征有限域上[离散对数](https://github.com/google-research/google-research/blob/master/cogentic_research_papers/discrete_logarithm/paper.pdf)问题一个[持续 12 年的理论壁垒](https://arxiv.org/abs/1306.4244)（n^{O(log n)} → n^{o(log n)}）。

### 博弈论与算法经济学

- **近似纳什均衡（1/3 → 1/5）：** John Nash 在 [1950 年](https://doi.org/10.1073/pnas.36.1.48)证明了均衡总是存在，但*计算*均衡已被证明是[计算困难](https://en.wikipedia.org/wiki/PPAD_(complexity))的。此后许多研究者致力于高效计算近似均衡，但最佳的[多项式时间](https://en.wikipedia.org/wiki/Time_complexity#Polynomial_time)保证只达到了 [1/3](https://arxiv.org/abs/2204.11525)（最近才推进到 [约 0.31](https://arxiv.org/abs/2610.05317)）。Gemini 找到了一个算法，能在多项式时间内计算任意两人博弈的 [1/5-近似均衡](https://github.com/google-research/google-research/blob/master/cogentic_research_papers/bimatrix_nash_equilibrium/paper.pdf)，这是近 20 年来最大的一次改进。
- **虚拟博弈的缓慢收敛（T^{−1/3} → T^{−Θ(1/√N)}）：** [虚拟博弈](https://en.wikipedia.org/wiki/Fictitious_play)由 George Brown 提出，Julia Robinson 在 [1951 年](https://doi.org/10.2307/1969530)证明了它的收敛性。它是一个经典模型，描述玩家如何通过对手过去的出招来学习均衡。然而自 Samuel Karlin 1959 年提出猜想以来，研究者一直无法确定它的收敛速度。Gemini 证明，随着博弈规模增大，收敛会急剧变慢，达到均衡所需的回合数呈[指数级增长](https://github.com/google-research/google-research/blob/master/cogentic_research_papers/fictitious_play_convergence/Fictitious_Play_Convergence.pdf)（与 [Abernethy、Lazarsfeld 和 Wibisono 的工作](https://arxiv.org/abs/2610.08768)同期）。

### 学习理论、组合数学与复杂性

- **所有路径上的 Erdős–Hajnal 猜想（P_5 → 所有 P_k）：** [Ramsey 定理](https://en.wikipedia.org/wiki/Ramsey%27s_theorem)保证每个图中都存在对数大小的团或独立集；1977 年，Paul Erdős 和 András Hajnal 猜想，只要排除任意一个固定的诱导子图，这个规模就会指数级增大（变为多项式大小）。但目前已知的结果很少，连 5 顶点路径（P_5）也直到 [2023 年才被解决](https://arxiv.org/abs/2312.15333)。Gemini 先证明了 P_6 的情形（由 Junehyuk Jung 和 Joonkyung Lee 验证）。在推进一般情形时，我们得知 Tung H. Nguyen 已经[证明了所有路径](https://arxiv.org/abs/2610.24887)，而 Gemini 也独立证明了[所有 P_k](https://github.com/google-deepmind/superhuman/blob/main/FutureMath/Erdos-Hajnal/Erdos_Hajnal.pdf)，此外还包括蜘蛛图、鸟图、锯齿图、扫帚图和小型树。
- **图的边重构（Ω(n log n) → 1000n）：** 设想每次从一张网络中删去一条连接，把由此得到的一叠局部图交给某人，他能否唯一地重建原图？Frank Harary 在 1964 年猜想答案总是肯定的，这使它成为图论中最著名的开放问题之一。近半个世纪以来，由于 Vladimír Müller [1977 年](https://doi.org/10.1016/0095-8956(77)90074-0)的界，一般情形下的重构只对至少有 Ω(n log n) 条边的图才有保证。Gemini 打破了这个存在 49 年的密度壁垒，证明边数少到[线性量级](https://github.com/google-research/google-research/blob/master/cogentic_research_papers/edge_reconstruction/paper.pdf)的图也可以被唯一重构。
- **突破 log-rank 的平方根壁垒（√r → r^{1/2 − ε}）：** [log-rank 猜想](https://en.wikipedia.org/wiki/Log-rank_conjecture)由 László Lovász 和 Michael Saks 在 [1988 年](https://doi.org/10.1109/SFCS.1988.21924)提出，是理论计算机科学的核心开放问题之一。它问的是：双方计算一个布尔函数所需交换的最少比特数，是否从根本上由其真值表的矩阵秩 *r* 决定。多年来，进展一直卡在平方根壁垒上：Shachar Lovett 最先在相差一个对数因子的范围内达到这一壁垒（*O*(√r log r)，[2014/2016](https://arxiv.org/abs/1306.1877)），Benny Sudakov 和 István Tomon 随后把它收紧到 *O*(√r)（[2023](https://arxiv.org/abs/2311.18524)）。Gemini 把指数改进到 [1/2 − ε](https://github.com/google-research/google-research/blob/master/cogentic_research_papers/logrank_conjecture/paper.pdf)（ε 为一个小量），突破了这个 √r 壁垒。
- **VC 类的多项式样本压缩（O(d^2 · 2^d) → O(d^2 log^2 d)）：** 受奥卡姆剃刀（解释越简单，泛化越好）的启发，Nick Littlestone 和 Manfred Warmuth 在 1986 年提出了样本压缩：如果一条学习规则能从少数几个关键训练样本中重建出来，那么它的泛化就有保证。Sally Floyd 和 Warmuth（[1995](https://doi.org/10.1007/BF00993593)）猜想，所需样本数应与该概念类的 VC 维 d 呈线性关系。Moran 和 Yehudayoff（[2016](https://arxiv.org/abs/1503.06960)）给出了首个只依赖 VC 维 d 的一般性上界，但这个界关于 d 是指数级的。Gemini 取得突破，得到接近平方级的 [O(d^2 log^2 d) 上界](https://arxiv.org/abs/2611.25011)，解决了他们猜想的多项式版本。

欢迎研究界到我们的[网站](https://sites.google.com/view/cogentic)查看持续更新的结果目录。

## 围绕 Gemini 为数学搭建的编排系统

前沿大语言模型已经能在单次回答中给出令人印象深刻的数学洞见。但凡是做过开放研究问题的人都知道，单凭一次灵光乍现，很少足以得到完整而严格的证明。真正的数学研究是一个长周期、反复迭代的过程：研究者并行探索相互竞争的猜想，用潜在的反例检验有希望的引理，走进死胡同，记录哪些尝试失败了以及原因，再逐步把经过验证的一块块垫脚石拼成一个连贯的证明。

上述结果由 **Cogentic** 驱动。这是我们在早先论文《[*Cogentic: Multi-Agent Orchestration for Automated Proof Discovery*](https://arxiv.org/abs/2609.40324)》中介绍的多智能体系统。Cogentic 仅从一段问题陈述出发，协调各有专长的 AI 智能体，在数学和理论计算机科学中发现、压力测试、打磨并形式化研究级证明。

Cogentic 的设计参照了人类研究团队的实际运作方式：让角色互补的成员分工协作，免得让单个智能体同时包揽所有事情。过去几个月，基于 Gemini 模型构建的 Cogentic，从解决作者自身专业领域中一些范围较窄、此前连我们自己也未能攻克的开放问题，发展到打破数论、组合数学、博弈论和学习理论中存在数十年的壁垒。这些结果或经人类专家验证，或在 Lean 4 中完成端到端的形式化机器检查。

## 坚持数学标准

只有当产出的数学成果值得信赖、透明，并且能被更广泛的共同体读懂时，自动化的证明搜索才能推动科学发展。我们的发布遵循三项做法：

- **尽可能做形式化验证：** 把自然语言中的发现与自动化的 Lean 4 形式化结合起来，可以消除细微而隐蔽的漏洞，让验证变成机械的过程。
- **人类可读的阐述：** 机器检查的证明证书能验证正确性，但数学是靠理解向前推进的。Cogentic 生成的最终论文本身就非常易读。我们也会与领域专家合作，在形式化证明之外撰写清晰、符合共同体规范的阐述。即便在最初一批成果中，Cogentic 的原始输出本身也连贯易读；领域专家验证了每一个步骤，并为发表补充了背景框架和阐述。例如在样本压缩的结果上，我们有幸与 Manfred Warmuth 和 Shay Moran 共事：这个猜想最初由 Warmuth 提出，而 Moran 是此前那项结果的作者之一。
- **清晰的学术署名：** 当我们的系统独立重新发现同期的人类工作，或在其基础上继续推进时，例如 [Tung H. Nguyen 对所有路径的 Erdős–Hajnal 猜想的证明](https://arxiv.org/abs/2610.24887)，以及关于虚拟博弈和确定性分解的同期结果，我们会直接与作者沟通，并明确标注前人工作。

**Cogentic 团队：** *Yang Cai、Vineet Gupta、Yanchen Jiang、Christopher Liaw、Aranyak Mehta、Grigoris Velegkas 和 Di Wang。*

## 致谢

*这项工作一路上得到了许多同事的大力支持。我们衷心感谢 Michael Brenner、Corinna Cortes、Anupam Gupta、Guru Guruganesh、Kaylie Hausknecht、Junehyuk Jung、Robin Kothari、Joonkyung Lee、Thang Luong、James Manyika、Yossi Matias、Shay Moran、Renato Paes Leme、Carlo Pagano、Anand Patel、Junyang Shen、Manfred Warmuth、Manzil Zaheer、Mingfei Zhao 和 Weiqiang Zheng，感谢他们在具体结果上的密切合作、富有帮助的讨论和反馈。*

*最后，感谢 Gemini 团队构建了让这项工作成为可能的强大模型，全部功劳归于他们。*

## 来源

- 来源：转译自 Google Research 博客文章 [Mathematical proof discovery with Gemini](https://research.google/blog/mathematical-proof-discovery-with-gemini/)（作者 Aranyak Mehta，代表 Cogentic Team, Google Research 撰写），2026-12-18 发表于 Google Research Blog。非站内原创。
- 原文正文没有配图，开头的结果总览表已按原表译出表头并保留各项改进前后的界。数学记号中的上下标改写为 `^{}` 与 `_` 记法；人名、系统名、模型名、Lean 4 与链接保持原文。标题下方的导语、侧栏快速链接、标签与页末“Other posts of interest”推荐未译入。
- 资料截至 2026-12-19。英文正文、结果细节或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
