---
title: 让本地模型在空闲时整理记忆
category: topics
date: 2026-12-29
time: "11:36"
author: TUARAN
tags: [本地模型, 持续学习, LoRA]
summary: 项目用一块显卡试验怎样让模型记住重要经历，又保留原有能力。
tldr: 作者报告了两组模型的对照实验和 26 轮加速测试，长期真人使用结果仍在收集。
topic_type: tech
content_type: archive
assistance: Codex
model: gpt-6.3-astra
review_ready: false
ad_eligible: false
pv: 0
---

一台电脑、一块显卡，不花云服务费，能让常驻本地的 AI 伙伴一边学新东西，一边留住旧记忆吗？

大语言模型每次新开会话，常常像刚睡醒就忘光了昨天的事。可要是边聊边直接微调，又可能把原有的本领忘掉，甚至让模型崩溃。我们给开放权重的本地模型设计了一套循环，叫作 The Pantheon of Mind。它模仿人清醒、睡眠、做梦和成长的过程。

系统先挑出值得记的事。睡眠时，复习基准样本和学习新材料按 70 比 30 分配。重要经历单独存成冻结的记忆模块，CPU 根据不同语言表达的意思挑选模块。测出能力退步，系统能自动退回旧版。硬件装不下时，就把不常用的记忆移出显存。整个过程只用一块消费级显卡，在本机完成，没有别的 AI 从外部改写它。

## 系统怎样运转

```mermaid
flowchart TD
    subgraph INPUTS ["LAYER 1 · 双路输入 (外部世界与感官)"]
        UTIL["Stream A · 工具任务 (编程、诊断、搜索、快问快答)"]
        EPISODIC["Stream B · 经历与创作素材 (深入交谈、共同观察或动手制作、多情境工作室)"]
    end

    subgraph WAKE ["WAKE · 双槽实时推理 (llama-server --parallel 2 + pantheon_server.py)"]
        MEM["Layer 2 · 身份与三层上下文记忆 (<=800 tok)"]
        ROUTER["Layer 4D · Gear 3 多语言 E5 + BM25 路由器 (CPU ~15ms)"]
        SLOT0["Slot 0 · 主推理 (~90 tok/s, 视觉、网络与语音)"]
        FORK{"Layer 3 · 回答结束后按熵筛选 (p1<0.55 & p2>0.22)"}
        NOOP["直接回答，不留灵感"]
        SLOT1["Slot 1 · 后台暂存灵感"]

        MEM --> SLOT0
        ROUTER -->|"POST /lora-adapters (scale>0 only on match)"| SLOT0
        SLOT0 --> FORK
        FORK -- "低熵或实用任务" --> NOOP
        FORK -- "高熵或开放问题" --> SLOT1
    end

    UTIL --> SLOT0
    EPISODIC --> SLOT0
    SLOT0 -->|"daily_fuel.jsonl"| GATE
    SLOT1 -->|"curiosity_buffer.json"| GATE

    subgraph SLEEP ["自主睡眠 NREM/REM · 不用外部 AI (sleep_consolidator.py)"]
        GATE{"Layer 4A · 筛选重要或新鲜的经历"}
        SKIP["SKIP_SLEEP (0 次权重更新 · 只留经历文本)"]
        NREM["Layer 4B · BF16-Hybrid LoRA (Top-10 Layers · 70% 复习基准样本 · 冻结专家)"]
        CORE["日常记忆 LoRA (0.85 Old + 0.15 New · Gentle attn-only 7.3 MB)"]
        ENGRAM["里程碑记忆 (Gear 1 Split Mode · attn + shared MLP 11.8 MB, 2.35x Recall, 选中才启用)"]
        EVAL{"Layer 4C · 认知评估 (24-Q + 50-Q · 下降超过 2% 自动回退)"}
        REM["Layer 4E · 限时做梦 (0 次权重更新 -> 晨间问题)"]

        GATE -- "只有日常工具任务" --> SKIP
        GATE -- "有值得记的经历" --> NREM
        NREM -->|"self_attn only"| CORE
        NREM -->|"Milestone: full attn+MLP"| ENGRAM
        CORE --> EVAL
        ENGRAM --> EVAL
        EVAL -- "PASS" --> REM
    end

    subgraph LONG ["长期变化与硬件上限"]
        MED["Layer 4F · 深度整理 (5 Overlapping Engrams=蒸馏至少五个重叠记忆模块=5 Overlapping Engrams -> Master LoRA + 冷存储)"]
        READY{"Layer 5A · 检查容量与硬件上限"}
        GROW["Layer 5B · 扩层 (LLaMA-Pro Zero-Init 30->32 Layers · 人工批准)"]
        PRUNE["Layer 5C · 逐步淡忘 (硬件到顶 · 把最少用的休眠叶节点移到 SSD)"]

        MED --> READY
        READY -- "硬件允许且已批准" --> GROW
        READY -- "硬件到顶 (不升级)" --> PRUNE
    end

    EVAL -->|"下一轮"| MED
    REM -->|"晨间问题"| EPISODIC
    SKIP -->|"重新醒来"| INPUTS
    PRUNE -->|"腾出显存，不删除"| WAKE
```

## 一块显存 24 GB 的 RTX 5090 笔记本显卡上测出了什么

云服务支出为零。[实验结果目录](https://github.com/luco-ship-it/pantheon-of-mind/tree/8767366f394a0add54722df6d8f93b1dbd05ccd3/benchmarks/results/)收录了全部原始测试日志。

### 分别换掉一个部件，看成绩怎样变

Llama-3.1-8B 分三组，稀疏混合专家模型 Gemma 4 26B-A4B 分两组。表中 Δ 表示变化量。衡量亲历记录时，负对数似然的变化量（Δ NLL）越低，表示记得越牢。

| 模型与组别 | 适配器大小 | `24-Q` | `50-Q` (`Δ`) | 亲历记录 `Δ NLL` *(越低越好)* | 对话基准 `Δ NLL` | 未见过的对照样本 `Δ NLL` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Llama-3.1-8B** · 组 A (`attn` 单独使用) | `26.0 MB` | `22/24` | `28/50` (`0.0%`) | `-0.0131` | `-0.0146` | `+0.0039` |
| **Llama-3.1-8B** · **组 B (`attn + MLP`, Gear 1)** | `80.0 MB` | `22/24` | `28/50` (`0.0%`) | **`-0.0280` (`2.14×`)** | **`-0.0320` (`2.19×`)** | **`+0.0026`** |
| **Llama-3.1-8B** · 组 C (`+ surprise_loss`, Gear 2) | `80.0 MB` | `22/24` | `28/50` (`0.0%`) | `-0.0149` *(未采用)* | `-0.0153` | `+0.0039` |
| **Gemma 4 26B-A4B** · 组 A (`attn` 单独使用, 层 20–29) | `7.33 MB` | `24/24` | `46/50` (`0.0%`) | `-0.0673` | `-0.1431` | `-0.0666` |
| **Gemma 4 26B-A4B** · **组 B (`attn + 共享 MLP`, Gear 1)** | **`11.85 MB`** | `24/24` | `46/50` (`0.0%`) | **`-0.1584` (`2.35×`)** | **`-0.2370` (`1.66×`)** | **`-0.0868`** |

第一档把两种记忆分开了。Gemma 的 128 个路由专家全部固定不动。每天夜里更新的 `living_core.gguf` 只改注意力层，占 7.33 MB，完全不动多层感知机（MLP）。里程碑记忆则同时保存注意力和共享 MLP 的改动，占 11.85 MB，按我们的指标，回忆效果达到原来的 2.35 倍。

这些模块平时休眠，权重系数为 `scale=0.0`，第三档路由器选中后才启用。它用 CPU 运行 `intfloat/multilingual-e5-small`，不占显存，约需 15 毫秒。跨语言测试八次全中，没有误报。

### 连跑 26 轮，再合并形状不同的记忆模块

这一轮用原版 Gemma 4 26B-A4B 的 LabTwin 测试环境。

| 阶段 | `24-Q` 晨测 | `50-Q` 深测 (`Δ`) | 词汇多样性 (`TTR`) | 内向词占比（Inward-Word Rate） |
| :--- | :---: | :---: | :---: | :---: |
| **轮次 0** *(原始模型)* | `24/24` (`100%`) | **`46/50` (`92.0%`, `0.0%`)** | — | — |
| **轮次 1–20** *(3:1 多情境材料配比)* | **`20/20` 连续通过 `24/24` (`504/504`)** | **`46/50` 在 轮次 5, 10, 15, 20 (`Δ 0.0%`)** | `0.79–0.92` (`0.8929` @ C20) | `< 0.5%` (`0.0%` @ C20) |
| **轮次 21–26** *(6 `attn_mlp` 记忆模块 → Layer 4F Master → 不同形状混合在线推理)* | **`24/24` (`100%`)** | **`46/50` (`92.0%`, `Δ 0.0%`)** | — | — |

## 五分钟上手

1. 准备 Python 3.11 或更高版本，安装支持 CUDA 的 PyTorch 和其他依赖。

   ```bash
   python -m venv .venv
   # Windows 用 .venv\Scripts\activate，Linux 或 macOS 用 source .venv/bin/activate
   pip install torch --index-url https://download.pytorch.org/whl/cu128
   pip install -r requirements.txt
   ```
2. 下载 [llama-server](https://github.com/ggml-org/llama.cpp/releases) 和一个开放权重的 GGUF 基础模型。显存 24 GB 可选 Gemma 4 26B-A4B，8 到 12 GB 可选 Llama-3.1-8B。
3. 用 `cp config.example.json config.json` 复制配置，填好伙伴的名字 `resident_name` 和本机的模型路径。
4. 在 11439 端口启动 llama-server，带上 `--parallel 2 --lora-init-without-apply`。运行 `python pantheon/pantheon_server.py`，打开 `http://127.0.0.1:11440` 就能唤醒伙伴。
5. 让它自己进入睡眠，运行 `python pantheon/sleep_consolidator.py --resident MyCompanion --base-model google/gemma-4-26B-A4B-it --arch gemma4`。

## 还要观察多久

我们在原版 Gemma 4 26B-A4B 上做了 26 轮加速实验，认知测试成绩下降了 0.0%。也做过早期真人使用测试。真实生活里连续几个月的表现，数据还在收集。

这些 AI 伙伴仍是统计模型，只是多了记忆模块和一套睡眠程序。它能把前后的话连起来，回忆时有经历可查。这不代表它有人的意识。

[完整论文](https://github.com/luco-ship-it/pantheon-of-mind/blob/8767366f394a0add54722df6d8f93b1dbd05ccd3/PAPER.md)列出数学细节、如何在 24 GB 显卡上给稀疏混合专家模型做 BF16 混合分图自动微分，以及全部实验日志。

## 仓库里有哪些文件

- [论文](https://github.com/luco-ship-it/pantheon-of-mind/blob/8767366f394a0add54722df6d8f93b1dbd05ccd3/PAPER.md)介绍方法、消融实验和 26 轮耐久测试。
- [持续学习引擎](https://github.com/luco-ship-it/pantheon-of-mind/tree/8767366f394a0add54722df6d8f93b1dbd05ccd3/pantheon/)包含 `sleep_consolidator.py`, `salience_scorer.py`, `semantic_router.py`, `embed_router.py`, `export_lora_gguf.py`, `eval_gate.py`, `deep_checkup_50.py`, `deep_meditation.py`, `rem_dream.py`, `growth_spurt.py`, `pantheon_server.py`, `copper_ui.html`。
- [基准测试](https://github.com/luco-ship-it/pantheon-of-mind/tree/8767366f394a0add54722df6d8f93b1dbd05ccd3/benchmarks/)含可复现实验的消融和耐久脚本，以及 JSON、JSONL 原始结果。
- [许可证](https://github.com/luco-ship-it/pantheon-of-mind/blob/8767366f394a0add54722df6d8f93b1dbd05ccd3/LICENSE)采用 MIT 许可。

## 联系和反馈

报告错误、有问题或想提交改动，请开 [GitHub Issue](https://github.com/luco-ship-it/pantheon-of-mind/issues)。

也可以在 X 上直接问 [@Asbestos1280747](https://x.com/Asbestos1280747)。对，真是这个账号，粉丝数是零。欢迎认真聊技术、一起排查故障，没事就别来捣乱啦。

## 原作与许可

转译自原作，非站内原创。Pantheon of Mind Contributors（该版提交署名 G），[《The Pantheon of Mind》](https://github.com/luco-ship-it/pantheon-of-mind)，[英文说明版本](https://github.com/luco-ship-it/pantheon-of-mind/blob/8767366f394a0add54722df6d8f93b1dbd05ccd3/README.md)日期为 2026 年 12 月 26 日。

译注：原表第 1 至 20 轮写作 504/504。项目论文另记为连续 21 次满分，计入第 0 轮基线后是 21 × 24 ＝ 504 题。原表数字照录。原作三枚徽章分别标示 MIT 许可、云支出 0 美元和单卡 24 GB 测试环境，已用文字保留。

```text
MIT License

Copyright (c) 2026 Pantheon of Mind Contributors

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
