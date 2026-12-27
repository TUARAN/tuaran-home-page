---
title: 我的电脑跑得动这个大模型吗
category: topics
date: 2026-12-27
tags: [本地推理, 显存, 开源]
content_type: archive
summary: 把对话从四千个词元拉长到十二万八千个，模型没换，内存够用吗？
tldr: 同一台电脑，换个模型，或者只把对话窗口从 4K 拉到 128K，还能装得下吗？装得下，每秒又能生成多少个词元？
author: TUARAN
assistance: Codex
model: gpt-6.3-astra
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

同一台电脑，换个模型，或者只把对话窗口从 4K 拉到 128K，还能装得下吗？装得下，每秒又能生成多少个词元？

![显存、缓存与内存带宽估算工具](/research-media/2026-12-27-can-i-run-llm/og-banner.jpg)

Can I Run This LLM? 按硬件和模型的具体参数算这几笔账。它估算显存、GQA 和 DeepSeek MLA 的键值缓存（KV Cache），再用内存带宽估算每秒生成的词元数（tok/s）。可以把 60 个开放权重的大模型和 63 种显卡、苹果芯片 Mac 或 CPU 配对，每组还有 8 种 GGUF 量化方式可选。配套的本机检测工具没有额外依赖，提供英语、法语两种界面。

打开[交互对照表](https://can-i-run-llm.jybzer.workers.dev)就能在 4K 到 128K 之间切换，也有 [Hugging Face 镜像](https://huggingface.co/spaces/Jybze/can-i-run-this-llm)、[npm 包](https://www.npmjs.com/package/can-i-run-this-llm)和[每日同步记录](https://github.com/Jybzer/can-i-run-llm/actions/workflows/daily-update.yml)。

## 先看看自己的机器

不用预先安装这个工具。运行下面这条命令，一秒钟就能认出 NVIDIA、AMD、Intel 显卡，苹果芯片的统一内存，或系统的 CPU 和内存，给出可以直接用的 ollama 和 llama-cli 命令。

```bash
npx can-i-run-this-llm
```

想试试 32K 窗口配指定量化，看看同一个模型在自己机器上用各种量化会怎么样，或者买电脑前先模拟另一台 Mac，都可以。最后一条把结果输出成 JSON，方便脚本和持续集成读取。

```bash
# Custom quantization & 32K context window
npx can-i-run-this-llm --quant=Q5_K_M --context=32768

# Inspect a specific LLM across all quantizations on your machine
npx can-i-run-this-llm --model=qwen3-32b

# Simulate another GPU or Mac before buying
npx can-i-run-this-llm --gpu=mac-mini-m4-pro-48gb

# Machine-readable JSON output for scripts / CI
npx can-i-run-this-llm --json
```

## 为什么还要做一个计算器

拿参数量乘以每个参数的位数，再除以八，就能粗算权重占多少字节。可一碰到 32K 到 128K 的长对话、混合专家模型，或 Mac 上那块大家共用的内存，这样算就容易差得很远。工具从 Hugging Face 的原始 config.json 读取张量配置，再把操作系统和驱动的限制算进去。

**Mac 上有多少内存能给显卡用？** 统一内存还得留给系统。计算时按 macOS 默认的 Metal 锁定内存上限估算，约为统一内存的 72% 到 75%，另为系统预留至少 4.5 GB。如果提高上限就能避免模型换到 CPU，工具会列出对应的 `sudo sysctl iogpu.wired_limit_mb=...` 命令。

**对话变长，多出来的东西存在哪儿？** 模型会把前文算过的键和值留下来。计算器逐层算 GQA 和 MQA 的缓存，读取 `num_hidden_layers` 和 `num_key_value_heads`，普通多头注意力缺少后一项时用 `num_attention_heads`。多模态模型还要看 `text_config`。DeepSeek 的多头潜在注意力 MLA 则用 `kv_lora_rank + qk_rope_head_dim`。缓存精度可选 FP16、Q8_0、Q4_0，对应选项有 `-ctk/-ctv` 和 `OLLAMA_KV_CACHE_TYPE`。

**专家都要住下，每次要请几位出来？** Qwen3-30B-A3B、Mixtral 8x7B 和 DeepSeek-V3 这类混合专家模型，按全放在显存里来算，得给所有专家的权重留位置（`total_parameters_b`）。生成一个词元时，只读这一次用到的专家权重（`active_parameters_b`）。把这部分字节数除以内存带宽，得到读一遍要花的时间，取倒数就能估计每秒能出多少个词元。

**模型更新了怎么办？** 每天世界时 03:17，GitHub Actions 查询 Hugging Face Hub。遇到限制访问的仓库，会从公开镜像读取架构配置，无需令牌。接着运行五组验证和安全测试，在 Cloudflare 边缘网络重建 862 个静态页面，再通知 IndexNow。

## 直接看常见搭配的估算结果

- [Llama 3.1 8B Instruct 搭配 NVIDIA RTX 3060 12GB](https://can-i-run-llm.jybzer.workers.dev/run/llama-3-1-8b-instruct-on-rtx-3060-12gb)
- [Qwen3 32B 搭配 NVIDIA RTX 4090 24GB](https://can-i-run-llm.jybzer.workers.dev/run/qwen3-32b-on-rtx-4090-24gb)
- [Qwen3 30B-A3B (MoE) 搭配 Apple Mac Mini M4 16GB](https://can-i-run-llm.jybzer.workers.dev/run/qwen3-30b-a3b-on-mac-mini-m4-16gb)
- [Llama 3.3 70B Instruct 搭配 MacBook Pro M4 Max 64GB](https://can-i-run-llm.jybzer.workers.dev/run/llama-3-3-70b-instruct-on-macbook-pro-m4-max-64gb)
- [DeepSeek R1 Distill Qwen 32B 搭配 NVIDIA RTX 5090 32GB](https://can-i-run-llm.jybzer.workers.dev/run/deepseek-r1-distill-qwen-32b-on-rtx-5090-32gb)

## 项目里各部分怎么配合

- `data/hardware.json` 存着 63 份硬件配置，涵盖 NVIDIA RTX 50、40、30 系列，AMD Radeon、Intel Arc、工作站、苹果 M2/M3/M4、AMD Strix Halo，以及没有独显、装有 8、16 或 32 GB 内存的笔记本。
- `scripts/sync-models.ts` 从 Hugging Face 提取、转换和装载数据，处理 RFC 限流信息，遇到受限仓库会用公开镜像。
- `src/` 和 `public/_headers` 对应 Astro 7 和 Tailwind CSS v4 网站。862 个静态页面放在 Cloudflare Workers Static Assets 上，配有严格的 CSP、HSTS 和防跨站脚本设置。
- `cli/` 是独立的零依赖命令行包，通过 GitHub Actions 发布，带有 SLSA 加密签名的来源证明。

按顺序安装依赖、审计依赖（原作者记录为零漏洞）、同步模型到 data/models.json、把命令行程序编译到 cli/dist/，再检测本机。接下来严格检查网站和命令行的 TypeScript 类型，生成 dist/ 下的 862 个静态页面，跑数学、同步、界面、命令行、安全与链接五组测试，最后把 861 个网址即时提交给 Bing、DuckDuckGo 和 ChatGPT Search。

```bash
npm install
npm audit               # 0 vulnérabilité
npm run sync:models     # Synchronise data/models.json depuis Hugging Face
npm run build:cli       # Compile le CLI autonome dans cli/dist/
npm run cli             # Détecte votre GPU/Mac/CPU local
npm run typecheck       # Vérification TypeScript stricte (Web + CLI)
npm run build           # Génère les 862 pages statiques dans dist/
npm run test:all        # Exécute les 5 suites de tests (Math, Sync, UI, CLI, Sécurité & Liens)
npm run seo:indexnow    # Pousse instantanément les 861 URLs vers Bing, DuckDuckGo & ChatGPT Search
```

项目使用 MIT 许可。

## 来源

Jybzer，[《Can I Run This LLM?》](https://github.com/Jybzer/can-i-run-llm/blob/21b88fc675e2de503f2e79b152aa6cee5be6b34f/README.md)，2026 年 12 月 27 日（北京时间，所译版本）。转译自原作，非站内原创。性能与兼容性数据来自项目作者。

```text
MIT License

Copyright (c) 2026 Can I Run This LLM? (Jybzer)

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
