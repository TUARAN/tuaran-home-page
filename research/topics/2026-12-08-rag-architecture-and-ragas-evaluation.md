---
title: RAG 应用架构与 Ragas 评估：双链路、指标与归因
category: topics
date: 2026-12-08
time: 11:05
tags: [AI, RAG, 检索增强生成, Ragas, 评估, 向量检索]
summary: RAG 由离线索引与在线查询两条链路构成，六个平面决定效果上限；Ragas 提供检索侧与生成侧的分离读数，把读数映射回具体一层才能变成调优动作。
tldr: 效果上限在索引管道就决定了，在线调 prompt 补不回来；评估要分侧做，检索侧看 Context Precision 与 Recall，生成侧看 Faithfulness 与 Relevancy。
topic_type: tech
tech_type: models_compute
subjects: [ai_dev]
content_type: analysis
assistance: workbuddy
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

## 一、能确认的结论

RAG 的系统设计有三条能站住的判断。

1. **效果上限由两条链路共同决定。** 离线把文档变成可检索的索引，在线把问题变成有依据的回答。块被切碎、版本过期、权限没标注，这些问题在线侧改提示词补不回来。
2. **评估必须分侧。** 检索侧指标回答「证据找对没有」，生成侧指标回答「有没有照着证据说」。两组数合在一起，才能判断坏在管道哪一段。
3. **Ragas 是离线的只读消费者。** 它读取 question、contexts、response、reference，输出 0 到 1 的分数，不参与生成，也不会让答案变好。它的价值是让「有没有变好」变成可复现的数字。

## 二、六个平面与两条链路

把生产系统拆开看，结构高度一致，差别只在每个平面做到的粗细。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 366" role="img" aria-label="RAG 应用的六个平面：接入、编排、检索、模型、索引、治理">
<rect x="56" y="32" width="608" height="44" rx="8" fill="#F7F6F1" stroke="#D9D6CC" stroke-width="0.5"/>
<rect x="68" y="43" width="52" height="22" rx="4" fill="#185FA5"/>
<text x="94" y="58" font-size="11" fill="#FFFFFF" text-anchor="middle">接入</text>
<text x="134" y="60" font-size="13" fill="#333A44">接入平面 · API 网关 / 鉴权 / 租户 / 配额 / 灰度</text>

<rect x="56" y="86" width="608" height="44" rx="8" fill="#F7F6F1" stroke="#D9D6CC" stroke-width="0.5"/>
<rect x="68" y="97" width="52" height="22" rx="4" fill="#185FA5"/>
<text x="94" y="112" font-size="11" fill="#FFFFFF" text-anchor="middle">编排</text>
<text x="134" y="114" font-size="13" fill="#333A44">编排平面 · 会话 / 查询改写 / 路由 / 降级</text>

<rect x="56" y="140" width="608" height="44" rx="8" fill="#F7F6F1" stroke="#D9D6CC" stroke-width="0.5"/>
<rect x="68" y="151" width="52" height="22" rx="4" fill="#185FA5"/>
<text x="94" y="166" font-size="11" fill="#FFFFFF" text-anchor="middle">检索</text>
<text x="134" y="168" font-size="13" fill="#333A44">检索平面 · 混合召回 / 融合 / 重排 / 上下文组装</text>

<rect x="56" y="194" width="608" height="44" rx="8" fill="#F7F6F1" stroke="#D9D6CC" stroke-width="0.5"/>
<rect x="68" y="205" width="52" height="22" rx="4" fill="#5B5A9E"/>
<text x="94" y="220" font-size="11" fill="#FFFFFF" text-anchor="middle">模型</text>
<text x="134" y="222" font-size="13" fill="#333A44">模型平面 · LLM 网关 / Embedding / Rerank / 缓存</text>

<rect x="56" y="248" width="608" height="44" rx="8" fill="#FFFDF7" stroke="#D9D6CC" stroke-width="0.5"/>
<rect x="68" y="259" width="52" height="22" rx="4" fill="#854F0B"/>
<text x="94" y="274" font-size="11" fill="#FFFFFF" text-anchor="middle">索引</text>
<text x="134" y="276" font-size="13" fill="#333A44">索引平面（离线） · 解析 / 分块 / 富化 / 向量化 / 写入</text>

<rect x="56" y="302" width="608" height="44" rx="8" fill="#FAEEDA" stroke="#D9C7A4" stroke-width="0.5"/>
<rect x="68" y="313" width="52" height="22" rx="4" fill="#A32D2D"/>
<text x="94" y="328" font-size="11" fill="#FFFFFF" text-anchor="middle">治理</text>
<text x="134" y="330" font-size="13" fill="#633806">治理平面（横切） · Trace / 评估 / 成本 / ACL / 安全</text>
</svg>
<figcaption>图 1：前五个平面承担在线与离线职责，治理平面横切全部环节。Ragas 挂在治理平面，不进入请求链路。</figcaption>
</figure>

治理平面容易被当成附属品，然后一直补不上。ACL 下推、Trace、成本核算三件事若不从一开始嵌进链路，后期权限会退化成「召回后再过滤」（既漏召回又有泄漏风险），成本变成月底才发现的窟窿，故障只能靠用户投诉定位。

## 三、离线：索引管道的八个阶段

| 阶段 | 关键动作 | 做错的后果 |
|---|---|---|
| 采集 | 文档库、工单、OA、共享盘接入；游标或 webhook 增量，全量扫描兜底 | 文档缺失，在线永远查不到 |
| 解析 | 版式识别、OCR、表格结构、标题层级，产出结构化 block 树 | 标题层级丢失，后续切分失去依据 |
| 清洗去重 | 去页眉页脚、全半角归一、SimHash 去近重复 | 同一内容多份碎片挤占召回名额 |
| 分块 | 结构优先、长度兜底，重叠 10~15%，记录父块指针 | 块被切碎，模型拿到缺前提的片段 |
| 富化 | 标题路径、摘要、假设性问题、生效日期、ACL | 无法做精确过滤，引用不可解释 |
| 向量化 | 固化 embedding 型号与版本，批量、归一化，同时产出 BM25 词项 | 换模型后新旧向量混写，检索行为漂移 |
| 写入 | 向量库、倒排、元数据三写；doc_id 加 chunk_id 做幂等 | 重跑产生重复块，索引逐渐变脏 |
| 发布 | 影子别名写入、抽样校验、原子切换；删除走 tombstone | 新索引带病上线，删除的文档仍在召回 |

每个阶段都要可重放：同一份原文加同样配置，重跑得到同样的块。做不到幂等，增量更新会慢慢把索引搞坏。

块上的元数据属于检索时的一等公民。过滤、排序、引用、过期判断都靠它，至少要包含租户、ACL、标题路径、生效日期、版本号、embedding 型号与父块指针。

## 四、在线：一次查询的路径

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 430" role="img" aria-label="在线查询链路六个环节：改写、路由、并行召回、融合与重排、上下文组装、生成与校验">
<defs>
<marker id="qar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
<path d="M2 1L8 5L2 9" fill="none" stroke="#5F5E5A" stroke-width="1.5"/>
</marker>
</defs>

<rect x="200" y="30" width="320" height="46" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<text x="360" y="49" font-size="13" fill="#0C447C" text-anchor="middle">查询理解</text>
<text x="360" y="66" font-size="11" fill="#285A82" text-anchor="middle">指代消解 / 子查询拆分 / 领域词归一</text>
<line x1="360" y1="76" x2="360" y2="94" stroke="#5F5E5A" stroke-width="1" marker-end="url(#qar)"/>

<rect x="200" y="96" width="320" height="46" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<text x="360" y="115" font-size="13" fill="#0C447C" text-anchor="middle">路由</text>
<text x="360" y="132" font-size="11" fill="#285A82" text-anchor="middle">是否检索 / 查哪个索引 / 哪些租户</text>
<line x1="360" y1="142" x2="360" y2="160" stroke="#5F5E5A" stroke-width="1" marker-end="url(#qar)"/>

<rect x="120" y="162" width="210" height="46" rx="8" fill="#F7F6F1" stroke="#D9D6CC" stroke-width="0.5"/>
<text x="225" y="181" font-size="12" fill="#333A44" text-anchor="middle">向量召回 k=100</text>
<text x="225" y="198" font-size="11" fill="#5F5E5A" text-anchor="middle">语义相近</text>
<rect x="390" y="162" width="210" height="46" rx="8" fill="#F7F6F1" stroke="#D9D6CC" stroke-width="0.5"/>
<text x="495" y="181" font-size="12" fill="#333A44" text-anchor="middle">BM25 召回 k=100</text>
<text x="495" y="198" font-size="11" fill="#5F5E5A" text-anchor="middle">编号 / 术语精确命中</text>
<line x1="225" y1="208" x2="300" y2="226" stroke="#5F5E5A" stroke-width="1" marker-end="url(#qar)"/>
<line x1="495" y1="208" x2="420" y2="226" stroke="#5F5E5A" stroke-width="1" marker-end="url(#qar)"/>

<rect x="200" y="228" width="320" height="46" rx="8" fill="#E1F5EE" stroke="#0F6E56" stroke-width="0.5"/>
<text x="360" y="247" font-size="13" fill="#085041" text-anchor="middle">融合与重排</text>
<text x="360" y="264" font-size="11" fill="#146E5A" text-anchor="middle">RRF 合并 → cross-encoder 收敛到 8 条</text>
<line x1="360" y1="274" x2="360" y2="292" stroke="#5F5E5A" stroke-width="1" marker-end="url(#qar)"/>

<rect x="200" y="294" width="320" height="46" rx="8" fill="#E1F5EE" stroke="#0F6E56" stroke-width="0.5"/>
<text x="360" y="313" font-size="13" fill="#085041" text-anchor="middle">上下文组装</text>
<text x="360" y="330" font-size="11" fill="#146E5A" text-anchor="middle">token 预算 / 去重 / 来源编号</text>
<line x1="360" y1="340" x2="360" y2="358" stroke="#5F5E5A" stroke-width="1" marker-end="url(#qar)"/>

<rect x="200" y="360" width="320" height="46" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<text x="360" y="379" font-size="13" fill="#0C447C" text-anchor="middle">生成与校验</text>
<text x="360" y="396" font-size="11" fill="#285A82" text-anchor="middle">流式输出 / 引用对齐 / 无据则拒答</text>
</svg>
<figcaption>图 2：整条链路的形状是「先放开再收紧」。召回阶段放宽到 100 条，重排压到 8 条，组装阶段才受 token 预算约束。</figcaption>
</figure>

关键在第三步与第五步。混合召回同时打语义与字面两路，任何一路单独用都会漏：向量对同义改写稳健，对编号、错误码、人名不敏感；BM25 恰好相反。两路用 RRF 合并，不需要对齐分数量纲，排序倒数相加即可。

重排是整条链路性价比最高的一步。交叉编码器逐对计算问题与块的相关度，通常能把最终入选块的准确率抬一截，代价是 50 到 150 毫秒。省掉这一步，前面混合召回的努力会被排序误差吃掉。

## 五、权限过滤必须下推

多租户系统里，ACL 有两处容易做错。

**第一处：召回后再过滤。** 先取 top-k 再按权限筛，会同时造成两个问题。该看到的块被后面的候选挤掉，召回质量下降；不该看到的块已经进入内存与日志，存在泄漏面。过滤条件必须作为向量检索的参数下推。

**第二处：缓存键缺少租户维度。** 检索结果缓存与语义缓存如果不带 tenant 与权限组，会把 A 的答案喂给 B。缓存命中率越好，这个错误传播得越快。

物理隔离（每租户独立索引）适合强合规场景，运维成本随租户线性增长；逻辑隔离（共享索引加强制 pre-filter）是主流选择，前提是过滤真的执行在检索层；规模上来后常见的做法是两者混合，大客户物理隔离，长尾租户逻辑隔离。

## 六、Ragas 在架构里的位置

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 320" role="img" aria-label="RAG 系统与 Ragas 评估框架的位置关系：Ragas 离线读取四个字段并输出分数">
<defs>
<marker id="ragas-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
<path d="M2 1L8 5L2 9" fill="none" stroke="#5F5E5A" stroke-width="1.5"/>
</marker>
</defs>
<rect x="32" y="48" width="286" height="236" rx="12" fill="#F7F6F1" stroke="#D9D6CC" stroke-width="0.5"/>
<text x="48" y="76" font-size="13" fill="#333A44">RAG（被评估的系统）</text>
<text x="48" y="94" font-size="11" fill="#5F5E5A">在线，每次请求</text>
<rect x="48" y="106" width="254" height="34" rx="6" fill="#FFFFFF" stroke="#D9D6CC" stroke-width="0.5"/>
<text x="60" y="128" font-size="12" fill="#333A44">检索平面：召回 / 重排 / 组装</text>
<rect x="48" y="148" width="254" height="34" rx="6" fill="#FFFFFF" stroke="#D9D6CC" stroke-width="0.5"/>
<text x="60" y="170" font-size="12" fill="#333A44">生成平面：prompt / LLM / 校验</text>
<rect x="48" y="190" width="254" height="34" rx="6" fill="#FFFFFF" stroke="#D9D6CC" stroke-width="0.5"/>
<text x="60" y="212" font-size="12" fill="#333A44">索引平面：解析 / 分块 / 写入</text>

<line x1="322" y1="166" x2="396" y2="166" stroke="#5F5E5A" stroke-width="1" marker-end="url(#ragas-arrow)"/>
<text x="360" y="140" font-size="11" fill="#5F5E5A" text-anchor="middle">喂入四项</text>
<text x="360" y="186" font-size="11" fill="#5F5E5A" text-anchor="middle">返回分数</text>

<rect x="402" y="48" width="286" height="236" rx="12" fill="#F0EFFA" stroke="#C9C7E2" stroke-width="0.5"/>
<text x="418" y="76" font-size="13" fill="#2F2E5C">Ragas（量它的尺子）</text>
<text x="418" y="94" font-size="11" fill="#5B5A9E">离线，批量 / CI</text>
<rect x="418" y="106" width="254" height="34" rx="6" fill="#FFFFFF" stroke="#C9C7E2" stroke-width="0.5"/>
<text x="430" y="128" font-size="12" fill="#2F2E5C">检索侧：Context Precision / Recall</text>
<rect x="418" y="148" width="254" height="34" rx="6" fill="#FFFFFF" stroke="#C9C7E2" stroke-width="0.5"/>
<text x="430" y="170" font-size="12" fill="#2F2E5C">生成侧：Faithfulness / Relevancy</text>
<rect x="418" y="190" width="254" height="34" rx="6" fill="#FFFFFF" stroke="#C9C7E2" stroke-width="0.5"/>
<text x="430" y="212" font-size="12" fill="#2F2E5C">基础：指标定义 / 评委 / 合成集</text>
<text x="418" y="252" font-size="11" fill="#5B5A9E">输入 question / contexts /</text>
<text x="418" y="268" font-size="11" fill="#5B5A9E">response / reference</text>
</svg>
<figcaption>图 3：Ragas 位于链路之外，读取产出、输出分数。它不改变生成结果，断开它也不会影响线上请求。</figcaption>
</figure>

两个名字只差两个字母，容易混成同一类东西。RAG 是 Retrieval-Augmented Generation（Lewis 等，2020），一种应用架构；Ragas 的完整写法是 RAG Assessment，一个开源评估框架，最早专做 RAG 打分，后来扩展到 agent、SQL、摘要与通用评分。

| 维度 | RAG | Ragas |
|---|---|---|
| 产出 | 带引用的回答 | 0 到 1 的指标分数 |
| 运行时 | 在线，每次请求 | 离线，批量或 CI |
| 输入 | 问题加文档库 | question / contexts / response / reference |
| 失败表现 | 答错、答非所问、找不到 | 评委漂移、指标选错、基线未冻结 |

一个常见误判是把 Ragas 当成 RAG 的升级版。接上它之后效果没有变化是正常的，它提供的是观测能力。真正提升效果的动作在架构侧：加重排、上混合召回、改分块、调查询改写。

## 七、指标怎么算

**Faithfulness** 测幻觉。评委模型先把答案拆成独立陈述，再逐条回查检索上下文，用「可被支撑的陈述数 ÷ 总陈述数」得出分数。答案三句、两句有据，得分 0.67。这是一个可追溯的比例，也常被当作离线版的引用校验。

**Context Precision** 测检索质量，衡量的正是「相关条目占比高、且排在前面」。计算上取排序加权：

```text
CP@K = Σ (Precision@k × v_k) / |相关条目数|,  k = 1..K
Precision@k = 前 k 位中相关条目数 / k
v_k = 1 若第 k 位相关，否则 0
```

召回 5 条、相关落在第 1、3、5 位，则 P@1 = 1.00、P@3 = 0.67、P@5 = 0.60，得 (1.00 + 0.67 + 0.60) / 3 = 0.76。分母取相关条目数 3，与召回总数 5 无关；无关位置虽然不参与求和，却会把后面相关条目的 P@k 拉低，这就是排序敏感性的来源。

同一批 3 条相关，全排前三得 1.00，散在 1、3、5 位得 0.76，全挤在 3、4、5 位只剩 0.48。召回内容相同，分数差一倍。上下文窗口有限，排在后面的块进不了 prompt。

三个近邻容易混：Context Precision 看排序、分母是相关条目数；Context Recall 不看排序、分母是参考答案所需的证据数；普通 Precision@k 不看排序、分母是 k。

使用时有四个边界：

- 分数依赖评委模型。换评委、改提示、升版本都要重建基线，跨评委比较没有意义。
- 多数指标要调用大模型，定位是离线批量与 CI 回归，不适合生产环境逐条打分。
- 高分只是必要不充分条件。Faithfulness 与 Relevancy 不覆盖时效性、覆盖度与用户体感。
- 默认收集匿名使用统计，私有知识库场景应在环境变量里关掉（`RAGAS_DO_NOT_TRACK=1`）。

最小调用形如：

```python
from ragas import evaluate
from ragas.metrics import faithfulness, context_precision

result = evaluate(
    dataset,   # user_input / retrieved_contexts / response / reference
    metrics=[faithfulness, context_precision],
)
result.to_pandas()
```

## 八、把读数映射回具体一层

评估闭环真正落地的一步在这里。分数掉了，得知道改哪。

| 读数 | 定位层 | 先查或先改 |
|---|---|---|
| Context Precision 低 | 检索平面 | 加重排、缩 k、调分块、补混合召回 |
| Context Recall 低 | 索引平面 | 文档是否入库、块是否被切碎、embedding 是否同版本 |
| Faithfulness 低 | 生成与上下文 | 提示词是否允许外推、入选块是否被弱相关稀释、加引用校验 |
| Response Relevancy 低 | 编排平面 | 指代消解、意图路由是否把不该检索的请求放进来了 |
| Answer Correctness 低而 Faithfulness 高 | 数据版本 | 答案忠实但证据本身错，查生效日期与多版本共存 |
| 指标都正常而转人工率高 | 评估集 | 覆盖不了真实问题分布，补线上采样与客诉样本 |

这张表的价值在于把「分数」翻译成「螺丝」。没有它，指标掉下来之后的第一反应通常是改提示词，改完分数不动，然后开始怀疑模型。

## 九、演进路线

三级形态是叠加关系，各自解决不同问题。

- **基础版**：一次检索一次生成，纯向量召回，无重排无评估。用于内部验证，失效模式是召回不准且无法定位。
- **进阶版**：混合召回加重排，查询改写，冻结评估集，加缓存与 Trace。多数企业知识库停在这里就够用。
- **模块化与智能体版**：路由到多索引与工具，迭代检索与自检，多跳推理。适用于复杂问答，代价是延迟、成本与不确定性同时上升。

判断该不该升级，看进阶版的失败样本里有多少属于「一次检索根本拿不到」。答案就在库里、只是排序没排上来的情况，该做的是调重排，加智能体只会把延迟拉长。

## 资料来源与持续验证

一手来源：RAG 原始论文（Lewis 等，2020，arXiv:2005.11401）；RRF 融合见 Cormack 等，2009；BM25 的系统综述见 Robertson 与 Zaragoza，2009；段落重排的经典设置见 Nogueira 与 Cho，2019（arXiv:1901.04085）；长上下文中间信息衰减见 Liu 等，2023（arXiv:2307.03172）；Ragas 的方法与指标定义见 Es 等，2023（arXiv:2309.15217）与官方文档。资料截至 2026 年 12 月 8 日。

**持续验证：** 检索侧指标在 Ragas 不同版本间的判据实现有差异，跨版本比较需要重跑基线；重排带来的准确率提升随语料与模型变化，具体幅度仍需在自有评估集上实测。
