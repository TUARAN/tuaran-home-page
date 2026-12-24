---
title: axionMultiPhysics：伯克利团队公开的开源有限元模拟软件，用来设计轴子暗物质探测器
category: topics
date: 2026-12-24
time: 10:58
tags: [axionMultiPhysics, 有限元, 轴子, 暗物质, 科学计算, 开源软件, MCP]
topic_type: product
subjects: [ai_dev]
content_type: guide
summary: 2026 年 12 月的舆情事件中有“Claude 能发现暗物质吗？不能，但它能帮上大忙”，文中公开了模拟轴子探测器的开源软件 axionMultiPhysics。以下根据该项目的 GitHub 仓库和文档，整理它能算什么、适合谁、怎样安装和运行快速示例、有哪些输出和可视化，以及当前版本状态、平台支持和 beta 功能等限制。
tldr: axionMultiPhysics 由 Joshua N. Benabou、Joshua W. Foster 和 Benjamin R. Safdi 开发，BSD-3-Clause 许可，当前版本 0.3.0（alpha）。它以 MFEM 为基础，提供 C++ 核心、Python 接口、命令行工具 axmp、三维查看器和 MCP 服务，可计算磁体、超导体、射频结构的电磁场、力、电路噪声等。0.3.0 的 PyPI 安装包尚未上线前，pip install axionmultiphysics 装到的是 0.1.0，需要从源码安装 0.3.0；三维引擎和流体模块需要带 MPI 的源码构建。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

设计一台探测暗物质的实验，往往要先在计算机里把磁场、电路和受力情况算清楚。过去这类计算常用商业软件 COMSOL Multiphysics。2026 年 12 月，Anthropic 网站上一篇关于 Claude 与暗物质研究的文章介绍，加州大学伯克利分校的团队借助 Claude 写出了一套开源替代软件 axionMultiPhysics，并把它公开。[3] 当天的舆情事件里也有这篇文章。这里整理这套软件本身：它能做什么、怎么装、怎么跑，以及现在有哪些限制。

项目地址是 [github.com/bsafdi/axionMultiPhysics](https://github.com/bsafdi/axionMultiPhysics)，许可证为 BSD-3-Clause，软件 DOI 为 [10.5281/zenodo.24298305](https://doi.org/10.5281/zenodo.24298305)。截至 2026-12-24，仓库有 21 个 star。[2]

## 它是什么

仓库说明写道，axionMultiPhysics 是一套用于电磁学、结构力学、热传导、流体流动和电化学的有限元软件包。开发它是为了设计轴子暗物质探测器，包括集总元件实验（如 ABRACADABRA、DMRadio、CORE）、谐振腔探测器（如 ADMX、HAYSTAC、CAPP、QUAX、ORGAN）和超导射频外差腔。求解器本身是通用的，也适用于其他场景中的磁体、超导器件、射频结构和谐振器。它有基于 MFEM 的 C++ 核心、Python 接口、三维查看器，以及一个 MCP 服务，可以通过对话来搭建和评估设计。[1]

作者为 Joshua N. Benabou、Joshua W. Foster 和 Benjamin R. Safdi。仓库说明披露，这套软件是作者与 Claude（Anthropic）在 Claude Code 中共同开发的，主要使用 Claude Opus 5.5；并强调软件的正确性取决于它的检验，而不是代码是怎么写出来的：每项经过验证的功能都对照了闭式解、制造解、独立求解器或已发表结果。[1]

![axionMultiPhysics 查看器显示快速示例中的环形探测器：90 度剖视，按拾取模式磁场着色，右侧结果面板列出信号耦合、拾取电感、品质因数、储存能量等数值](/research-media/2026-12-24-axionmultiphysics/01-viewer-toroid.png)

axionMultiPhysics 查看器显示快速示例中的环形探测器。图：项目 README [1]。

## 能算什么

仓库说明列出的求解能力包括：[1]

- 静磁和准静磁问题：超导、电阻式和铁芯磁体及屏蔽，计算磁场、电感、力；
- 全波电磁：阻抗、S 参数、辐射、本征模；
- 超导体：磁通约束、临界曲面、高温超导的临界态；
- 静电；
- 包含每个元件噪声的电路；
- 力学和热传导；
- 伴随法形状灵敏度和优化；
- beta 状态的不可压缩流动和电化学。

几何可以是轴对称截面或三维实体，也可以导入 CAD（STEP）模型。轴对称问题在单机上运行，三维问题使用 MPI。[1]

对于集总元件探测器，它可以计算实验室静磁场、单位读出电流产生的拾取模式及其电感、信号耦合、扫描品质因数与所需值的比较、储存能量、峰值磁场、洛伦兹力和成本指标等，并能对这些量做基于梯度的优化。仓库说明特别注明，这里的成本指标是用于比较设计的比例指标，不是建造成本估算。[1]

0.3.0 版本新增了非线性磁性材料、背景场中的饱和软磁材料、更稳健的非线性求解、小信号与全波磁导率、力和能量等功能。[1]

## 适合谁

- 设计或评估轴子暗物质探测器的实验和理论研究人员，这是它的主要目标用户。
- 需要计算磁体、超导器件、射频结构或谐振器的科研和工程人员，求解器本身是通用的。[1]
- 想用开源工具替代商业有限元软件做电磁仿真的人。

它面向专业科研计算，不适合当作普通科普或教学演示工具来入门物理。

## 怎么安装

仓库说明提醒，0.3.0 的安装包会在发布后上线 PyPI；在 `pip index versions axionmultiphysics` 列出 0.3.0 之前，`pip install axionmultiphysics` 安装的是 0.1.0，其接口缺少 0.2.0 和 0.3.0 的功能，因此需要从源码安装 0.3.0。[1]

安装包计划支持 Linux x86_64 和 macOS（x86_64 与 arm64），CPython 3.10–3.14；0.2.0 和 0.3.0 只在 Linux x86_64 上构建和测试过。安装包上线后的安装方式为：[1]

```bash
pip install "axionmultiphysics[mesh,notebook]"
```

在 Linux 上，网格划分依赖 gmsh，即使没有显示器也需要几个 X11/OpenGL 库，例如 Debian/Ubuntu 上的 `libglu1-mesa libgl1 libxcursor1 libxft2 libxinerama1`。其他平台从源码构建。[1]

## 快速示例

仓库说明中的快速示例求解一个环形探测器，打印摘要，并导出可视化：[1]

```python
import axionmultiphysics as axmp

res = axmp.template("toroid", R=2.0, H=2.0, y=0.6).solve()
print(res.summary())
res.show()                      # 在 Jupyter 单元格中打开三维查看器
res.export_html("toroid.html")  # 或导出一个独立的网页
```

命令行工具也提供检查功能：`axmp validate design.json` 检查设计并给出可操作的错误提示，`axmp schema` 输出设计格式的 JSON Schema。[1]

三维引擎和流体模块需要 MPI，因此需要按文档做 MPI 源码构建。在集群上的示例流程是：[1]

```bash
bash scripts/fetch_deps.sh && bash scripts/build_deps.sh
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release && cmake --build build
./build/axmp solve examples/long_solenoid_coax.json -o runs/demo
```

`axmp.build_info()` 会报告当前构建包含哪些功能。[1] 项目还提供了已执行过的示例笔记本，覆盖集总元件探测器、SQUID 读出链、谐振腔探测器、超导射频外差腔、力学与热、流体与化学等主题；文档网站在 [bsafdi.github.io/axionMultiPhysics](https://bsafdi.github.io/axionMultiPhysics/)。[1]

## 限制与注意

- 版本状态：仓库标明当前为 0.3.0（alpha）。[1]
- beta 功能：腔体探测器、超导射频外差腔、直流 SQUID 链、多频段扫描、COMSOL 导入、流体和化学模块、导出到 Geant4 和粒子输运等被标为 beta，即可以运行和测试，但接口或验证尚不完整。[1]
- 模型文档格式：0.2.0 引入的模型文档可以生成网格，但求解模型文档尚不可用。[1]
- 额外依赖：三维引擎和流体模块需要 MPI 源码构建；粒子输运需要安装 Geant4，并用 `-DAXMP_BUILD_TRANSPORT=ON` 从源码构建。[1]
- 平台：0.2.0 和 0.3.0 只在 Linux x86_64 上构建和测试过。[1]
- 商标：仓库声明与 COMSOL AB 没有关联，也不受其赞助或认可。[1]
- 以下内容依据仓库说明和文档整理，未在本机编译运行。

如果在论文中使用这套软件，作者请求引用理论论文 *The Price of Discovery: Cost-Optimized Detectors for the GUT-Scale QCD Axion*（[arXiv:2611.23374](https://arxiv.org/abs/2611.23374)）和软件本身。[1]

## 主要来源

资料核对至 2026-12-24（北京时间）。

1. [GitHub：bsafdi/axionMultiPhysics README](https://github.com/bsafdi/axionMultiPhysics)，2026-12-24 读取。
2. GitHub API：仓库 star 数与许可证，2026-12-24 读取。
3. [Anthropic：Will Claude discover dark matter? No, but it can help (a lot)](https://www.anthropic.com/research/will-claude-discover-dark-matter)，Ben Safdi，2026-12-22。
4. [axionMultiPhysics 文档](https://bsafdi.github.io/axionMultiPhysics/)。

持续验证：0.3.0 安装包是否已上线 PyPI；alpha 版本后续的接口变化。
