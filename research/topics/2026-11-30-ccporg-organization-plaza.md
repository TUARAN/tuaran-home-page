---
title: 组织部广场（ccporg.org）：官员人事 OSINT 与共事网络可视化
category: topics
date: 2026-11-30
time: 00:20
topic_type: thesis
subjects: [humanities_history]
content_type: analysis
tags: [OSINT, 官员网络, 数据可视化, DeepContext China, 条块, Louvain]
summary: 独立智库 DeepContext China 运营的 ccporg.org，用公开任免与履历规则建边、Louvain 分群，叠加条块流向统计；澄清它与「AI 自动判派系」传播话术的差异、方法边界与可用场景。
tldr: 站名戏仿中组部，本体是可复核的人事 OSINT 图网络；共事边有据可查，条块描述体制流动，不给人贴派系标签。2026 年任免覆盖约九成、2025 落马约四成，读图时别把共事当成政治同盟。
assistance: cursor
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

> 适用范围：对象是境外站点 [ccporg.org](https://ccporg.org/) 的公开产品机制、方法说明与可访问的第三方介绍；不评价具体官员，不把网络结构等同党内派系归属。
> 风险与合规提示：人事与反腐议题敏感；外链访问须遵守当地法规与网络政策。下文仅供理解工具边界，不构成投资或法律建议。

## 一、先给结论

[ccporg.org](https://ccporg.org/)（「组织部广场」）是常驻东京的独立研究者 **李厚辰** 在智库 [DeepContext China](https://chinacontext.org/) 旗下维护的 **厅局级以上干部人事追踪与图可视化** 项目，2026 年以来每日更新。社交平台上常说的「野生中国组织部」「AI 大数据一眼看清派系」，和站方自述的方法页相比，[!core]核心能力是可追溯原文的任免/落马时间线 + 履历共事边 + 条块（条线/属地）流动统计；Louvain 分群得到的是共事拓扑，不是团派/秘书帮式的派系 ID[/!core]。

目前能站住的判断有五条：

1. **进门 / 出门**：进门 = 任职与任前公示；出门 = 被查、处分、移送司法（[`method`](https://ccporg.org/method)）。
2. **入库门槛**：正厅以上进门、副厅以上出门；须有人员号且库内履历至少 2 段才上榜。
3. **关系边有分级**：同单位领导职重叠满 12 月为 A 级；同一上级单位满 12 月为 B 级；更弱证据为 C 级；流言单独标出并参与加权。
4. **网络分群**：Louvain；升迁者群为「外部网络」，落马者群为「内部网络」，并标注班子型/核心型/链条型等形状（[`method`](https://ccporg.org/method)）。
5. **覆盖不完整**：方法页统计（截至 2026-11-21）显示 2026 年任免事件库内约 **89%**、2025 年落马约 **4%**；市委常委履历覆盖约四成量级——不能当全库。

境外民间报道见 [中国数字时代 2026-11-22 关注稿](https://chinadigitaltimes.net/chinese/734162.html)；作者公开阐述见 [透明茶室相关节目整理](https://podwise.ai/episodes/9476494)（第三方转述，引用前宜回听原节目核对）。

## 二、事实层：产品、数据与规模

**主体与动机。** DeepContext China 自述研究宏观经济、中国 AI 与「官员人事网络」；[`about`](https://chinacontext.org/about) 写明李厚辰方法为 OSINT 加政治经济分析。项目在首页链 Patreon 支持，X 账号 `@dcontext_china`，[`updates`](https://ccporg.org/updates) 记录功能迭代（如 2026-11-27 上线条块个人视角页）。

**主要入口。**

| 模块 | 路径 | 作用 |
| --- | --- | --- |
| 关系图首页 | `/` | 进门/出门计数、近期变动、网络排行 |
| 文字时间线 | [`/list`](https://ccporg.org/list) | 按日列举事件，每条附原文链（截至 2026-11-28 约 2135 条事件、1095 人进门、598 人出门） |
| 条块总览 | [`/tiaokuai`](https://ccporg.org/tiaokuai) | 七类流向、空降率、系统封闭度、流向矩阵 |
| 方法 | [`/method`](https://ccporg.org/method) | 范围、连边、分群、统计检验全文 |
| 时间切片 | `r2025/` | 2025 年起或仅 2025 年视角（仍在扩充） |

**数据来源（站方列举）。** 任免与公示来自组织部门、政府、人大站点及新华社等；落马来自纪检监察通报及主流媒体；履历来自官方简历、新闻、百度百科与 **CPED**；另单列 **流言** 并附出处（[`method#sources`](https://ccporg.org/method)）。

**与同类项目的区别。** GitHub 上的 [Chinese-Elite](https://github.com/anonym-g/Chinese-Elite) 用 LLM 从维基等抽图谱，工程与运营方均不同于 ccporg.org；不要混为一谈。

## 三、结构分析：边、网与条块

**连边逻辑。** 两人之间的线来自履历：同单位重叠、前后任、跟随调动、同校同乡或流言。不足 3 个月重叠不计；止期缺失时「止期推定」会标注。分群权重示例：多次共事 ×2、跟随调动 2、流言 2、同乡 0.5（[`method#nets`](https://ccporg.org/method)）。

**外部 / 内部网络。** 2026 年以来进场者之间的群为外部网络，类型包括原地换届型、输出型、组班型、松散链等（用共事场集中度 S 与去向集中度 D 判定）。落马者之间的群为内部网络，4 人以上才判班子型/核心型/链条型。这些名称描述 [!good]履历共现结构[/!good]，读者若推断「窝案」或整顿周期，属于二手解读层。

**条块七类流向。** 条 = 中央垂直/专业系统，块 = 地方属地班子。站上统计条内、块内、条入块、块入条、条间、跨块、出列等（2026 年起约 1017 次可判定调动，[`tiaokuai`](https://ccporg.org/tiaokuai)）。空降率、本地化率、各功能系统「封闭度」使用二项检验；31 省空降率高低另做 Bonferroni。系统分类为 [!warn]机器按规则判定[/!warn]，抽样核对约 95%，已知会把部分专责部门归并进「综合」，综合类统计偏大。

**传播话术 vs 站方能力。**

| 常见说法 | 方法页能支持的 |
| --- | --- |
| AI 自动标注派系 | 规则化履历 + Louvain；条块是体制语言，非派系盖章 |
| 所有人完整履历 | 多级门槛与覆盖表；高层常委覆盖不均 |
| 预测谁落马 | 作者公开表述偏向统计信号（如转政协副职观察），[`method`](https://ccporg.org/method) 写的是状态机与「重点观察」排序，非算命 |

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 200" role="img" aria-label="组织部广场数据流：公开通报入库，履历连边，Louvain 分群，条块统计输出">
<rect x="20" y="70" width="120" height="56" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<text x="80" y="102" text-anchor="middle" font-size="12">公开任免</text>
<text x="80" y="118" text-anchor="middle" font-size="11">落马通报</text>
<path d="M140 98h40" stroke="#185FA5" marker-end="url(#arr)"/>
<rect x="180" y="70" width="120" height="56" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<text x="240" y="102" text-anchor="middle" font-size="12">履历库</text>
<text x="240" y="118" text-anchor="middle" font-size="11">CPED 等</text>
<path d="M300 98h40" stroke="#185FA5" marker-end="url(#arr)"/>
<rect x="340" y="70" width="120" height="56" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<text x="400" y="102" text-anchor="middle" font-size="12">分级连边</text>
<text x="400" y="118" text-anchor="middle" font-size="11">A/B/C</text>
<path d="M460 98h40" stroke="#185FA5" marker-end="url(#arr)"/>
<rect x="500" y="54" width="100" height="40" rx="8" fill="#E8F5E9" stroke="#2E7D32" stroke-width="0.5"/>
<text x="550" y="80" text-anchor="middle" font-size="11">Louvain 网络</text>
<rect x="500" y="102" width="100" height="40" rx="8" fill="#FFF8E1" stroke="#F9A825" stroke-width="0.5"/>
<text x="550" y="128" text-anchor="middle" font-size="11">条块流向</text>
<rect x="620" y="70" width="80" height="56" rx="8" fill="#F3E5F5" stroke="#7B1FA2" stroke-width="0.5"/>
<text x="660" y="102" text-anchor="middle" font-size="12">可视化</text>
<defs><marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#185FA5"/></marker></defs>
</svg>
<figcaption>图 1：站方公开方法归纳的数据流（非逆向工程）。</figcaption>
</figure>

## 四、外部研判：怎么用、怎么用错

**适合作为：** 任免与落马时间线的可点击索引；落马后反查谁曾同班子共事；对比各省条块空降率、系统封闭度等 **体制流动** 指标；与学术 CPED 脉络交叉验证。

**容易误用：** 把共事边当成秘密政治同盟；把 Louvain 簇读成派系党争；忽视流言边与止期推定；用不完整覆盖推导「全国无人幸免」式结论；在境内不合规场景传播针对个人的猎巫解读。

作者在节目中将项目定位为「可知论」——读省委常委、市委常委层任免规律，而非顶替「听床」([Podwise 整理](https://podwise.ai/episodes/9476494))。这与方法页的克制统计表述一致。

**本站入口。** 工具页「监测分析」收录本项目说明与外链；长篇方法以 [`/method`](https://ccporg.org/method) 为准，本文仅为第三方阅读笔记。

## 五、信息来源与持续验证

**主要来源（截至 2026-11-30）：**

- ccporg.org：[`method`](https://ccporg.org/method)、[`list`](https://ccporg.org/list)、[`tiaokuai`](https://ccporg.org/tiaokuai)、[`updates`](https://ccporg.org/updates)
- DeepContext China：[`about`](https://chinacontext.org/about)
- 中国数字时代：[`2026-11-22 关注稿`](https://chinadigitaltimes.net/chinese/734162.html)
- 节目转述：[`Podwise 透明茶室 276 整理`](https://podwise.ai/episodes/9476494)

**持续验证：**

- 前端图数据与静态方法页的增量是否同步（首页常先显示「载入中」）。
- 2025 年落马 4% 覆盖是否会随库扩充改变对历史网络的判断。
- 条块机器学习分类 95% 准确率口径是否会随规则版本更新。