---
title: 信任字节：机器码层的自动化形式化验证
category: topics
date: 2026-12-17
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Amazon Science, 形式化验证, 机器码, mlkem-native, mldsa-native, ML-KEM, HOL Light, s2n-bignum, 后量子密码, LLM]
summary: Amazon Automated Reasoning Group 说明如何借助大模型，把 mlkem-native、mldsa-native 全库机器码验证从手工一年以上压缩到每个完整二进制至多三天，并在保留正确性证明的前提下做跨函数机器码优化；同时交代源码级与二进制级证明的分工、HOLTrace 式独立重放、规范与 FIPS 及 Cryptol 的交叉校验，以及 Sail 硬件模型对照。
tldr: 在 mlkem-native、mldsa-native 上，Claude Opus 5.5 为 11 个 GCC/Clang 完整二进制各用一两天完成函数正确性证明；直接由 LLM 编写并证明的 ML-KEM 汇编较既有基线约快 1.2–1.6 倍，主要收益来自跨函数边界批处理 Keccak。可信度依赖三处「声隙」：用 HOLTrace 思路在 HOL Light 与 HolLean 中重放推理、AI 抽象规范与 FIPS 203/204 翻译规范等价、以及 s2n-bignum 与 Sail 处理器模型一致。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

大语言模型（LLM）正在以软件从未设计来承受的方式施压。形式化验证——一种基于数理逻辑的深度校验——正好对上这个时刻：它曾局限于航天等高风险场景，如今借助 AI，有望在更广范围内加固软件。

下面用 [mlkem-native](https://github.com/pq-code-package/mlkem-native/) 举例：这是美国国家标准与技术研究院（NIST）后量子标准 ML-KEM（FIPS 203）的开源实现。先前工作中，我们[证明了其 C 代码不存在缓冲区溢出等安全问题](https://www.amazon.science/blog/verifying-and-optimizing-post-quantum-cryptography-at-amazon)，并对直接用机器码（处理器能执行的指令）实现的部分，建立了功能正确性与无信息泄漏等更深性质。

如今我们把机器码验证与优化的范围扩大到整个库。先用 GCC 与 Clang 以多种优化级别编译 mlkem-native 及其姊妹库 mldsa-native；再由 LLM 针对 ML-KEM 的形式化规范，证明所得可执行文件（二进制）功能正确。随后允许 LLM 直接在机器码层面、跨整个库做优化，同时保留正确性证明。

新二进制包含难以用 C 表达的跨函数优化，速度约为原本已高度优化基线的 1.2–1.6 倍。与先前工作一样，证明使用 HOL Light 交互式定理证明器，以及建立在其上的 s2n-bignum 机器码验证基础设施。

这段经历让我们重新审视软件工程与形式化验证里的一些常见说法，也再次强调必须弄清「证明代码」究竟意味着什么：越多信任压在证明上，证明的可靠性就越重要；下文会介绍我们提高信心的几种做法。

### 要点

- 借助 LLM 生成的证明，mlkem-native 与 mldsa-native 的 11 个完整二进制，每个验证时间不超过三天；手工时代往往需要一年以上。
- 由 LLM 直接为 Arm、AVX2、AVX-512 处理器编写汇编的 ML-KEM 版本，比已优化基线大约快 1.2–1.6 倍，主要因为跨函数边界批处理哈希计算。
- 为收窄声隙（soundness gap），团队在独立检查器（HOL Light、HolLean）中重放证明，并将 AI 撰写的规范与由标准推导的版本对照。

## 更深一层的验证

C 或 Rust 等语言写的代码要经过编译器变成在机器上运行的二进制。源码级验证在编译之前推理程序；二进制级验证在编译之后推理，直接面对机器码。

![源码级证明附着在编译之前；二进制级证明附着在真正执行的指令字节上](/research-media/2026-12-17-amazon-science-trusting-bytes-machine-code-verification/01-source-v-byte-level.png)

源码级推理更贴近程序逻辑，不必绑定特定编译器或处理器；但它依赖编译器保留程序含义——在密码学里还要保留安全性。

这种对编译器的信任并不总是成立。ML-KEM 的前身算法 Kyber 的早期参考实现，曾刻意写成不对秘密数据分支，因为这类分支的时序可能向攻击者泄露秘密。然而在 x86-64 上为代码体积优化的编译器，偏偏引入了这类分支：机器码仍算出正确结果，却不再安全。关于 C 代码的证明抓不住这类漏洞，关于机器码的证明可以。

二进制级推理把编译器移出信任链；在某些方面，处理器模型也比完整编程语言模型更简单。代价是要处理寄存器与内存等底层细节，推理对开发者更不直观。此外，机器码绑定具体架构，还依赖编译器及其版本与配置，因此每一种构建都需要各自的证明。

我们的机器码证明使用 HOL Light（用于构造并检查数学证明的程序）以及 s2n-bignum（为 Arm 与 x86-64 指令集提供数学模型）。我们证明三类性质：**正确性**——按精确数学规范算出正确结果；**安全性**——只访问被允许的内存；**无信息泄漏**——内存访问与分支决策不依赖秘密数据。

## 把证明规模做大

后量子密码学指为抵御足够强的量子计算机而设计的新算法——量子机可破解广泛使用的 RSA 等公钥算法。ML-KEM 用于建立共享密钥；其姊妹标准 ML-DSA（FIPS 204）由 mldsa-native 实现，提供数字签名。我们在 Post-Quantum Cryptography Alliance 与 Linux Foundation 框架下共同维护这两个库。

此前我们已逐个验证了库中全部手工优化的机器码例程。2026 年之前，这些证明主要靠手写，仅 mlkem-native 的例程就花了一年多。在 AI 推动下，mldsa-native 的证明大多在一个季度内完成；今天可能只需数天甚至数小时。AI 写机器码证明带来的变化，不止是加速——它让我们能把验证范围大幅铺开。

![mlkem-native 与 mldsa-native 中已有 HOL Light 证明覆盖的函数；2026 年起主要由 AI 接手](/research-media/2026-12-17-amazon-science-trusting-bytes-machine-code-verification/02-functions-covered-by-hol-light.png)

因此我们让 Claude Opus 5.5 验证由两个库的 C 代码编译出的**完整**二进制：从基础构件函数直到应用调用的顶层操作。对性能关键函数，Claude 可复用我们早期证明中的规范，但仍需证明编译器生成的、往往差异很大的机器码满足这些规范。对其余部分，它必须先编写并校验规范，厘清「正确」到底指什么。

在极少人工引导下，Claude 用几小时形式化规范，再用一两天证明每个二进制。我们对 11 个二进制重复这一过程——由两款编译器（GCC、Clang）与不同优化设置构建；最激进的优化构建耗时更长，但每个不超过三天。

这是否意味着二进制级验证该成为软件工程的常规步骤？还谈不上。一年前这结果难以想象，但尚不清楚能推广多远。验证任意程序会遇到密码软件里较少见的挑战（例如复杂数据结构、与文件系统及其他系统组件的交互）。要建立方法边界仍需更多工作，但我们相信，在证明基础设施上做针对性改进后，一大类二进制应当可以处理。

## 在机器码层开发

若证明能在机器码层成立，开发能否也在那里进行？对单个函数，我们已经在做：SLOTHY 工具重排机器码以在特定处理器上尽量跑快，输出既难读也难维护，但我们不必盲信它，因为结果有正确性证明。整库二进制证明则打开了跨函数优化空间——这类优化用 C 难以清晰表达，编译器也不易发现。

于是我们让 Claude Opus 5.5 直接用汇编语言（机器码的人类可读形式）编写 ML-KEM，作为单一程序，而不是由 C 拼接机器码例程，并针对与编译 C 版本相同的 FIPS 203 规范完成证明。Arm 版本从第一行代码到完整证明用了三天；面向带 AVX2 与 AVX-512 向量指令（一次处理多组值）的 x86-64 版本又花了五天。三者均有完整证明，且显著快于 mlkem-native 本就高度优化的代码。

![ML-KEM 性能对比：LLM 编写的 Arm/AVX 汇编相对既有基线](/research-media/2026-12-17-amazon-science-trusting-bytes-machine-code-verification/03-ml-kem-performance-comparison.png)

部分加速有直观解释。手工写证明成本极高时，mlkem-native 的 Arm 版并未把每个性能关键例程都做成手工优化机器码，也根本没有 AVX-512 版。LLM 写证明改变了投入产出计算：我们随后补全了 Arm 版并新增 AVX-512 版——为此在 s2n-bignum 中扩展了经校验的 AVX-512 指令模型，两者都进入近期的 mlkem-native v2.1 与 mldsa-native v2.1 发布。

除填补空缺外，Claude 的主要贡献是跨函数的复杂优化。哈希占 ML-KEM 运行时间的大头，主要加速手段是用向量指令一次算四个哈希。有些情况下，mlkem-native 算法已经在这么做，但另一些逻辑上独立的哈希计算仍一次只算一个。

Claude 或记起、或重新发现了近期论文的思路：把哈希计算拆成基础块——称为 Keccak 置换（permutation）——并在函数边界之间批处理来自不同计算的块。用 C 表达会很难，代码也会极难阅读和维护。

![拆分、重排并批处理独立哈希计算：上为朴素调度（H、J 未批处理），下为最优调度（完全依赖批处理）](/research-media/2026-12-17-amazon-science-trusting-bytes-machine-code-verification/04-keccak-batching.png)

## 我们能信任这些证明吗？

形式化验证并非绝对：证明针对的是数学模型，还要把模型与真实系统对应起来。正如 s2n-bignum 与 mlkem-native 的声隙文档所说明，这取决于三件事：规范是否捕捉到想要的行为、模型是否反映真实硬件、能否信任连接二者的证明。当 LLM 编写规范、证明，乃至验证工具的一部分时，这些问题更加重要。

![形式化验证中的三处声隙：证明、规范、硬件模型](/research-media/2026-12-17-amazon-science-trusting-bytes-machine-code-verification/05-soundness-gaps.png)

**证明。** 每个 HOL Light 证明都由很小的「内核」检查，只接受有效推理步骤。与其他主流定理证明器相比，HOL Light 的声隙问题更少：自 1996 年以来仅三起，2003 年之后为零——2026 年 LLM 在其他主流证明器里挖出大量声隙问题时，HOL Light 没有新增记录。

但驱动内核的证明脚本只是普通程序；执意为之的用户，或急于走到「已证明」的 LLM，都可能篡改脚本，让无效证明看似通过。因此在 HOLTrace 思路之上，我们记录每个证明执行的推理步骤，在独立检查器（HOL Light 自身与基于 Lean 的 HolLean）中重放，并核对得到的定理是否为预期定理。证明脚本及其背后的 AI 便不再需要被信任。

**规范。** 证明的好坏取决于规范。我们让 AI 编写刻意抽象的规范，突出 ML-KEM 与 ML-DSA 的数学逻辑，便于审计，并尽量与实现不同，以降低两者犯同一错误的概率。另一方面，原型编译器把 FIPS 203 与 FIPS 204 标准中的伪代码翻译成形式化规范（经 Isabelle/HOL 证明器），我们证明了这些规范与 AI 撰写版本等价。标准「已知答案测试」（known-answer tests）以及针对 Cryptol 语言系统化翻译规范的等价证明，提供进一步健全性检查。

**硬件模型。** 证明依赖 s2n-bignum 对每条机器指令行为的模型。除审查与针对真实处理器的广泛测试外，我们还证明这些模型与用 Sail 语言独立开发的 Arm、x86 架构模型一致。这已经暴露出 Arm 加载指令与 x86 移位指令上的不一致，尽管尚无既有代码依赖那些边角情况。

## 机器码验证实用吗？

我们的工作是一个案例研究；更广的问题是：验证并优化机器码是否务实。有两面。

第一是信任。对编译得到的代码，机器码证明为既有审计、测试与源码级验证增添证据；即便只为部分构建做证明，也能发现审查与测试漏掉的缺陷。若改为由 LLM 直接开发机器码，验证就成为唯一的信任来源，重点落在验证工具的可靠性，以及规范的正确性与完整性上。

我们认为两种路径都可行；只要基础扎实（小逻辑内核、独立证明检查、交叉校验的规范与模型），就应能仅凭证明建立信任。

第二是规模。要作为验证技术而非捉虫工具，机器码验证必须覆盖库运行的每个环境，包括操作系统、处理器架构，对编译代码还包括编译器及其设置。要超越像我们这样相对简单的库，还必须处理更大代码库、状态与副作用（动态内存分配、输入输出、系统调用等），以及由 C++ 等高级语言生成的机器码。我们预期这大多是工具与自动化问题，并正在推进。

机器码验证的实际边界，以及它对编程语言角色意味着什么，才刚刚开始被理解。敬请期待后续进展。

## 来源

- 来源：转译自 Amazon Science 文章 [Trusting the bytes: Automated formal verification at the machine code level](https://www.amazon.science/blog/trusting-the-bytes-automated-formal-verification-at-the-machine-code-level)（作者 Hanno Becker、John Harrison、Ceren Kocaogullar Sener），2026-12-16 发表于 Amazon Science Blog。非站内原创。
- 正文 5 张示意图来自原文页面（含懒加载原图），已存于本站 `/research-media/2026-12-17-amazon-science-trusting-bytes-machine-code-verification/`。库名、标准号、工具名、命令与链接保持原文；文末作者小传与站内相关文章推荐未译入。
- 资料截至 2026-12-17。英文正文、研究数字、发布版本或证明基础设施若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。