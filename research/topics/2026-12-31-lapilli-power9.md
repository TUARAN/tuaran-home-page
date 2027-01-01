---
title: 六张老显卡怎样运行七千六百三十亿参数的模型
category: topics
date: 2026-12-31
tags: [本地推理, 模型评测, 开源]
summary: 移植团队记录了六张 V100 的内存分配、精确路由和有损提速实验，两套测试的成绩须分开读。
tldr: 移植团队记录了六张 V100 的内存分配、精确路由和有损提速实验，两套测试的成绩须分开读。
topic_type: tech
content_type: archive
author: TUARAN
assistance: Codex
review_ready: false
ad_eligible: false
pv: 0
---

[MIT 许可](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/LICENSE) · ppc64le / POWER9 · 六张 Tesla V100-SXM2-16GB · DeepSeek-V4.1-Flash-1214（763B）· [GPURanked 社区测试记录 #2](https://github.com/GPURanked/recipes/pull/2)

我们把供 V100 使用的 Basalt/Lapilli 推理引擎移到了 IBM POWER9（ppc64le）上。找来一台二手 IBM Power System AC922，装上六张 Tesla V100-SXM2，每张显存 16 GB，合起来 96 GB，就跑起了七千六百三十亿参数的 DeepSeek-V4.1-Flash-1214（Unsloth UD-IQ1_M）。没用新款显卡，也没上云。六张卡按对等模式工作，选好处理器和内存节点后，对话、结构化输出、散文三类任务的解码速度分别是每秒 55.5、82.8 和 53.0 个词元，按词元数加权平均约为每秒 73 个。预填充时，输入长度为 4K 和 16K，速度分别是每秒 571 和 757 个词元。换成 GPURanked 固定的 natural-v1 测试，单路解码每秒 52.92 个词元，8K 和 32K 的预填充速度分别为每秒 867 和 1,093 个词元，L1_PROD 质量检查二十项全部通过。

**2026 年 12 月 29 日更新**。移植到 Lapilli v0.18 并调好单路参数后，同一台机器在 GPURanked natural-v1 上跑到了每秒 69.81 个词元。三次单路成绩为 69.81、64.22 和 70.10，L1_PROD 仍是满分。用的参数是 `--max-running 1 --route-prior 0.1 --route-tail-skip 3 --peer-reserve-mib 128 --kv fp16 --exp dspark_moe_grouped=1`。其中 `--route-prior 0.1` 和 `--route-tail-skip 3` 会改变模型挑选专家的方式，有精度损失。按原来的方式精确路由，速度仍是每秒 56.32 个词元，之前 v0.17 的记录是 52.92。下文第二项补测和[实验记录](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/experiments/README.md)还列出了没带来好处的做法，包括 NVLink2 点对点通信、按局部分组绑定内存和 `cudaHostAlloc`。

如果这份报告或补丁对你有用，请给仓库点颗星，方便其他使用 POWER9、V100 或者预算有限、想在本地跑模型的人找到它。[报告](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/REPORT.md) · [补丁](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/patches/lapilli-ppc64le.patch) · [原始测试数据](https://github.com/penink-WH/lapilli-ppc64le-power9/tree/604d0754c48b6ff1560a97413704bd0d5547db2e/benchmarks/) · [提交给 GPURanked 的记录](https://github.com/GPURanked/recipes/pull/2)

![在 AC922 六张 V100 上运行的 Lapilli 移植版](/research-media/2026-12-31-lapilli-power9/social-preview.png)

---

## 测试结果

这台 IBM Power System AC922 装了两颗支持四路同时多线程的二十二核 POWER9，共四十四个核心、一百七十六个硬件线程。主机有 126 GB 动态内存，把显卡的 NUMA 节点算上，系统能看到 213 GiB。六张 Tesla V100-SXM2 各有 16 GB 显存，共 96 GB。操作系统是 AlmaLinux 8.10 ppc64le，使用该平台最后一版 CUDA 工具包 12.4.131、550.54.15 版驱动和 GCC 13.3.1。

[DeepSeek-V4.1-Flash-1214](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214) 总计有七千六百三十二亿个参数，四十层，三百八十四个供路由选择的专家，每次选六个，另有一个共享专家。我们用 [Unsloth 的 UD-IQ1_M 量化版](https://huggingface.co/unsloth/DeepSeek-V4.1-Flash-1214-GGUF) 制成 241.7 GiB 的 `.basalt` 包，配上 Q8_0 格式的 DSpark 草稿模型和视觉投影器。

### 一、混合任务测试 `basalt-bench`（`-t conv,struct,prose -p 4096 --seed 1`）

| 配置 | 对话 (tok/s) | 结构化输出 (tok/s) | 散文 (tok/s) | 按词元加权 | 预填充 4096 (tok/s) |
|---|---:|---:|---:|---:|---:|
| 默认不绑定节点 | 40.1 | 56.0 | 26.3 | ~48 | 267 |
| `numactl --interleave=0,8 --cpunodebind=0,8` | **55.5** | **82.8** | **53.0** | **~73** | **571** |
| 预填充 16384 (同一次绑定测试) | — | — | — | — | **757** |

### 二、GPURanked natural-v1 可复现的社区记录（第 2 号合并请求）

| 指标 | 数值 |
|---|---:|
| c=1 单路解码 | **52.92 tok/s** |
| c=8 总解码速度（单槽服务排队） | 31.06 tok/s |
| 冷启动 预填充 8K | **867.24 tok/s** |
| 冷启动 预填充 32K | **1,093.08 tok/s** |
| 峰值显存和平均显卡功率 | 86,058 MiB / 550.65 W |
| 公开质量检查 | **L1_PROD · 20/20** |

我们把推理力度设为低（`--reasoning-effort low`）。调高后每秒只有 48.25 个词元，关掉推理倒是能到 58.26，可惜二十项只过了十六项，成绩作废。两张表考的题不同，数字不能混用。GPURanked natural-v1 固定考四个领域，提示有二百五十六个词元，冷启动测试。`basalt-bench` 是我们自己的另一套题。两套测试的原始 JSON 分别见[基准测试目录](https://github.com/penink-WH/lapilli-ppc64le-power9/tree/604d0754c48b6ff1560a97413704bd0d5547db2e/benchmarks/)和[公开记录](https://github.com/GPURanked/recipes/pull/2)。

### 二的补测：移植新版和单路调优（2026 年 12 月 29 日）

我们把 Lapilli v0.18.0-v100.1（Basalt 0.11.0）和 ppc64le 移植代码重新合到一起，为 AC922 编译，补丁见 `patches/lapilli-v018-ppc64le.patch`，也保留了视觉模块对 Q8_0 的修正。用 `gpuranked-bench` 跑单路 natural-v1，推理力度设为低（`--reasoning-effort low`），六张卡开对等模式（`--gpu-mode peer`），内存和处理器按 `numactl --interleave=0,8 --cpunodebind=0,8` 分配。

| 新版配置（速度单位为词元每秒） | c=1 三次速度中位数（词元每秒） | c=4 / c=8 合计 | 预填充 8K / 32K | 质量检查 |
|---|---:|---:|---:|---|
| 精确路由, `--max-running 1` | 56.32 (55.62 / 56.32 / 58.94) | 32.74 / 34.00 | 857.5 / 1075.3 | 19/20 L1_PROD |
| + `--route-prior 0.1` | 62.68 (59.78 / 62.81 / 62.68) | 34.24 / 35.43 | 860.0 / 1072.5 | 20/20 L1_PROD |
| + `--route-tail-skip 3` | 63.95 (63.55 / 66.84 / 63.95) | 34.82 / 36.57 | 860.6 / 1075.9 | 20/20 L1_PROD |
| **+ `--peer-reserve-mib 128 --kv fp16 --exp dspark_moe_grouped=1`** | **69.81 (69.81 / 64.22 / 70.10)** | **36.23 / 37.67** | **882.4 / 1103.0** | **20/20 L1_PROD** |

flagsA 的启动命令如下。

`numactl --interleave=0,8 --cpunodebind=0,8 python -m serve.server ... --max-context 262144 --vision dynamic --reasoning-effort low --reasoning-budget-tokens 8192 --temperature 0.5 --max-running 1 --route-prior 0.1 --route-tail-skip 3 --peer-reserve-mib 128 --kv fp16 --exp dspark_moe_grouped=1 --no-update-check`

引擎位于 `/home/lapilli-v018-src/bin/basalt`。预留显存调到 128 MiB 后，分到五张协作卡上的专家从每层一百八十五个增加到一百九十二个。键值缓存用半精度，未取整时占 0.80 GiB。最后一个实验选项让草稿模型的专家分组计算。峰值显存为 88,111 MiB，平均功率为 576.5 瓦。

有两项提速会改变专家路由。Basalt 自己用 RTX 5090 对 DeepSeek 1214 做过精度测试，详见 `docs/precision/deepseek41.md`。启用 `--route-prior 0.1` 后，衡量分布差异的 KLD 从 0.2800 增至 0.2847，首选命中率从 83.77% 降到 83.68%。启用 `--route-tail-skip 3` 后，KLD 从 0.2799 增至 0.2865。差别很小，确实存在。即使这次二十道质量检查题都过了，精确路由的单路成绩仍应单列，新版每秒 56.32 个词元，旧版记录为 52.92。

[实验目录](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/experiments/README.md)保留了没奏效的尝试。主存层改用 `cudaHostAlloc` 没有收益。用 `BASALT_PEER_NO_P2P=0` 开启 NVLink2 点对点传输，六张卡之间三十种有方向的组合全都验证通过。通信没问题，可解码时协作卡处理的数据行仍要通过映射到主机的暂存区，单路没能提速。又试了用 `mbind` 按各组处理器就近分配内存，把四十层拆成十九层和二十一层。原记录写作单路 63.95→65.26，同时称速度变慢，解释是全局线程池里的工作线程会访问远端内存。试用 `--draft-experts 64` 则直接失败，键值缓存池只剩零字节。

原始记录在 AC922 的 `/home/gpuranked-rp010-ts3-flagsA-receipt.json`，另有[精简汇总](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/benchmarks/gpuranked-v018-summary.json)。

### 三、提示越长，预填充速度为什么反而提高了

DeepSeek 默认会跳过提示中的部分计算。只有离本次读取末尾不超过 2,668 个位置的数据行才跑满四十层，更早的数据行算到第二十层就停下来。数学运算等价，舍入方式有差别。输入长达 32K 时，约九成一的数据行只需跑一半层数。于是 GPURanked 测得的速度从 8K 时每秒 867 个词元升到了 32K 时的 1,093 个。

用什么材料测也很要紧。GPURanked 固定使用的野外观察日志有很多重复内容，比我们混合测试里的各种提示更容易用上已经缓存的专家。这个数字对这份材料成立，不能当作所有长输入的预填充速度。

单项提速最多的是调整处理器和内存的位置。AC922 上能看到编号为 0 和 8 的处理器节点，本地访问距离为 10，跨插槽为 40。另外还有六个只提供内存的显卡节点，编号从 250 到 255，距离为 80。用 `numactl --interleave=0,8 --cpunodebind=0,8` 让内存在两个处理器节点间交错分配，线程也绑定在这两处，解码和预填充大约都能跑到原来的 1.5 到 2 倍，超过单独改一个计算内核带来的收益。

---

## 移植时动了哪些地方

**新版移植。** 我们把适配 ppc64le、POWER9 和 CUDA 12.4 的补丁移到 Lapilli v0.18.0-v100.1，带上视觉模块的修复，文件为 `patches/lapilli-v018-ppc64le.patch`。用 GCC 13.3.1 和 CUDA 12.4.131 面向 sm_70 编出了 `basalt`、`basalt-bench` 和 `basalt-vision`。

**编译支持。** 增加 `cmake/ppc64.cmake` 和 `BASALT_PPC64`，允许使用 CUDA 12.4，链接 Threads，通过 `basalt_cudaGetDriverEntryPointByVersion` 兼容 `cudaGetDriverEntryPointByVersion`。

**处理器计算。** 在 `ggml_cpu_dots_ppc.cpp` 和 `ppc_mt.cpp`、`ppc_mt.hpp` 中，为 IQ、K-quant、MXFP4、NVFP4、MXFP8 做了标量和 VSX 向量两套点积运算。又从 Strata 的 `ppc_dot_mt_table` 移植并扩展出能一次处理多个词元的行计算内核，接入 `native_expert.cpp`。用六十四行、每行八个词元做小规模测试，和连续调用八次单词元内核相比，IQ1_S、IQ1_M、IQ2_XXS、IQ2_XS、IQ2_S 依次达到原来速度的 2.11、3.52、13.48、2.45 和 2.36 倍。除 IQ1_M 因浮点数累加次序改变而出现最大 1.65×10⁻⁵ 的相对误差外，其余结果逐位相同。

**六卡协作。** 在 `deepseek41/model.hpp` 中设置 `kMaxSecondCards = 5`，一张主卡带五张协作卡。六张卡都能在对等模式下工作，主机内存中的专家层占 63.5 GiB，另有 131.9 GiB 已加载的模型。

**图像输入。** 给视觉矩阵乘法留了一条在处理器上做标量计算的备用路径，又在 `src/vision/mmproj.cpp` 中加入从 Q8_0 到 BF16 的解码步骤，让视觉编码器能载入 Q8_0 投影器的 GGUF 文件。实际发了一张图片，服务返回 HTTP 200，模型回答了红色（Red）。

**转换和部署。** 支持独立配套的 Engram 文件。这个平台缺少 cp313 和 uv 所需的预编译包，我们用 micromamba 搭了 Python 3.12 环境，把内存节点绑定写进 systemd 服务。已验证健康检查 `/health`、模型列表 `/v1/models`、流式和非流式对话、OpenAI 工具调用和视觉功能。

[完整技术报告](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/REPORT.md)共一百七十行，列出了测量结果和复现实验的细节。

## 打补丁、编译和启动服务

```sh
git clone https://github.com/chris83-dev/lapilli-v100 lapilli
cd lapilli && git checkout 1c40dc3
git apply /path/to/patches/lapilli-ppc64le.patch

cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DBASALT_MODELS=deepseek41 -DBUILD_TESTING=OFF -DBASALT_PYTHON_ENV=OFF \
  -DCMAKE_CUDA_ARCHITECTURES=70 \
  -DCMAKE_CUDA_COMPILER=/usr/local/cuda-12.4/bin/nvcc \
  -DCMAKE_C_COMPILER=gcc -DCMAKE_CXX_COMPILER=g++ -DCMAKE_CUDA_HOST_COMPILER=g++
ninja -C build -j 32
```

```sh
# Python 3.12 server env via micromamba (ppc64le has no uv wheels)
/opt/micromamba/bin/micromamba create -y -p /home/basalt-env/env -c conda-forge \
  python=3.12 numpy pillow jinja2 psutil pypdf pyyaml regex tqdm markupsafe

numactl --interleave=0,8 --cpunodebind=0,8 \
  /home/basalt-env/env/bin/python -m serve.server \
  --model DeepSeek-V4.1-Flash-1214-UD-IQ1_M.basalt \
  --gpu 0,1,2,3,4,5 --gpu-mode peer --max-context 262144 \
  --vision dynamic --reasoning-effort low --reasoning-budget-tokens 8192 \
  --host 0.0.0.0 --port 47832
```

视觉模块的 Q8_0 修复另有一份[小补丁](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/patches/vision-q8-0-bf16.patch)。

## 进展和下一步打算

这是社区自己维护的分支。上游 Lapilli 没法在 POWER9 硬件上测试，补丁仍放在这个社区仓库里。[上游讨论见第 55 号议题](https://github.com/chris83-dev/lapilli-v100/issues/55)。

我们试过让处理器分担一部分预填充计算，后来撤回了改动。强制让四十四个核心去算放在主存里的专家后，输入长为 4096 时，预填充从用 V100 暂存时的每秒 571 个词元掉到了 56 个。六卡配置下，差不多一半专家都在主存里。

我们还读了 Strata 和上游新版的代码。Strata 把层分给六张卡，常用专家在显存里的命中率约为 98%，忙碌的专家用张量核心做半精度矩阵乘法，只剩约 1% 的零星工作交给处理器。原来那条把提示计算交出去的路径，只有剩下这么一点活时才管用。Lapilli v0.18 为 DeepSeek 增加了协作卡返回结果求和以及 `ds_x_first`。在两张 V100 上跑 Coder，预填充从每秒 545 个词元提高到 719 个，光是求和一项就提高了 8% 至 24%。补丁套到新版上，只有 `q8_gemm.cu` 里的一处改动和 `mx8_dense.cu` 里新增的一次兼容调用需要另行处理。这一阶段列出的下一步是重新合并代码、跑测试。

把条件限定为这台 AC922、六张 V100 和这个版本的 DeepSeek，我们目前还没见过更快的公开解码成绩。换成 Blackwell、H100 或 B200 等配置，这一家族的模型每秒能生成几百个词元。提交给 GPURanked 的社区记录还在等审核，我们没有声称获得吉尼斯世界纪录认证。

## 原作所附繁体中文摘要（转为简体）

把开源的 Lapilli/Basalt V100 推理引擎移植到 IBM POWER9（ppc64le），在一台配有六张 Tesla V100-SXM2-16GB、共 96 GB 显存的 IBM Power System AC922 上运行 DeepSeek-V4.1-Flash-1214（七千六百三十亿参数，Unsloth UD-IQ1_M）。

- 混合测试中，对话、结构化输出和散文分别达到每秒 55.5、82.8 和 53.0 个词元，按词元数加权约为 73。预填充长度为 4096 和 16384 时分别为每秒 571 和 757 个。
- GPURanked natural-v1 单路解码每秒 52.92 个词元，8K 和 32K 预填充分别为每秒 867 和 1,093 个，质量检查 L1_PROD 二十项全过，见[提交记录](https://github.com/GPURanked/recipes/pull/2)。
- 主要工作有平台和工具包适配、POWER9 向量指令多词元计算内核、六卡对等模式、视觉投影器解码修正、完整测试和可直接使用的补丁。绑定内存节点提速最多，约为原来的 1.5 到 2 倍。
- 两套测试用的题不同，成绩不能混用。长提示会因跳过部分计算而有较高的预填充速度。最快公开实测的说法只限这台机器、这六张卡和这个规模的模型。

如果报告对你有用，欢迎给仓库点颗星，谢谢！

## 分享和反馈

- 发现问题，或知道这套硬件还能怎么跑得更快，可以提交议题或合并请求，欢迎附上原始 JSON 和补丁。
- 上游项目有 [Lapilli](https://github.com/chris83-dev/lapilli-v100)、[Basalt](https://github.com/jesdga95/basalt) 和 [Strata](https://github.com/Niko1221/Strata)。
- [GPURanked 的测试配置](https://github.com/GPURanked/recipes/pull/2)

## 许可和致谢

采用 [MIT 许可](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/LICENSE)。这是社区自行移植的版本，不承诺提供支持。上游工作和数据的出处都列在[报告的致谢与参考资料中](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/REPORT.md#credits-and-references)。

## 原文与许可

转译自原作，非站内原创。

Jesús Gulfo（版权署名），[763B MoE LLM on IBM POWER9 + 6×V100-16GB — Lapilli/Basalt ppc64le port](https://github.com/penink-WH/lapilli-ppc64le-power9/blob/604d0754c48b6ff1560a97413704bd0d5547db2e/README.md)，所译版本提交日期 2026-12-29（UTC）。[项目原链](https://github.com/penink-WH/lapilli-ppc64le-power9)。

```text
MIT License

Copyright (c) 2026 Jesús Gulfo
Copyright (c) 2026 the Lapilli contributors (the V100 port)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
