---
title: 循环模型：参数不变，深度可变
category: topics
date: 2026-12-23
time: 08:30
topic_type: tech
subjects: [ai_dev]
content_type: analysis
tags: [循环模型, 循环深度, Looped Transformer, TRM, RLM, GLM-5.4, 推理时扩展, 潜空间推理]
summary: 循环模型把同一组权重在深度方向反复应用，让计算深度从显存里存了多少层变成推理时可以调节的量。2026 年底的热度由 TRM、RLM 与 GLM-5.4 三条独立证据链叠加而成；参数与深度解耦有论文和厂商实验支撑，但循环次数存在明显的收益上限，代价落在推理系统与思维链可观测性上。
tldr: 2018 年 Universal Transformer 就提出权重共享的深度结构，此后七年停留在研究层面。2025 年 10 月三星 SAIL 的 TRM 用 700 万参数在 Sudoku-Extreme 拿到 87.4%、ARC-AGI-1 拿到 44.6%；同年 12 月 MIT CSAIL 的 RLM 把长 prompt 放进 Python REPL 递归调用子模型，OOLONG-Pairs F1 从近 0 升到 58.00%；2026 年 11 月 23 日智谱 GLM-5.4 首次把 Loop Transformer 放进旗舰模型，中间 28 层跑两圈。显式递归解决读得长，隐式递归解决想得深，两者汇合到推理时扩展；SMELT 与 LoopCoder-v2 分别测出循环 2 次处于算力效益最优点、两三圈后特征坍缩。
assistance: workbuddy
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

## 一、先给结论

循环模型把同一组权重在深度方向反复应用，计算深度从「显存里存了多少层」变成推理时可以调节的量。2026 年底这轮热度由三件事叠出来：TRM 用 700 万参数在结构化推理题上跑赢大模型，MIT 的 RLM 把长上下文交给递归调用处理，智谱 GLM-5.4 首次把 Loop Transformer 放进旗舰模型。[!core]核心判断[/!core]

- **机制不新，规模新。** 2018 年 Universal Transformer 就提出跨时间步共享参数与自适应计算时间，被引用近两千次，此后七年没撑起过任何生产模型。2025–2026 年才出现从小样本解谜器到 750B 旗舰的完整链条。
- **两条互补路径。** 显式递归（RLM）靠外部代码环境和子任务拆解突破上下文窗口，隐式递归（TRM、Ouro、Huginn）在潜空间反复迭代突破推理深度。两者同属推理时扩展，与显式思维链叠加时收益高于各自之和。
- **数字有出处，适用范围要一起读。** TRM 的 7M 参数、Sudoku-Extreme 87.4%、ARC-AGI-1 44.6%，与 DeepSeek R1 等在同类题目上近 0 分，都能在论文表格里核到；TRM 是为网格类封闭任务设计的监督模型，不是通用聊天模型。GLM-5.4 的「对标 2–3T 参数模型」是厂商口径，发布时技术报告与权重均未放出。
- **循环次数不是越多越好。** SMELT 在 FLOPs、总参数量与 KV Cache 严格对齐下测出循环 2 次处于算力效益最优点、3–4 次收益递减；LoopCoder-v2 在标准架构下跑两三次后特征坍缩；2026 年 8 月有工作报告循环深度超过训练设置时部分任务成绩倒退。
- **代价落在推理系统和可观测性上。** 串行循环推高延迟，每轮一份 KV 会撑爆显存，隐状态试错过程不可读。GLM-5.4 用跨轮 KV 共享、滑窗补充和稀疏索引复用来压这三笔账；OpenAI 被报道对 Astra 限制循环深度并加思维链监控。

## 二、事实层

### 2.1 机制与边界

标准 Transformer 一次前向里每层参数只用一次，深度等于层数，也大致等于参数量除以每层参数。循环模型让共享权重的模块在隐状态上迭代 R 次，参数不变而有效深度随 R 增长。把残差块看成常微分方程的前向欧拉积分，重复执行同一层相当于用更细的步长逼近同一个演化轨迹，这是腾讯云开发者社区《循环架构全景拆解》给出的数学解释（2026）。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 300" role="img" aria-label="标准 Transformer 每层各用一套独立参数、深度等于层数；循环模型把共享权重的同一组模块反复应用 R 次，深度变成推理时可调节的量，参数量不随循环次数增长。">
<defs>
<marker id="loop-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="#6b7280">
</path>
</marker>
<marker id="loop-arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="#185FA5">
</path>
</marker>
</defs>
<g font-size="13" font-weight="600" fill="#171717">
<text x="24" y="30">标准 Transformer</text>
<text x="396" y="30">循环模型</text>
</g>
<g font-size="11" fill="#6b7280">
<text x="24" y="48">每层各用一套独立参数</text>
<text x="396" y="48">同一组权重反复应用</text>
</g>
<g>
<rect x="24" y="96" width="52" height="44" rx="6" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="50" y="123" text-anchor="middle" font-size="12" fill="#171717">输入</text>
<rect x="90" y="96" width="48" height="44" rx="6" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="114" y="123" text-anchor="middle" font-size="12" fill="#171717">L1</text>
<rect x="152" y="96" width="48" height="44" rx="6" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="176" y="123" text-anchor="middle" font-size="12" fill="#171717">L2</text>
<rect x="214" y="96" width="48" height="44" rx="6" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="238" y="123" text-anchor="middle" font-size="12" fill="#171717">L3</text>
<rect x="276" y="96" width="48" height="44" rx="6" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="300" y="123" text-anchor="middle" font-size="12" fill="#171717">L4</text>
<rect x="338" y="96" width="52" height="44" rx="6" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="364" y="123" text-anchor="middle" font-size="12" fill="#171717">输出</text>
</g>
<g fill="none" stroke="#6b7280" stroke-width="1.25" marker-end="url(#loop-arrow)">
<path d="M76,118 H90">
</path>
<path d="M138,118 H152">
</path>
<path d="M200,118 H214">
</path>
<path d="M262,118 H276">
</path>
<path d="M324,118 H338">
</path>
</g>
<g>
<rect x="396" y="96" width="52" height="44" rx="6" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="422" y="123" text-anchor="middle" font-size="12" fill="#171717">输入</text>
<rect x="470" y="86" width="140" height="64" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="1.5">
</rect>
<text x="540" y="114" text-anchor="middle" font-size="13" font-weight="600" fill="#0C447C">共享循环块</text>
<text x="540" y="134" text-anchor="middle" font-size="11" fill="#185FA5">同一组权重 θ</text>
<rect x="632" y="96" width="58" height="44" rx="6" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="661" y="123" text-anchor="middle" font-size="12" fill="#171717">输出</text>
</g>
<g fill="none" stroke="#6b7280" stroke-width="1.25" marker-end="url(#loop-arrow)">
<path d="M448,118 H470">
</path>
<path d="M610,118 H632">
</path>
</g>
<path d="M585,150 V190 H495 V150" fill="none" stroke="#185FA5" stroke-width="1.25" marker-end="url(#loop-arrow-blue)">
</path>
<text x="540" y="178" text-anchor="middle" font-size="11" fill="#185FA5">重复 R 次</text>
<g font-size="11" fill="#6b7280">
<text x="24" y="180">深度 = 层数 ≈ 参数量 ÷ 每层参数</text>
<text x="396" y="216">深度 = 循环次数，推理时可调整</text>
<text x="24" y="278" font-size="12" fill="#171717">参数量与计算深度解耦：多出来的计算不写成 token，也不增加权重</text>
</g>
</svg>
<figcaption>图 1：共享权重的循环块把计算深度从静态层数变成推理时可调节的量，参数量不随循环次数增长。</figcaption>
</figure>

与显式思维链的差别在中间过程是否落成文字。思维链靠追加 token 延长计算，KV cache、显存带宽和延迟随输出长度增长；循环把这部分计算收进高维隐向量，外部上下文窗口占用恒定，代价是内部试错过程变成不可读的稠密向量。自回归的 token 级因果依赖没有被取消，循环发生在深度维上，每一轮仍可通过 masked attention 或 MLP 传播 token 间信息（51CTO《循环推理模型：把思考搬进隐空间》）。

按循环粒度可分三类，这一分类出自 GitHub 上的中文综述 awesome_loop_transformer（2026）：整模型循环（Universal Transformer、Huginn 核心块、Ouro）、块循环（只循环中段，Huginn 的 prelude–core–coda、Hyperloop、SMELT、GLM-5.4 的 28 层）、逐层循环（每层各自重复 K 次，Loopie）。

### 2.2 时间线

| 时间 | 事件 | 与循环模型的关系 |
|---|---|---|
| 2018-07 | Universal Transformers（Dehghani 等，arXiv:1807.03819，ICLR 2019） | 首次提出跨时间步共享参数、坐标嵌入与 ACT；长期停留在研究层面 |
| 2024-10 | Relaxed Recursive Transformers（Bae 等，arXiv:2410.20672） | 把已预训练的稠密模型转换成递归结构，配逐层 LoRA 补回性能 |
| 2025-02 | Geiping 等《Scaling up Test-Time Compute with Latent Reasoning》（arXiv:2502.05171） | 3.5B 的 Huginn-0125 从头预训练，定名 recurrent depth |
| 2025-06 | HRM（Sapient Intelligence） | 27M 参数、1000 样本，双时间尺度递归加深监督，解数独与迷宫 |
| 2025-10 | TRM（arXiv:2510.04871）；Ouro（arXiv:2510.25741） | 极小网络递归推理爆火；字节 Seed 等把潜空间循环放进预训练 |
| 2025-12 | MIT CSAIL《Recursive Language Models》（arXiv:2512.24601） | 显式递归路线；Prime Intellect 2026-01-01 博客称其为「The Paradigm of 2026」 |
| 2026-06 | LoopCoder-v2（arXiv:2606.18023）；LoopWM（脸谱心智） | 7B 循环代码模型；循环架构拓展到世界模型 |
| 2026-07 | Loop the Loopies!（Loopie） | 综述称首次在实测算力匹配条件下战胜普通 MoE Transformer |
| 2026-09 | SMELT；The Information 报道 OpenAI Astra 采用循环深度 | 算力匹配扩展律；循环深度进入公众视野与思维链监控争议 |
| 2026-11-23 | 智谱 GLM-5.4 | 首个采用 Loop Transformer 的旗舰模型，中间 28 层跑两圈 |
| 2026-12 | 火山方舟上线 GLM-5.4 API | 循环架构进入可调用的商业服务 |

### 2.3 关键数字与口径

| 模型 | 机构与出处 | 规模与循环方式 | 公开结果 | 来源状态 |
|---|---|---|---|---|
| TRM | Samsung SAIL Montréal，Alexia Jolicoeur-Martineau，arXiv:2510.04871 | 7M 参数、2 层单网络；最多 16 次监督步，每步 6 次潜状态更新 | Sudoku-Extreme 87.4%、Maze-Hard 85.3%、ARC-AGI-1 44.6%、ARC-AGI-2 7.8% | [!good]论文表格[/!good] |
| HRM | Sapient Intelligence，2025-06 | 27M 参数、1000 训练样本；双网络双时间尺度 + 深监督 | 对应四项 55.0% / 74.5% / 40.3% / 5.0%；DeepSeek R1 (671B)、o3-mini-high、Claude 3.7 8K 在 Sudoku 与 Maze 上为 0.0 | [!good]论文表格[/!good] |
| Huginn-0125 | ELLIS Institute Tübingen / MPI-IS、马里兰大学、LLNL，arXiv:2502.05171 | 3.5B 稠密，Frontier 超算约 800B token；训练随机采样迭代次数 | 循环次数 4→32 时 ARC-E 49.1→69.9；计算预算最高扩到约 50B 参数模型对应负载 | [!warn]论文加转述[/!warn] |
| RLM | MIT CSAIL，Alex L. Zhang、Tim Kraska、Omar Khattab，arXiv:2512.24601 | 基于 GPT-5 / GPT-5-mini，无额外参数；prompt 放进 Python REPL，写代码调用 llm_query() | OOLONG-Pairs F1 从近 0 到 58.00%；BrowseComp+ (1K) 91.33% vs 摘要 agent 70.47%；平均成本约 $0.99 | [!warn]论文加转述[/!warn] |
| Ouro | ByteDance Seed 等，arXiv:2510.25741 | 1.4B / 2.6B，7.7T token；预训练期潜空间循环 | 多项基准匹配至多 12B SOTA 模型；作者栏含 Yoshua Bengio | [!good]论文摘要[/!good] |
| SMELT | 清华、字节 Seed 等，2026-09 | 54B 非嵌入参数；只循环中间 50% 层、2 次，配 MoE | FLOPs / 总参数 / KV Cache 严格对齐下节省 6.8%–18.0% 训练算力；代码 CE Gain 20.4% | [!warn]二手转述[/!warn] |
| GLM-5.4 | 智谱，2026-11-23 | 750B（厂商口径，第三方按结构推算 744B）；中间 28 层跑两圈 | 30B 对照实验训练算力仅增约 10%；GPQA-Diamond、MMLU-Pro 等平均输出长度下降 10%–14%；宣称对标 2–3T 参数模型 | [!warn]厂商口径[/!warn] |

TRM 的几项消融值得单独记：移除不动点假设带来最大增益（56.5%→87.4%），单网络比双网络好（82.4%→87.4%），2 层比 4 层好（79.5%→87.4%）。HRM 依赖隐函数定理与一步梯度近似，TRM 直接对完整递归过程反传，用不着不动点假设。TRM 代码、训练脚本与数据集以 MIT 许可开源，论文同时写明它主要是监督学习模型，只能对给定输入产生确定性输出。

## 三、结构分析

### 3.1 第三条扩展轴

把「怎么让模型变聪明」拆成三个旋钮：参数量、每 token 激活宽度、每 token 计算深度。堆参数三个一起拧，成本最高，是 GPT-3 时代以来的默认路径；MoE 拧激活宽度，参数总量做大而每 token 只激活少量专家，是当前旗舰的主流；Loop 拧深度，参数不变、同一组层多过几遍。GLM-5.4 基座本身是 MoE，已开源的 GLM-5 config 标为 `glm_moe_dsa`，256 个路由专家激活 8 个，另有 1 个共享专家。

GLM-5.4 博客开篇引用了一个判断：记忆型任务受益于更多参数，推理型任务受益于更多有效计算。官方两次把这句归于「GLM-5.3 技术博客」，核对到的 5.3 发布文全文并无此句，按官方转述引用。判断本身与现有实验方向一致，但出处存疑这一点应跟着数字一起记。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 250" role="img" aria-label="显式递归以 RLM 为代表用外部代码环境和子任务拆解解决读得长，隐式递归以 TRM、Ouro、Huginn 为代表在潜空间反复迭代解决想得深，两条路径汇合到推理时扩展。">
<defs>
<marker id="loop-arrow-b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="#185FA5">
</path>
</marker>
<marker id="loop-arrow-g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="#1E7A46">
</path>
</marker>
</defs>
<g>
<rect x="32" y="36" width="260" height="76" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="1.5">
</rect>
<text x="48" y="64" font-size="13" font-weight="600" fill="#0C447C">显式递归 · RLM</text>
<text x="48" y="86" font-size="11" fill="#185FA5">长 prompt 放进 Python REPL</text>
<text x="48" y="102" font-size="11" fill="#185FA5">写代码切分并递归调用子模型</text>
<rect x="32" y="138" width="260" height="76" rx="8" fill="#E7F6EC" stroke="#1E7A46" stroke-width="1.5">
</rect>
<text x="48" y="166" font-size="13" font-weight="600" fill="#145A32">隐式递归 · TRM / Ouro / Huginn</text>
<text x="48" y="188" font-size="11" fill="#1E7A46">潜空间反复更新隐状态与答案</text>
<text x="48" y="204" font-size="11" fill="#1E7A46">中间过程不输出成 token</text>
<rect x="520" y="76" width="170" height="98" rx="8" fill="#F7F1E3" stroke="#8A6D3B" stroke-width="1.5">
</rect>
<text x="605" y="112" text-anchor="middle" font-size="13" font-weight="600" fill="#6B4E16">推理时扩展</text>
<text x="605" y="134" text-anchor="middle" font-size="11" fill="#8A6D3B">Inference-time Scaling</text>
<text x="605" y="154" text-anchor="middle" font-size="11" fill="#8A6D3B">与显式思维链可叠加</text>
</g>
<path d="M292,74 C380,74 420,110 520,110" fill="none" stroke="#185FA5" stroke-width="1.25" marker-end="url(#loop-arrow-b)">
</path>
<path d="M292,176 C380,176 420,140 520,140" fill="none" stroke="#1E7A46" stroke-width="1.25" marker-end="url(#loop-arrow-g)">
</path>
<g font-size="11" fill="#6b7280">
<text x="398" y="88">读得长</text>
<text x="398" y="170">想得深</text>
<text x="32" y="238" font-size="12" fill="#171717">显式递归突破上下文窗口，隐式递归突破推理深度；两条轴汇合到推理时扩展</text>
</g>
</svg>
<figcaption>图 2：显式递归与隐式递归解决的是两个不同的瓶颈，最终汇合到推理时扩展。</figcaption>
</figure>

RLM 处理的是「上下文腐败」：输入长度增加时，注意力机制难以在长序列里维持高密度逻辑关联，模型在远未达到物理窗口上限时性能就归零。MIT 的做法借鉴外存算法，把长 prompt 加载为 REPL 环境中的变量 `context`，模型通过 `len(context)`、`context.split()`、`re.search()` 这类代码按需读取，判断任务过长时调用 `llm_query()` 启动子模型处理切分后的片段。它学会了选择性阅读，用正则过滤噪声，只对关键片段发起递归调用，所以 BrowseComp+ (1K) 这种 6M–11M token 的任务平均成本约 $0.99，低于硬读全文的理论代价。

隐式递归处理的是另一件事。TRM 维护输入 x、当前答案 y 与潜推理状态 z，先用 6 次内循环更新 z，再用更新后的 z 改写 y，整套「起草—思考—修订」最多重复 16 次，配合深监督与 Q head 做自适应停机。HRM 走结构先验路线，高层慢速规划、低层快速执行；TRM 走最小机制路线，证明去掉生物层级解释和显式层级后，递归精炼本身已经够强。PTRM 用高斯噪声让轨迹逃出坏盆地，GRAM 把噪声方向也学出来，这些是同一谱系里对「想偏了以后能不能换条路」的回答。

### 3.2 工程代价清单

- **延迟与吞吐。** 循环是串行的，每多一轮就多一份计算时间。GLM-5.4 官方称非高峰时段最高 200 token/s、高峰 70–80 token/s（厂商口径，未说明硬件配置与测量方法），并靠算子融合把循环放大的 kernel launch 与中间读写开销压下去。
- **KV Cache。** 朴素做法每轮保留一整份，显存随轮数成倍增长。GLM-5.4 用跨轮共享加滑窗独立：第二轮复用第一轮选出的稀疏 KV，同时保留滑窗内第二轮新生成的 KV，多一轮的额外代价只是一个窗口。
- **训练稳定性。** 同一算子重复上百次会让雅可比矩阵连乘的谱半径长期偏离 1，梯度消失或爆炸。现有方案包括截断时间反向传播、隐式微分求解不动点，以及 HRM-Text 的 MagicNorm（模块内 PreNorm 保梯度，模块末尾 final norm 压激活方差）。
- **表征崩溃。** 训练时展开 16 次、测试时强制循环 50 次，隐状态会漂移成无意义噪声。GLM-5.4 官网也提到模型有时会陷入时间过长的反复思考，导致响应延迟增加。
- **黑盒化。** 能输出可读思维链的模型便于排错，循环网络的内部试错是一团不可读的高维稠密向量。The Information 在 2026 年 9 月 2 日报道 Astra 采用循环深度后，引发了思维链监控失效的担忧；百度百科「循环深度」词条记录 OpenAI 已限制该技术在 Astra 中的使用并部署额外安全监控，OpenAI 于 2026-09-01 发博客称将引入额外的思维链监控机制。

### 3.3 流派分布

腾讯云开发者社区的全景拆解把当前探索分成五阵营：确定性隐空间递归（HRM、TRM、AIR）、概率生成与多轨迹搜索（PTRM、GRAM、DRM）、大规模预训练循环模型（HRM-Text、Ouro、LoopFormer）、动力学稳定与定点吸引子（Attractor Models、STARS）、稀疏路由与免训练混合（Hyperloop、LoopMoE）。这些名称多数来自 2026 年的预印本，成熟度差别很大，按同一层级的成熟产品去比较会失真。

国内还有把循环往语言模型之外推的尝试。脸谱心智 2026-06-16 提交《Looped World Models》（LoopWM），摘要称其为首个面向世界建模的循环架构；10 月 8 日内部技术报告里，9400 万参数的三轮循环模型 Loop3 与 50 亿参数的 BWM 在统一管线中对比，16 项指标 7 项反超，权重显存下降约 98.5%、并发提升至近 6 倍。这组数字来自 128×128 分辨率、57 帧、FP16 的特定测试环境，不能与公开榜单成绩直接比较；相关《General Looped Model》技术报告曾短暂公开后从公开渠道收回。

## 四、外部研判

**热度怎么来的。** 三条独立证据链在 2025-10 到 2026-11 之间先后落地：TRM 的传播靠「7M 参数击败千亿模型」这种强反差，RLM 的传播靠 Prime Intellect 一句「2026 年的范式」，GLM-5.4 的传播靠「首个旗舰 Loop Transformer」。把学术词变成行业词的是 2026 年 11 月 23 日智谱发布与同期 The Information 的 Astra 报道，机器之心 11 月 25 日的报道直接写了「一夜之间，循环架构突然成了大模型领域的新热点」。

**数字怎么读。** TRM 的对照实验限定在 Sudoku-Extreme、Maze-Hard、ARC-AGI-1/2 四个基准，ARC-AGI 尝试 2 次；对比大模型在这些结构化任务上基本 0 分，说明的是任务形态与模型形态错配，以及 CoT 把网格推理写成文字时的低效，不等于通用能力反超。TRM 论文自己写明它并非通用语言聊天模型，擅长有明确规则的封闭环境。「750B 对标 2–3T」目前只有厂商口径，30B 对照实验含 SFT 阶段，也不等于 750B 基座的改造成本。

**「循环 2 次」要按算力约束在哪来读。** 预训练算力受限时，每多一次循环就是训练 FLOPs 乘一个系数，边际收益在 R=2 后衰减最快，SMELT 与 Loopie 给出的是这个 regime 的答案；推理时算力可变时，同一个模型可以在难题上多循环、易题上少循环，Huginn 的随机展开与 ACT/Q head 是另一个 regime 的答案。LoopCoder-v2 的「想三遍比想两遍更蠢」发生在并行循环（PLT）设计下，杨健本人在访谈里也把它限定为「在比较标准的架构下」，不宜当成循环深度的普适上限。

**可验证的几件事，按可核对性排序：** 权重开源后对 GLM-5.4 做第三方基准复现，逐项核对门控行为、KV 双路的显存账与输出长度下降幅度；官方预告的下一个更大规模模型是否继续沿用 Loop，是这条路成色的直接信号；vLLM / SGLang 目前没有循环层、双路 KV、索引复用的现成抽象，第三方部署若成为需求，推理引擎支持会是下一个工程战场；循环与显式思维链叠加的收益曲线，以及潜空间推理下思维链监控还能保留多少有效性，都还没有定论。

## 五、信息来源与持续验证

资料截至 2026 年 12 月 23 日。

**一手与论文**

- Jolicoeur-Martineau, A. 《Less is More: Recursive Reasoning with Tiny Networks》, arXiv:2510.04871（TRM）
- Zhang, A. L., Kraska, T., Khattab, O. 《Recursive Language Models》, arXiv:2512.24601（RLM）
- Geiping, J. 等《Scaling up Test-Time Compute with Latent Reasoning: A Recurrent Depth Approach》, arXiv:2502.05171
- Dehghani, M. 等《Universal Transformers》, arXiv:1807.03819
- 《Scaling Latent Reasoning via Looped Language Models》, arXiv:2510.25741（Ouro）
- Bae, S. 等《Relaxed Recursive Transformers》, arXiv:2410.20672
- Z.ai《Toward Generalized Coding with Our First Loop Transformer》, 2026-11-23；已开源的 GLM-5 config.json
- Prime Intellect《Recursive Language Models: the paradigm of 2026》, 2026-01-01

**二手与整理**

- 腾讯云开发者社区《逃离 Scaling Law 的魔咒：接替 Transformer 的下一代推理范式「循环架构」全景拆解》
- 51CTO《循环推理模型：把思考搬进隐空间》
- GitHub asimfish/awesome_loop_transformer 中文综述《循环 Transformer 与循环深度：从 Universal Transformer 到 GPT-6 Astra 的八年》
- x-mol / CSDN / PaperWeekly《2026 年的大模型范式变了：告别 KV Cache 爆炸，递归语言模型才是未来？》
- 机器之心《不再一味堆参数：General Looped Model 向计算深度要智能》，2026-11-25
- 量子位《9400 万参数硬刚 50 亿，权重显存直降 98%》，2026-11-25
- InfoQ / 网易《首次曝光！OpenAI 新一代旗舰模型换上「循环深度」推理架构》，2026-09-06
- 《「Agent 越来越强，但你没有！」对话北航杨健》，2026-11
- 百度百科「循环深度」「Loop Transformer」词条

**持续验证**

- GLM-5.4 技术报告与权重放出后的第三方基准复现；「对标 2–3T 参数模型」目前仅有厂商口径。
- The Information 关于 Astra 循环深度的报道原文，以及 OpenAI 循环深度限制与思维链监控的具体范围，相关细节依赖二手转述。
- SMELT 的 6.8%–18.0% 训练算力节省、Loopie 的算力匹配首胜，需要在完整实验表或公开权重上复核；这两项数字来自综述与百科转述。
