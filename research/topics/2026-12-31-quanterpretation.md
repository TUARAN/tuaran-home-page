---
title: 用自己的问题挑选本地模型
category: topics
date: 2026-12-31
tags: [本地推理, 模型评测, 开源]
summary: 把日常工作写成测试题，在自己的电脑上比较模型每分钟答对多少题、要占多少内存。
tldr: 把日常工作写成测试题，在自己的电脑上比较模型每分钟答对多少题、要占多少内存。
topic_type: tech
content_type: archive
author: TUARAN
assistance: Codex
review_ready: false
ad_eligible: false
pv: 0
---

你平常交给大语言模型做的那些事，换到自己的电脑上跑，到底哪个本地模型、哪一种量化规格效果最好？把常问的问题写进 YAML 文件，Quanterpretation 就能用这些题考一考跑在 Ollama 或 llama.cpp 上的模型，记录回答质量、运行速度和内存用量。

![在终端创建测试集、测试两个模型，再从报告里找出表现最好的一个](/research-media/2026-12-31-quanterpretation/demo.gif)

*这段演示录自一台配有 16 GB 内存的 M2 Pro 电脑。实际测试用了两分钟，画面加速播放。*

## 为什么做这个工具

> 模型有哪些，各自擅长什么，这些资料散得到处都是。……我实在没办法把它们挨个试一遍。
>
> [Hacker News，2026 年 9 月](https://news.ycombinator.com/item?id=49751471)

> 要是有个更好的指标就好了，比如看每秒能发挥多少智能。这样就没法靠给模型做量化，或者为了跑快一点把计算做得稍微不准一些，来把分数刷高。
>
> [Hacker News，2026 年 12 月](https://news.ycombinator.com/item?id=50957359)

公开排行榜用的是别人出的题，电脑通常也是别人的。测速工具又不管答案对不对。把模型量化得更小，速度快了，内存也省了，可它还能把你的活儿干好吗？这个工具拿你自己的题，同时测速度和答题质量，算出每分钟能答对多少题。一个模型光靠抢答，答错再快也赢不了。

## 先跑一次

先让 [Ollama](https://ollama.com) 跑起来（也可以用 [llama.cpp](https://github.com/manojmannava10/quanterpretation#using-llamacpp)），再准备好 [uv](https://docs.astral.sh/uv/)。我们在 macOS 上开发和测试了这个工具。在 Linux 上只跑过单元测试，Windows 还没试过。

```sh
uv tool install quanterpretation         # or: pipx install quanterpretation

ollama pull llama3.2:3b-instruct-q4_K_M
ollama pull llama3.2:3b-instruct-q8_0

quanterpretation init                    # copies starter.yaml into this folder
quanterpretation run starter.yaml --all  # tests every model you have
quanterpretation report --open           # see the latest run in your browser
```

结果保存在当前目录的 SQLite 数据库 `./quanterpretation.db` 里，想换地方可以用 `--db` 指定。再跑同一套题时，已经做完的部分会沿用上次的结果。要从头重测，加上 `--no-cache`。

> 警告：`python_tests` 会在你的电脑上执行模型写的代码。虽然程序用了临时文件夹、`python -I` 和超时限制，这些措施并不能提供安全沙箱。代码运行时拥有你的用户权限。

## 有哪些现成的题

| 命令 | 模型要完成的任务 |
|---|---|
| `quanterpretation init` | 入门测试集有十五道简短的通用题，每题只考一件事，适合照着改写 |
| `quanterpretation init developer` | 修程序错误，写代码和数据库查询，读日志和文档，给问题分类，写提交说明 |
| `quanterpretation init support` | 读邮件，给工单分类，按规定处理退款，查帮助页面回答问题，写回信 |
| `quanterpretation init office` | 整理会议记录、日程、报销和员工手册，写短消息和小脚本 |
| `quanterpretation init analyst` | 写数据库查询和处理数据的小函数，读表，做统计，给报告写几句话 |

每个职业的测试集用八九道题考同样的十二种能力。有的考信息提取、分类、按指定结构输出、读文档回答问题，有的考推理、数学、编程、写作、遵守指令和语言能力。还有两项考诚实和识破陷阱，材料里找不到就得说找不到，材料里暗藏的命令也得懂得忽略。每份答案要检查好几项，所以很快就能拿到约四十项结果。在 M2 Pro 上，三十亿参数的模型跑一套约需十五到三十秒，一百二十亿参数的约需一到两分钟。

`init` 会往你的文件夹里复制一份 YAML 文件，供你运行和修改。你改过的文件它绝不会覆盖。检查项有难有易，能把能力不同的模型区分开。拿四套职业题的总成绩做个参照，Llama 3.2 3B 的 q4 版通过了 52% 的检查，q8 版通过了 53%。Llama 3.1 8B 通过了 70%，Qwen 3 8B 通过了 76%，Gemma 3 12B 通过了 82%。

像 Qwen 3 这样会先思考的模型就慢多了，在这里每套要跑四到九分钟。要是用完 `max_tokens` 规定的额度还没想完，模型就交不出答案，汇总里会提醒你。这时把上限调高，同时调大 `num_ctx` 和 `timeout_s`。想知道多想一会儿有什么好处，可以照原样跑一遍，再加上 `--no-think` 关掉思考跑一遍。要是模型照想不误，汇总里也会注明。

这些成绩只说明模型做我们出的题表现如何。每种能力才查两到七项，分数只能给个提示。想知道它做你的工作到底行不行，最好换上你平时真会用到的提示词。`starter.yaml` 开头的注释里介绍了各种检查方法。

### 怎样给一份答案打好几项分

把 `check` 换成 `checks`。每项检查各算一分，记在它所属的能力类别里。

```yaml
- id: refund-email
  prompt: |
    Reply with 2 lines, "Queue: <billing or delivery>" and "Refund: $<amount>". ...
  checks:
    - name: queue
      category: classification
      check: {type: regex, pattern: 'Queue: billing'}
    - name: refund
      category: math
      check: {type: regex, pattern: 'Refund: \$42\b'}
```

`llm_judge` 不能和其他检查项放在一起，要给它单独出一道题。

## 请另一个模型来评卷

有些题的答案可以有很多种写法，比如写摘要。这时可以用 `llm_judge`，请另一个模型对照你给的评分标准，判断答案是否合格。

```yaml
check:
  type: llm_judge
  judge_model: qwen3:14b
  rubric: Pass if the summary mentions the Friday deadline and the budget cut.
```

尽量让你电脑带得动的最强模型来评卷，最好挑一个没参加这场考试的。评卷也会出错。我们做过一次小测试，一个三十亿参数的模型在十三次判分中错了两三次。报告会标出哪些题由模型评分，记得读一读判分理由。凡是能用明确规则核对的地方，尽量用规则。整轮测试跑完才开始评卷，所以计时不受影响。

## 报告里能看到什么

![质量与速度](/research-media/2026-12-31-quanterpretation/speed.png)

![排行榜](/research-media/2026-12-31-quanterpretation/leader.png)

![各项能力的通过率](/research-media/2026-12-31-quanterpretation/skills.png)

[查看原版完整报告图](https://github.com/manojmannava10/quanterpretation/blob/14ce1aaed0d95dc6cc57c53123135d88a5991c76/docs/report.png)

执行 `quanterpretation report` 会生成一份 `report.html`。打开文件就能离线查看质量和速度的关系图、可以重新排序的排行榜、各类检查的通过率，还能逐条读到模型的答案和通过或没通过的原因。结果时好时坏的题也会列出来。这一份文件还直接回答三个问题。

- **给定这么多内存，我该用哪个模型？** 在页面上填入内存上限，或在命令里加上 `--max-memory 8`，终端里也能看到结果。装得下的模型里，谁答得最准就选谁。准确率相同，速度快的胜出。
- **把量化规格再降一档，我会损失什么？** 同一个模型只要测过两种或更多量化规格，就能看出小版本省了多少内存和时间。原来能过、现在过不了的检查，以及原来过不了、现在能过的检查，都会逐项列明。
- **差距确实存在，还是碰巧如此？** 要是更快或更小的模型成绩差不多，报告会指出来。要是差距有可能出于偶然，它会提醒你多做些测试才好下结论。执行 `run` 时也会打印这些信息。

```sh
quanterpretation report                         # latest run
quanterpretation report RUN_ID --out other.html # an older run (`run` prints its id)
```

文件里有模型的完整回答、你给测试起的名字和电脑的硬件配置，分享前先检查一遍。

## 把两次测试放在一起看

```sh
quanterpretation compare RUN_A RUN_B                    # e.g. before and after an update
quanterpretation compare RUN_A RUN_B --db-b laptop.db   # RUN_B came from another machine
```

每个模型的通过率、速度和内存占用有什么变化，哪些检查这次过了、哪些没过，都能看出来。模型按名称配对，只比较两次都出现过的模型和题目。

## 使用 llama.cpp

每个模型各启动一个 `llama-server`，再把各自的地址传给测试程序。

```sh
llama-server -m model-q4_K_M.gguf --port 8080 -c 8192
llama-server -m model-q8_0.gguf   --port 8081 -c 8192

quanterpretation run starter.yaml --all --backend llamacpp \
  --url http://localhost:8080,http://localhost:8081
```

- 测试期间，各台服务器上的模型都会留在内存里。要是一起装不下，就一次测一个。
- llama.cpp 不报告内存用量，工具会根据模型文件估算，把权重、服务器设定的上下文长度（`-c`）对应的键值缓存和工作空间加起来。终端用 `~` 标记估算值，报告里写作 estimate。要是服务器在另一台电脑上，工具就读不到文件内容，只显示文件大小（file size），上下文还会额外占用内存。
- `--no-think` 会给聊天模板发送 `enable_thinking: false`。有些模型不理会这个设置，遇到这种情况可以在启动服务器时加上 `--reasoning-budget 0`。
- 要用 `compare` 跟在 Ollama 上跑的结果比较，启动服务器时用 `--alias NAME` 指定同一个模型名。

## 模型要占多少内存

```sh
quanterpretation estimate model-q4_K_M.gguf          # a GGUF file
quanterpretation estimate llama3.1:8b --context 8192 # or an Ollama model
```

工具会读取模型文件，列出上下文长度不同时 llama.cpp 需要多少内存。除了权重和工作空间，还有键值缓存，也就是模型用来记住对话的那部分，谈得越长，缓存越大。整个过程无需加载模型，马上就能看到结果。权重和键值缓存的数据直接来自文件，和服务器自己的数字一致。工作空间只按经验粗估，所以总量可能相差几个百分点。这里假定服务器沿用默认设置，开四个槽位（`--slots`），缓存采用 f16 格式。

## 汇总表怎么读

| 列名 | 含义 |
|---|---|
| ★ | 位于帕累托前沿，没有其他模型在速度和通过率两方面都能赶上它并且至少一项胜过它 |
| Correct/min | 每分钟答对的题数，先用六十除以平均每题耗时的秒数，再乘以通过率 |
| TTFT | 等到第一个词元出现的时间。对思考型模型来说，这一刻才开始思考。报告还列出它想了多久 |
| Time | 从头到尾答完一题所用秒数的中位数，包括思考时间 |
| Mem | 加载模型后占用的内存，使用 llama.cpp 时波浪号表示估算值 |

## 开发

```sh
uv sync                    # install dependencies
uv run pytest              # unit tests, Ollama mocked with respx
uv run pytest -m ollama    # optional live test against a running Ollama
uv run ruff check . && uv run ruff format --check .
```

完整规格见 `CONTEXT.md`，与其他工具的比较见 `COMPETITORS.md`。

发布时，先用 `uv version X.Y.Z` 设置版本号，推送后再到 GitHub 发布带 `vX.Y.Z` 标签的版本。这样就会触发测试、构建和上传到 PyPI 的流程（`.github/workflows/publish.yml`）。

## 许可

项目采用 [MIT 许可](https://github.com/manojmannava10/quanterpretation/blob/main/LICENSE)。报告包含的 [Plotly.js](https://github.com/plotly/plotly.js) 也采用 MIT 许可。

## 原文与许可

转译自原作，非站内原创。

Manoj Mannava（版权署名），[Quanterpretation](https://github.com/manojmannava10/quanterpretation/blob/14ce1aaed0d95dc6cc57c53123135d88a5991c76/README.md)，所译版本提交日期 2026-12-30（UTC）。[项目原链](https://github.com/manojmannava10/quanterpretation)。

```text
MIT License

Copyright (c) 2026 Manoj Mannava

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
