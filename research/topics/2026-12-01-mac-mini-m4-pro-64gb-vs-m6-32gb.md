---
title: Mac mini M4 Pro 64GB 与 M6 32GB：价格、场景与取舍（2026-12）
category: topics
date: 2026-12-01
time: 09:45
tags: [Apple, Mac mini, 统一内存, M6, M4 Pro, 本地大模型, 选购]
summary: 2026 年 12 月，M6 Mac mini 32GB 官网 9,999 元起、1TB 版 13,749 元；M4 Pro 64GB 只能走官翻与二手，官翻 64GB/512GB 约 17,699 元。决定取舍的是内存容量、内存带宽与接口档位，芯片代际排在后面。
tldr: 要跑 70B 级本地模型、多虚拟机或雷雳 5 高速外存，M4 Pro 64GB 仍占优；要单核响应、新 AI 单元、Wi-Fi 7 与更长系统支持窗口，M6 32GB 更合适，价格还低一档。
topic_type: product
subjects: [product_experience]
content_type: analysis
assistance: workbuddy
show_assistance: false
review_ready: false
ad_eligible: false
auto_images: false
pv: 0
---

> 适用范围：价格取 2026 年 12 月 1 日中国大陆市场，Apple 官网价、官翻价与二手挂牌分列，三者不能直接换算；统一内存焊死在主板上，购买后无法升级。挂牌价不等于成交价，所列数字不构成购买建议。

## 一、先给结论

**M4 Pro 64GB 在内存容量、内存带宽和端口速度上仍占优，M6 32GB 在单核响应、AI 专用单元、无线规格和整机价格上占优；除非要装 70B 级本地模型或同时开多台虚拟机，M4 Pro 多出的 4,000 到 8,000 元很难用满。**

1. **64GB 的 M4 Mac mini 只对应 M4 Pro 芯片档。** M4 基础芯片最高 32GB 统一内存、120GB/s 带宽；64GB 与 273GB/s 属于 M4 Pro。Apple 中国官网的 Mac mini 购买页目前只列 M6 与 M5 Pro 两种芯片，M4 系列已进入官翻与二手渠道。
2. **官网价差比想象中窄。** M6 32GB/256GB 是 9,999 元，32GB/1TB 是 13,749 元；Apple 官翻 M4 Pro 64GB/512GB/10Gb 约 17,699 元。M4 Pro 14/20 核的 64GB/1TB 当年官网约 18,499 元。
3. **官方那组「AI 快 4 倍」的基线是 M4 基础芯片。** Apple 脚注写明对照机为 10 核 CPU、10 核 GPU、32GB RAM、2TB SSD 的 M4 Mac mini，并未公布 M6 对 M4 Pro 的同口径倍数。第三方跑分里，M6 单核领先约两成，多核与 12 核 M4 Pro 相当、略低于 14 核 M4 Pro。
4. **本地大模型分两段，两台机器各赢一段。** 提示词处理吃算力，逐 token 生成吃内存带宽。M6 的新神经加速器改善前一段，273GB/s 的 M4 Pro 在后一段仍有带宽优势。32GB 装不下 70B Q4（约 42GB），64GB 装得下。
5. **端口档位也倒挂。** M4 Pro 是三个雷雳 5（120Gb/s），M6 是三个雷雳 4（40Gb/s）；M6 换到的是 Wi-Fi 7、蓝牙 6、Thread 与 2.5Gb 以太网。

## 二、两台机器的真实配置与价签

64GB 这个容量在 2024 款 Mac mini 上只挂在 M4 Pro 芯片档。Apple 2024 年 10 月的芯片新闻稿写明：M4 支持最多 32GB 统一内存、120GB/s 带宽，M4 Pro 支持最高 64GB、273GB/s。2026 年 8 月 25 日发布的新款 Mac mini 换成 M6 与 M5 Pro，M6 机型 16GB 起步、最高 32GB，9 月 22 日发售。

技术规格页还有一处容易漏读：M6 的 16GB 机型标 153GB/s，升到 24GB 或 32GB 才是 170GB/s。M6 32GB 对应的是 170GB/s 这一档，Apple 新闻稿里的「最高可达 170GB/s」说的也是这个组合。

| 项目 | M4 Pro 64GB（2024 款，官翻在售） | M6 32GB（2026 款，官网在售） |
|---|---|---|
| 芯片 | 12 核 CPU（8 性能 + 4 能效）/ 16 核 GPU / 16 核神经网络引擎；另有 14 核 CPU / 20 核 GPU 档 | 12 核 CPU（2 超级 + 4 性能 + 6 能效）/ 12 核 GPU（每核内置神经网络加速器）/ 双 16 核神经网络引擎 |
| 统一内存 | 64GB | 32GB |
| 内存带宽 | 273GB/s | 170GB/s（16GB 机型为 153GB/s） |
| 存储 | 官翻机常见 512GB；当年官网可选至 8TB | 256GB / 512GB / 1TB / 2TB |
| 背面端口 | 三个雷雳 5（120Gb/s）、HDMI、千兆以太网（可选 10Gb） | 三个雷雳 4（40Gb/s）、HDMI、2.5Gb 以太网（可选 10Gb，+750 元） |
| 正面端口 | 两个 USB-C（USB 3，10Gb/s）、3.5mm 耳机插孔 | 同左 |
| 无线 | Wi-Fi 6E、蓝牙 5.3 | Wi-Fi 7（Apple N1）、蓝牙 6、Thread 网络技术 |
| 外接显示器 | 最多三台，雷雳 5 原生 DP 2.1 输出 | 最多三台，雷雳 4 原生 DP 1.4 输出 |
| 尺寸 / 重量 | 12.7 × 12.7 × 4.97 cm，0.73 kg | 同尺寸，0.67 kg |
| 发售与在售 | 2024 年 11 月发售，2026 年 8 月换代后离开官网货架 | 2026-08-25 发布、2026-09-22 发售，官网在售 |

## 三、价格：官网、存量与隐含成本

### 3.1 M6 32GB 的价签可以从官网逐项反推

Apple 中国官网 M6 32GB/1TB 的配置页显示 13,749 元，同页列出各档相对价差：内存换回 16GB 减 3,000 元、24GB 减 1,500 元；存储换回 256GB 减 3,750 元、512GB 减 2,250 元、升到 2TB 加 3,750 元；10Gb 以太网加 750 元。倒推回 16GB/256GB 的 6,999 元起售价，各项自洽。教育优惠起售价 6,199 元，对应 16GB 机型。

| 配置（M6 机型） | 官网价 | 口径 |
|---|---:|---|
| 16GB / 256GB | 6,999 | [!good]官网起售价[/!good] |
| 32GB / 256GB | 9,999 | [!warn]按选配价推算[/!warn] |
| 32GB / 512GB | 11,499 | [!warn]按选配价推算[/!warn] |
| 32GB / 1TB | 13,749 | [!good]官网现成配置价[/!good] |
| 32GB / 2TB | 17,499 | [!warn]按选配价推算[/!warn] |

内存这一项，16→24GB 加 1,500 元，24→32GB 再加 1,500 元，16→32GB 合计 3,000 元；存储 256→512GB 加 1,500 元，512GB→1TB 加 2,250 元，1TB→2TB 加 3,750 元。要凑出 32GB 又不想多花钱，9,999 元的 256GB 版是价格地板。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 300" role="img" aria-label="四种 Mac mini 配置的整机价格阶梯，M6 32GB 从 9999 元到 13749 元，M4 Pro 64GB 官翻约 17699 元">
<text x="24" y="26" font-size="11" fill="#6B6A63">整机价格（元），中国大陆，2026-12-01 取数</text>
<line x1="230" y1="52" x2="230" y2="248" stroke="#B4B2A9" stroke-width="0.5"/>
<rect x="230" y="62" width="154" height="26" rx="4" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<rect x="230" y="110" width="220" height="26" rx="4" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<rect x="230" y="158" width="302" height="26" rx="4" fill="#C7DDF5" stroke="#185FA5" stroke-width="0.5"/>
<rect x="230" y="206" width="389" height="26" rx="4" fill="#EEEDFE" stroke="#B4B2A9" stroke-width="0.5"/>
<text x="24" y="80" font-size="12" fill="#2C2C2A">M6 16GB / 256GB</text>
<text x="24" y="128" font-size="12" fill="#2C2C2A">M6 32GB / 256GB</text>
<text x="24" y="176" font-size="12" fill="#2C2C2A">M6 32GB / 1TB</text>
<text x="24" y="224" font-size="12" fill="#2C2C2A">M4 Pro 64GB 官翻</text>
<text x="376" y="80" text-anchor="end" font-size="12" fill="#0C447C">6,999</text>
<text x="442" y="128" text-anchor="end" font-size="12" fill="#0C447C">9,999</text>
<text x="524" y="176" text-anchor="end" font-size="12" fill="#0C447C">13,749</text>
<text x="611" y="224" text-anchor="end" font-size="12" fill="#0C447C">约 17,699</text>
<line x1="230" y1="248" x2="670" y2="248" stroke="#B4B2A9" stroke-width="0.5"/>
<text x="230" y="266" text-anchor="middle" font-size="11" fill="#6B6A63">0</text>
<text x="340" y="266" text-anchor="middle" font-size="11" fill="#6B6A63">5,000</text>
<text x="450" y="266" text-anchor="middle" font-size="11" fill="#6B6A63">10,000</text>
<text x="560" y="266" text-anchor="middle" font-size="11" fill="#6B6A63">15,000</text>
<text x="670" y="266" text-anchor="middle" font-size="11" fill="#6B6A63">20,000</text>
<text x="24" y="290" font-size="11" fill="#6B6A63">蓝色为 M6 官网价，紫色为 M4 Pro 官翻报价</text>
</svg>
<figcaption>图 1：M6 32GB 从 9,999 元到 13,749 元，M4 Pro 64GB 官翻约 17,699 元；M6 升到 2TB（17,499 元）几乎追平官翻价</figcaption>
</figure>

### 3.2 M4 Pro 64GB 的价格要分三个时点看

2024 年 11 月首发时，M4 Pro 12/16 核的 24GB/512GB 为 10,999 元，14/20 核为 12,499 元；媒体汇总的满配单里，64GB/8TB 报到 33,499 与 34,999 元，这两个数字里绝大部分是 8TB 固态硬盘，不能当成 64GB 内存的价格。按官网选配价推算，24→48GB 加 3,000 元、48→64GB 加 1,500 元，合计 4,500 元；14/20 核的 64GB/1TB 按选配价推算约 18,499 元。

2026 年 6 月 25 日 Apple 因内存与存储成本对 Mac 全线调价，国行 Mac mini M4 从 4,499 涨到 5,999 元、M4 Pro 从 10,999 涨到 11,699 元。8 月换代又把 Mac mini 入门价推到 6,999 元。价格台阶在一年内抬得比芯片代际变化更明显。

2026 年 12 月，Apple 官网翻新页仍在售 M4 Pro 64GB/512GB/10Gb，社区整理报价约 17,699 元。二手 M4 系列在 2026 年 11 月出现反常上涨，入门机型挂牌 3,300 元以上，部分商家库存来自高强度跑本地模型的机器，成色与损耗需要单独核实；64GB 版本的二手价缺少按容量分档的成交数据，站内 11 月 30 日那篇价格调研把这一项列为待核。

| 口径 | 价格 | 说明 |
|---|---:|---|
| 2024 年官网：M4 Pro 14/20 核，64GB / 1TB | 约 18,499 | [!warn]按选配价推算，与下单口径一致[/!warn] |
| 2026-06 调价后 M4 Pro 起售（24GB / 512GB） | 11,699 | [!mute]媒体转述[/!mute] |
| 2026-12 Apple 官翻：M4 Pro 64GB / 512GB / 10Gb | 约 17,699 | [!mute]官翻报价，社区整理[/!mute] |
| 2026-12 M6 32GB / 1TB 官网 | 13,749 | [!good]官网现成配置价[/!good] |

### 3.3 隐含成本

统一内存与固态硬盘都焊在主板上，购机时一次定死；后期只能外接存储，外接盘走雷雳 4（40Gb/s）还是雷雳 5（120Gb/s），会把两台机器的实际速度差继续拉开。Mac mini 不带显示器、键盘与鼠标，两款相同。官翻机按 Apple 一年有限保修与 14 天退货，二手通常没有；新机享一年有限保修加国内三包主要部件两年，浙江省台式电脑为三年。64GB 版本的二手溢价来自焊死内存造成的流通量小，站内价格稿在同代机型里观察到约四成的挂牌差距，换机时能收回多少缺成交数据支撑。

## 四、决定结果的两条轴：内存容量与内存带宽

两台机器放到同一张表上，赢面会跟着任务类型换边，原因是容量与带宽分属两条独立的轴，Apple 把它们按芯片档切开卖。

本地大模型推理分两段。提示词处理（prefill）一次把输入算完，吃算力；逐 token 生成（decode）要把整套权重反复从统一内存里读一遍，吃内存带宽。Apple 官方给出的 M6 性能倍数用的是 LM Studio 提示词处理，脚注写明对照机为 10 核 CPU、10 核 GPU、32GB RAM、2TB SSD 的 M4 Mac mini；这条基线是 120GB/s 的 M4 基础芯片，Apple 没有公布 M6 对 273GB/s 的 M4 Pro 的同口径对比。把「比 M4 快 4.8 倍」直接套到 M4 Pro 上会高估 M6 的优势。

带宽差在生成阶段会直接换算成等待时间。按内存带宽屋顶线的公开估算（效率取 0.75，建模值，未经过基准测试）：

| 芯片 | 带宽 | 8B Q4（约 4.8GB） | 32B Q4（约 19GB） |
|---|---:|---:|---:|
| M4 基础 | 120GB/s | 约 19 tok/s | — |
| M6 | 170GB/s | 约 27 tok/s | 约 7 tok/s（按带宽比推算） |
| M4 Pro | 273GB/s | 约 43 tok/s | 约 11 tok/s |
| M5 Pro | 307GB/s | 约 48 tok/s | 约 12 tok/s |

容量这一侧的门槛很硬。32GB 能放 32B Q4（约 19GB）并留出上下文与系统开销，放不下 70B Q4（约 42GB）；64GB 能放 70B Q4，长上下文与 KV cache 还有余量。MoE 模型按总参数占内存，不能按激活参数算，32GB 机型尤其容易在这踩坑。

<figure class="research-inline-diagram">
<svg viewBox="0 0 720 310" role="img" aria-label="M6 32GB 与 M4 Pro 64GB 在统一内存容量和内存带宽两项指标上的对照，M4 Pro 两项都更高">
<text x="24" y="26" font-size="11" fill="#6B6A63">同一口径下的两项内存指标</text>
<text x="24" y="54" font-size="12" fill="#2C2C2A">统一内存容量（GB）</text>
<rect x="200" y="66" width="230" height="24" rx="4" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<rect x="200" y="100" width="460" height="24" rx="4" fill="#C7DDF5" stroke="#185FA5" stroke-width="0.5"/>
<text x="24" y="83" font-size="12" fill="#2C2C2A">M6</text>
<text x="24" y="117" font-size="12" fill="#2C2C2A">M4 Pro</text>
<text x="422" y="83" text-anchor="end" font-size="12" fill="#0C447C">32GB</text>
<text x="652" y="117" text-anchor="end" font-size="12" fill="#0C447C">64GB</text>
<line x1="200" y1="140" x2="660" y2="140" stroke="#B4B2A9" stroke-width="0.5"/>
<text x="200" y="156" text-anchor="middle" font-size="11" fill="#6B6A63">0</text>
<text x="430" y="156" text-anchor="middle" font-size="11" fill="#6B6A63">32</text>
<text x="660" y="156" text-anchor="middle" font-size="11" fill="#6B6A63">64</text>
<line x1="24" y1="174" x2="696" y2="174" stroke="#B4B2A9" stroke-width="0.5" stroke-dasharray="4 3"/>
<text x="24" y="198" font-size="12" fill="#2C2C2A">内存带宽（GB/s）</text>
<rect x="200" y="210" width="255" height="24" rx="4" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<rect x="200" y="244" width="409" height="24" rx="4" fill="#C7DDF5" stroke="#185FA5" stroke-width="0.5"/>
<text x="24" y="227" font-size="12" fill="#2C2C2A">M6</text>
<text x="24" y="261" font-size="12" fill="#2C2C2A">M4 Pro</text>
<text x="447" y="227" text-anchor="end" font-size="12" fill="#0C447C">170</text>
<text x="601" y="261" text-anchor="end" font-size="12" fill="#0C447C">273</text>
<line x1="200" y1="282" x2="660" y2="282" stroke="#B4B2A9" stroke-width="0.5"/>
<text x="200" y="300" text-anchor="middle" font-size="11" fill="#6B6A63">0</text>
<text x="425" y="300" text-anchor="middle" font-size="11" fill="#6B6A63">150</text>
<text x="660" y="300" text-anchor="middle" font-size="11" fill="#6B6A63">307</text>
</svg>
<figcaption>图 2：容量与带宽是两条独立的轴，M4 Pro 64GB 两项都高于 M6 32GB，M6 的优势不在这两条轴上</figcaption>
</figure>

于是同一台机器上会出现两种相反的快慢：M6 处理提示词更快，双 16 核神经网络引擎与每颗 GPU 核心内置的神经加速器落在这一段；M4 Pro 在生成阶段更快，273GB/s 对 170GB/s 的带宽差落在这一段。跑大模型要先确定装哪一档模型，再看带宽。

## 五、分场景对照

| 场景 | M4 Pro 64GB | M6 32GB | 判断 |
|---|---|---|---|
| 本地 70B Q4 模型、长上下文 RAG | 装得下，273GB/s 生成更快 | 装不下 | 选 M4 Pro |
| 本地 8B–32B 模型、日常智能体提示词处理 | 可用，prefill 弱于 M6 | 官方口径对 M4 基础版提示词处理最高快 4.8 倍 | 选 M6，前提是模型不超过 32GB |
| 代码编译、多模拟器、并行容器 | 14 核 CPU 多核跑分更高，64GB 能同时开更多虚拟机 | 单核更快，32GB 限制并发数量 | 重并发选 M4 Pro，单任务编译选 M6 |
| 4K / 8K 剪辑、ProRes RAW | 雷雳 5 外接阵列更快 | 官方称图形与存储速度对 M4 基础版最高翻倍，端口带宽低 | 素材走高速外存选 M4 Pro |
| 常年开机的智能体、家庭服务器 | 性能过剩，64GB 与 273GB/s 用不满 | Wi-Fi 7、蓝牙 6、Thread、更低购机价 | 选 M6 |
| 多显示器办公 | 最多三台，DP 2.1 | 最多三台，DP 1.4 | 持平，看具体分辨率与刷新率组合 |
| 日常办公、网页、轻创作 | 明显过剩 | 16GB 起售版已够，32GB 只留余量 | 选 M6，甚至不必上 32GB |

编译这一格值得把跑分口径写清楚。Geekbench 官方浏览器给 Mac mini (2026) M6 单核 4,005、多核 21,860、Metal 89,293；同页 Mac mini (2024) M4 Pro 12 核单核 3,324、14 核 3,300。IT之家整理的 Geekbench 7 数据里，M6 多核 22,783，M4 Pro 14 核 24,742（高 7.9%）、12 核 21,860（低 4.2%）。两组跑分版本不同，不能跨表互比，方向一致：M6 单核领先约两成，多核与 12 核 M4 Pro 相当、略低于 14 核 M4 Pro。持续编译这类吃满所有核心的活，旧款 Pro 档没有落后。

视频这一格还要看外存路径。M4 Pro 的三个雷雳 5 单口 120Gb/s，M6 的三个雷雳 4 单口 40Gb/s；把素材库放在高速外置阵列上时，接口差三倍会盖过芯片代际带来的编码速度差。只用机内硬盘剪 4K，两者都能完成，M6 的媒体引擎更新，Apple 只给出对 M4 基础版的倍数。

## 六、其他会改变决定的差异

**端口与集群。** M4 Pro 三个雷雳 5（120Gb/s），M6 三个雷雳 4（40Gb/s）。Apple 在 2026 年 8 月的新闻稿里写明雷雳 5 可把多台 Mac mini 相连组成集群，让大型 AI 模型完全在设备端运行；这个用法只在 Pro 档成立。

**网络与智能家居。** M4 Pro 标配千兆以太网（可选 10Gb）、Wi-Fi 6E、蓝牙 5.3；M6 标配 2.5Gb，可选 10Gb（+750 元），并带 Apple N1 芯片、Wi-Fi 7、蓝牙 6 与 Thread 网络技术。M6 多了 Thread，M4 Pro 没有。

**显示器。** 两款都最多支持三台外接显示器。M4 Pro 走原生 DP 2.1，M6 走 DP 1.4；M6 规格页同样列出一台 8K 60Hz 加一台 5K 60Hz 的双屏组合，具体能点亮几台要看分辨率与刷新率搭配。

**机身、功耗与噪音。** 同为 12.7 × 12.7 × 4.97 cm，M6 重 0.67 kg、M4 Pro 重 0.73 kg。Apple 当前规格页标最大持续功率 155 W、闲置声压级 5 dBA；M4 Pro 的同口径功耗与噪音没有查到可比的官方数字，此处不作比较。

**升级性。** 统一内存与固态硬盘均焊死，两款都无法后期扩容。外接盘速度上限由端口档位决定，这一项 M4 Pro 占优。

**系统支持与保修。** 两款发售相隔约两年，M6 在后续 macOS 大版本与安全更新的时间窗口上更长（按发售年份推算，非官方承诺）。官翻机一年有限保修加 14 天退货，二手通常无官方保修。

**残值。** 64GB 机型因焊死内存、流通量小仍带溢价；站内 11 月 30 日的价格稿在同代机型里观察到约四成挂牌差距，缺成交数据。

## 七、外部研判

Apple 在 2026 年这一代把基础芯片锁在 32GB、把 64GB 放到 M5 Pro 档。站内价格稿算过，官网配一台 64GB Mac 的最低整机价约 20,499 元，落点是 M5 Pro Mac mini；这也是 M4 Pro 64GB 存量机没有随换代明显降价的原因。选购问题从「买哪代」变成了「先定内存上限，再倒推能买哪条产品线」。

对本地 AI 而言，新架构的收益集中在提示词处理与特定算子，逐 token 生成仍受内存总线宽度约束；同一代里芯片档位比代际更能决定跑模型的体验。一种可能的外部解读是：把 32GB M6 当主力机，把大内存需求交给云端或另一台机器，比在一台机器上同时要容量和带宽更省。

## 八、信息来源与持续验证

**Apple 官方（一手）**

1. Apple 中国大陆《购买 Mac mini》总页与 M6 32GB/1TB 按单配置页，2026-12-01 取数：<https://www.apple.com.cn/shop/buy-mac/mac-mini/m6-chip-12-core-cpu-12-core-gpu-32gb-memory-1tb-storage>
2. Apple 中国大陆《Mac mini 技术规格》（M6 153/170GB/s、显示器、端口、无线、尺寸、155W）：<https://www.apple.com.cn/mac-mini/specs/>
3. Apple Newsroom《Apple 发布搭载 M6 和 M5 Pro 芯片的新款 Mac mini》，2026-08-25，含性能脚注与测试基线：<https://www.apple.com.cn/newsroom/2026/08/apple-unveils-powerful-mac-mini-with-m6-and-m5-pro>
4. Apple Newsroom《Apple 发布 M4 Pro 和 M4 Max 芯片》，2024-10，M4 最高 32GB / 120GB/s、M4 Pro 最高 64GB / 273GB/s：<https://apple.com.cn/newsroom/2024/10/apple-introduces-m4-pro-m4-max>
5. Apple Newsroom《新款 Mac mini 和 Mac Studio 今日发售》，2026-09-22：<https://www.apple.com.cn/newsroom/2026/09/the-new-mac-mini-and-mac-studio-are-available-today/>
6. Apple 中国大陆官网翻新页《翻新 Mac mini M4 Pro 64GB / 512GB / 10Gb》，含完整规格：<https://www.apple.com.cn/shop/product/G1KZPCH/A>
7. Apple 中国大陆《Mac 机型比较》页：<https://www.apple.com.cn/mac-mini/compare/>

**跑分与性能**

8. Geekbench 官方浏览器《Mac mini (2026) Benchmarks》：<https://browser.geekbench.com/macs/mac-mini-2026-12c-cpu-12c-gpu>
9. IT之家（微信转载）《单核战平 A20 Pro，苹果 M6 Mac mini 跑分曝光》，2026-09-16，Geekbench 7 多核对照表。

**价格与行情**

10. 腾讯新闻 / IT之家《2024 款 Mac mini 正式发售》配置与价格汇总，2024-11-08：<https://news.qq.com/rain/a/20241108A01CED00>
11. V2EX《对于大内存用户，64G 版本的 M4 Pro Mac mini 是最有性价比的选择》，2024-11，含下单价：<https://us.v2ex.com/t/1087193>
12. 什么值得买《Mac mini M4 别花冤枉钱》官翻报价整理：<https://post.smzdm.com/p/aomxxmw9/>
13. 今日头条《M6 Mac mini 买哪台：还是捡 M4 翻新》，2026 年，M4 系列离开官网货架与二手挂牌：<https://m.toutiao.com/article/7687411076794679814>
14. 今日头条《Mac Mini 二手价超新机？闲鱼商家囤货背后》，2026-11：<https://www.toutiao.com/a7704181022045159970>
15. 站内《64GB 统一内存的 Mac 要多少钱：2026 年 11 月国行官网与二手行情》，2026-11-30，用于 2026-06 调价时间线、官翻价与二手口径：<https://2aran.com/articles/research/topics/apple-64gb-unified-memory-pricing>

**估算口径**

16. 今日头条《7B、32B、70B 模型到底吃多少内存》、LLM Configurator《本地 LLM 的最佳 Mac（2026）》：Q4 模型体积与带宽屋顶线估算，建模值，非实测基准：<https://llmconfigurator.com/zh/guides/mac-local-ai-buying-guide>

资料截至 2026 年 12 月 1 日 09:45（GMT+8）。

**持续验证**

- M4 Pro 64GB 二手按容量分档的成交价缺可核验证据，官翻价也会随库存变化；引用时按日期重取。
- Apple 没有公布 M6 对 M4 Pro 的同口径性能倍数，本地大模型生成速度为屋顶线模型估算，需在同一模型、同一量化、同一上下文长度下实测确认。
- M4 Pro 的同口径持续功耗与噪音数据未查到，文中未作比较。
- M6 机型 24GB / 32GB 的 170GB/s 与 16GB 机型的 153GB/s 差异来自技术规格页，未在实测中验证。
