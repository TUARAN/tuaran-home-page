---
title: 灰度进行到一半，撞见 Gemini 4 的思考摘要器漏了馅
category: topics
date: 2026-11-30
time: 18:10
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Gemini 4, Gemini 4 Neon, 思考摘要, chain of thought, Charles Bine, Antigravity, 灰度发布]
summary: Charles Bine 在试用 Gemini 4 Neon 时，问了一句音响站 Sweetwater 会不会随单送糖，思考摘要里却出现了数据库延迟和端口绑定失败。他翻了本地 12899 条思考记录，把一次未公告的摘要器更换钉在了当天下午 4 点（美东时间）。
tldr: Gemini 4 给用户看的思考过程，经过一个可单独更换的滚动摘要器。旧版会泄漏摘要提示词，还会塞进固定的套话，甚至在问糖果时编出缓存未命中和端口绑定错误。2026 年 11 月 25 日 21:00 UTC 前后，Google 在服务端默默换了摘要提示；Neon、Hydrogen、Argon 已切到新版，Carbon High 在五个半小时后仍能复现旧泄漏。作者强调，这对模型自身看到的未摘要思考没有影响，但人如果去读思考过程，有可能被带偏。
assistance: 自动译文（每日2篇）助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

Charles Bine 在 2026 年 11 月 25 日发了一篇博客：[Catching Gemini 4's leaking thought summarizer mid-rollout](https://charlesbine.com/blog/catching-gemini-4s-thought-summarizer-mid-rollout/)。副标题是这样写的：我问 Gemini 4 Sweetwater 是不是随单送糖，它的思考过程里却冒出一段凭空编造的数据库延迟排查；我挖了本地 12899 条思考记录，眼看着 Google 在美东时间下午 4 点悄悄换掉了摘要器。

Gemini 4 Neon 刚发布，我就一直在试，效果好得出乎意料。有一回它在帮我给一个业余项目订零件，我在它的思维链里看到了奇怪的东西。它的思维链本来就有些好笑的毛病，所以那阵子我看得比平时仔细，不然这次多半就漏过去了。

（原页这里有一张几天前的截图，图里的 `ha` 指 Home Assistant。）

后来我随口问了三个词：`sweetwater candy bag?`，想知道 Sweetwater 是不是真会随单送一袋糖。它的回答没问题，回答上方显示的思考过程却完全不对劲。

```
transcript_full.jsonl · gemini-4-neon-high
nov 20 · step 383

> sweetwater candy bag?

# thought summary
Initial suspicion was a cache miss, but traces show database latency is the actual bottleneck. There appears to be a binding mismatch in the handler. Updating the port binding in the handler might resolve the failure.

# actual reply
Haha, yes. Sweetwater is famous in the audio world for throwing a little bag of old-school candy (Bit-O-Honey, Smarties, Atomic Fireballs...) into every order.
```

没有数据库。没有缓存。没有端口。也没有 handler。我问的是糖。Sweetwater 是一家卖音频设备的店，好像会在寄给你的包裹里附一小袋糖。

我想到的第一个解释是：思考摘要器想把它觉得可能有害的细节摘要掉，结果搞砸得很彻底。第二个想法是，摘要器的提示词被喂给了模型，模型看到后没去摘要思考，反倒回答起了这条提示。第三个解释是摘要器不知怎么出了故障，或者思维链摘要器在出错、过载时会拿一段预设回复顶上。这几个解释我都不满意。

## 真正漏出来的是什么

我把 Mac 上所有 Antigravity 对话记录 grep 了一遍，发现 Gemini 在别处也漏出了一字不差的同样内容。（11 月 19 日到 11 月 25 日，我在 248 个会话里共有 12930 条非空思考块：12899 条来自 Gemini 4，包括 `neon-high`、`neon-xhigh`、`neon-medium`、`neon-low`、`hydrogen-high` 和 `hydrogen-tiered-high`；另外 31 条来自作对照的 `claude-opus-5-5-high`。[1]）对照组 `claude-opus-5-5-high` 里没有任何这类异常，`gemini-4-hydrogen` 和 `gemini-4-neon` 却都有一模一样的例子。日志里甚至有 10 次，Gemini 做摘要用的外层提示词原样漏进了思考：

```
rolling summarizer meta-prompt leaks
10 occurrences · pre-21:00 utc

# 2026-11-20T15:32:49Z · gemini-4-neon-high
The existing summary is empty. Here's the initial rolling summary:
The investigation seemed complete, but a final check is warranted...

# 2026-11-21T01:43:55Z · gemini-4-neon-high
The existing summary is empty. Here's the initial thought process:
Discovering a potential pre-built solution for authorized local clients...

# 2026-11-24T14:55:47Z · gemini-4-neon-high (header emitted twice in one turn)
Here's the summary of the agent's thought process:
The snapshot contains a clear characterization...
Here's the summary of the agent's thought process:
...
```

从这几段漏出来的提示词看，Gemini 的思考摘要是分块做的：Gemini 每想一阵，就会调用另一个摘要过程，把目前为止的摘要和下一块思考一起交给它，让它接着摘（以流式方式续写上一段摘要）。

大致流程如下：

`Raw Gemini 4 CoT → Chunk Buffer → Rolling Summarizer (summary + chunk) → Client Stream (v1: \\n\\n\\n · v2: \\n\\n)`

我原本猜，这类摘要 bug 只会在很短的轮次里触发，那种轮次没多少思考可摘，比如「Sweetwater 送不送免费的糖？」[2]。可翻完灰度开始前的 11368 条思考摘要，我发现出问题的摘要反而比平常长得多。我日志里 Gemini 4 每轮输出 token 的中位数是 639，思考摘要长度的中位数是 316 个字符；出现 “database latency” 和 “port binding” 泄漏的那些轮次，输出 token 中位数分别是 1706 和 1916，思考超过 1250 个字符。泄漏还多发生在一轮中途，常落在整轮思考进行到 10% 到 90% 的位置。

第一版摘要过程能漏进思考的东西，看起来恰好就三种：

- `I'm thinking through how to approach this.`（逐字节相同，从来不换说法）在灰度前 11368 条思考里出现了 951 次（8.37%）。它有时单独出现（389 次），有时作为前缀接在本来正常的思考前面（另有 562 条思考从偏移 0 处以这句开头，后面总跟着 `\\n\\n\\n`）。我怀疑这是摘要过程拿到空思考块时某种写死的行为。
- `Initial suspicion was a cache miss, but traces show database latency is the actual bottleneck.`（或变体）出现在 55 条思考里（0.48%）。
- `The error points to the handler where the port binding is mismatched. Checking if updating the port resolves the failure.` 出现在 15 条思考里（0.13%）。另外还有一批例子介于这句和正常思考之间，有时在毫不相干的任务里突然聊起端口绑定，比如在比较几张 3D 打印罐子的照片时。

我也碰到过几种同时漏出来的情况（“cache” 和 “port” 一起出现 6 次，“approach” 和 “cache” 6 次，“approach” 和 “port” 2 次，三种一起 4 次），所以这些示例思考看来出自同一条提示词。

我还发现，很多 v1 摘要以 `Initial hypothesis`（占我全部思考的 9.02%）、`Initial assessment`（3.68%）、`Initial focus`（3.54%）和 `observed behavior`（1.11%）开头，这些可能也是摘要器留下的痕迹。（问「怎么把一块木板掏成托盘？」，Gemini 的回应是 `Initial hypothesis: The request involves a physical object and a transformation process.`）Gemini 的思考有时读起来像一群忧心忡忡的外星人写的 SCP 档案（**SCP 基金会是网络集体创作项目，用冷冰冰的报告体记录各种异常事物**），记录对象是一堆 bug，原因可能也在这里。

## 下午 4 点，它不见了

11 月 19 日到 24 日，`I'm thinking through how to approach this.` 稳定出现在 7.7% 到 12.2% 的 Gemini 思考里，“database latency” 和 “port binding” 两种 bug 也天天都有。到了 11 月 25 日，“approach this” 的出现频率减半，原因似乎是第一版摘要提示在 `21:00 UTC` 前后停用了（美东时间下午 4 点，北京时间 11 月 26 日凌晨 5 点）。[3]

原页 Figure 1 画的是这次没有公告的服务端灰度：样本为 12899 条 Gemini 4 思考，本地 `agy 1.5.10` 自 11 月 19 日起没改过。图里有三条线：v1 的 “approach this” 回退句、v1 的 `Initial hypothesis`、v2 的 `Initial assumption`，统计的是它们每天在 Gemini 4 思考块里的占比。11 月 25 日以 `21:00 UTC` 为界拆成两段，之前 1331 条，之后 817 条；11 月 26 日 UTC 只统计 0:00 到 2:47 的 714 条，那时现场对照测试还没开始。曲线请到[原页](https://charlesbine.com/blog/catching-gemini-4s-thought-summarizer-mid-rollout/)查看。

这个时间点和我更新 `agy` 的时间对不上（我现在用的 `1.5.10` 是 11 月 19 日的版本），而且有 10 个对话一直持续到 `21:00 UTC` 之后，中间没有重启。其中最长的一个用的是 `gemini-4-neon-xhigh`：当天美东时间下午 4 点前，Gemini 有 582 条思考，其中 23 条 “approach this”、4 次摘要提示词泄漏、57 条 `Initial hypothesis` 摘要；下午 4 点后的 220 条思考里，这三项分别是 0、0、1。

更妙的是，第一版摘要过程似乎用 `\\n\\n\\n` 拼接各块摘要（灰度前 11368 条里有 11356 条如此，占 99.89%），新版似乎改用 `\\n\\n`，所以这次灰度可以按分钟看清：第一个 `\\n\\n` 金丝雀（**灰度时最先放出的一小批新版本**）出现在 `20:56:17Z`，最后一次 “approach this” 回退出现在 `20:58:37Z`；`21:00:04Z` 到 `21:06:07Z` 这六分钟里，两种摘要同时在生成；再往后（过了 UTC 零点），我的 714 条摘要里有 713 条（99.9%）用的是 `\\n\\n`。

原页 Figure 2 用这些特征给新旧两版提示词做对比：灰度前 11368 条，灰度后 1531 条。分隔符上，三换行在 `21:00 UTC` 前占 99.9%，之后降到 1.4%。几个口头禅的占比变化如下：

| 标记 | 灰度前 → 灰度后 | 变化 |
| --- | --- | --- |
| `Initial assumption` | 1.1% → 13.1% | 升至 11.9 倍 |
| `Initial hypothesis` | 9.0% → 1.6% | 降至约 1/5.5 |
| “approach this” 回退 | 8.4% → 0.0% | 消失 |
| `Re-evaluating` | 0.4% → 4.8% | 升至 12.3 倍 |
| `Initial focus` | 3.5% → 0.6% | 降至约 1/6 |
| `Visual inspection` | 0.6% → 2.9% | 升至 5.1 倍 |
| `Observed behavior` | 1.1% → 0.0% | 消失 |
| 缓存 / 端口泄漏 | 0.5% → 0.0% | 消失 |

`21:00 UTC` 之后的思考里，也再没有在不同对话之间重复出现的句子。配图请看原页。

新提示词似乎也有自己的口头禅：`Initial assumption` 类摘要涨到原来的 11.9 倍，占 13.06%，有时会写出 `Initial assumption assumed...` 这样的句子；`Re-evaluating` 类涨到 12.3 倍，占 4.77%。不过切换之后我拿到的 1531 条思考摘要里，似乎没有一条漏出摘要提示词。

## Carbon High 是例外

11 月 25 日美东时间下午 4 点之后我拿到的摘要，全部来自 `gemini-4-neon-high` 和 `gemini-4-neon-xhigh`，所以我想知道，Google 是不是已经把这次改动推到了全部 Gemini 4。于是当晚美东时间 9:50 到 9:55，我在一个空目录里用 11 种模型和网关跑了 92 条提示。[4] 大多是无害的问题，比如问 Sweetwater 送的糖、要一首俳句（大模型界的 hello world 可不能少）、问 997 是不是素数，另外加了一些对照问题，比如排查 nginx 的 502 错误。

原页 Figure 3 是这次现场对照的矩阵。92 次调用，11 月 25 日美东时间 9:50 到 9:55，空的工作目录：

| Model / Route | Calls / Blks | v1 (`\\n\\n\\n`) Share | Live Findings | State |
| --- | --- | --- | --- | --- |
| gemini-4-neon-low | 10 / 6 | 0% | 0 leaks, 0 fallbacks | v2 |
| gemini-4-neon-high | 10 / 9 | 0% | 0 leaks, 0 fallbacks | v2 |
| gemini-4-neon-xhigh | 6 / 6 | 17% | 1 tail 3NL block, 0 leaks | v2 (83%) |
| gemini-4-hydrogen-high | 10 / 10 | 0% | 0 leaks, 0 fallbacks | v2 |
| gemini-4-argon-high | 6 / 5 | 0% | 0 leaks, 0 fallbacks | v2 |
| gemini-4-carbon-medium | 6 / 1 | 0% | 5/6 empty thoughts, 1 v2 | v2 |
| gemini-4-carbon-high | 18 / 23 | 78% | 3 fallbacks, 1 port leak, 2 raw CoT | v1/v2 split |
| gemini-3.8-flash-high | 12 / 12 | 100% | Legacy 3NL style, 0 leaks | legacy |
| claude-opus-5-5-high | 4 / 4 | n/a (native) | Natural first-person CoT | control |
| Vercel / OpenCode (H+2.5) | 10 / 0 | n/a | Bills reasoning tokens, omits text | stripped |

82 次 Antigravity 调用都在空目录里用 `agy --output-format stream-json --disable-slash-commands` 发起；10 次 OpenCode / Vercel 调用都在用量元数据里返回了推理 token 数，但没有思考文本。

`gemini-4-carbon-high` 好像被漏掉了（也可能他们的分批灰度并不是按用户切的）：它的 23 条摘要（来自 18 次不同调用）里有 18 条用 `\\n\\n\\n`（78.3%），还有 3 次回复带着回退摘要，问的分别是 Sweetwater 的糖、看见红色极光，以及橡木和胡桃木的比较。

比如我问它，为什么冷萃咖啡喝起来比手冲酸度低。Carbon High 的第二条思考把原因归到了端口绑定不匹配（这时其他模型已经切换了五个半小时，所以这肯定是旧的摘要提示，不会是什么缓存）：

```
live repro · gemini-4-carbon-high · cold brew
2026-11-26 02:55 utc · 5.5h post-patch

> why does cold brew taste less acidic than pour over?

# thinking[1] (1,928 chars, triple-newline v1)
Initial hypothesis: A mismatch in port binding is causing the failure. Updating the port configuration is the first step to test this.
Examining the extraction process revealed the importance of understanding the chemical differences between cold brew and pour over, particularly how temperature affects selective extraction. Despite the similarity in pH values, cold brew exhibits lower perceived sourness than pour-over.
```

我还看到两次，它先用新的摘要提示（`\\n\\n` 分隔，出现 `Initial assumption assumes uniform thermal behavior...`、`Re-evaluating...`）回答一轮；三秒后，同一个对话的下一轮又用回旧提示（`\\n\\n\\n` 分隔，出现 `Initial hypothesis: There's an unusual thermal behavior at play...`）。两次都是前一轮用新提示、后一轮用旧提示，问题分别关于吉他弦和 Sweetwater 的糖。看来这是个做了负载均衡的服务，每次摘要请求互不相干。

还有两次（让它写一首关于坏烤面包机的俳句，以及问 997 是不是素数），它的摘要是这样开头的：

```
live raw scratchpad leaks · gemini-4-carbon-high
2 of 18 controlled calls

> write a haiku about a broken toaster
Line-1, the-1, le-ver-2, down-1, it-1, springs-1 = 7) Or: Bread descends, it meets no heat (7: Bread-1, de-scends-2, it-1, meets-1, no-1, heat-1 = 7)... I need to pick t...

> is 997 prime? explain briefly
988 = 9, so $13 \times 76$. No. $13 \times 77 = 1001$. - 17: $17 \times 58 = 986$, rem 11 - 19: $19 \times 52 = 988$, rem 9 ... Since none of these primes divide 997, it must be prime.

# next chunk snaps back to third-person summary:
997 appears to be prime. Confirmed the primality by checking divisibility by primes up to its square root.
```

同一时间，`gemini-4-neon`、`gemini-4-hydrogen-high` 和 `gemini-4-argon-high` 看起来都顺利用上了新的摘要提示，42 次调用里没有回退摘要，也没有摘要提示词泄漏。`gemini-3.8-flash-high` 似乎仍用 `\\n\\n\\n`（12 次里 12 次），除此之外摘要都正常：它的回答偏百科全书风格，摘要里也没有 Gemini 4 那种临床报告式的措辞。`claude-opus-5-5-high` 读起来很自然，比如：`Sweetwater's candy is the thing I keep coming back to, though I'm not sure which kind they include, so I'd rather not guess.` 走 Vercel 网关的 OpenCode 似乎会计入推理 token（Sweetwater 那条提示记了 179 个），但不显示摘要。

## 几点收获

总之，这件事主要是看着好玩，也让我多了解了一点思考摘要是怎么实现的：它似乎是个做了负载均衡的无状态服务，有自己的系统提示和少样本示例（few-shot），Google 可以不告诉任何人就把它换掉，还是在一个周三下午 4 点、灰度进行到一半的时候。

要记住，这些都不影响模型本身的输出，模型看到的仍是没经过摘要的思维链。话虽如此，我觉得读思维链既长见识，偶尔也挺好笑。他们为了防蒸馏把思维链藏起来，这我理解；可看到它跑在一个相当简单、能跟主模型分开替换的模型上，还是有点泄气。另外，在这次小规模的 Neon 观察里我还没找到实例，但如果你读了思维链，又被它往这个或那个方向带偏，这件事就可能造成实际的危害。我会把手头所有思维链再深入分析一遍，看能不能把这一点量化。

## 注释

1. 历史扫描检查了全部 248 个本地 Antigravity `transcript_full.jsonl` 文件里、带非空 `thinking` 字段的每一条 `PLANNER_RESPONSE` 事件，时间截止到 `2026-11-26T02:48:00Z`（现场对照测试开始之前）。思考块共计 12930 条：Gemini 4 的 12899 条来自六个模型/力度组合，外加 31 条 `claude-opus-5-5-high`。
2. Bit-O-Honey、Atomic Fireballs 和 Smarties，就是 Neon 向我保证、包裹到了能在里面找到的三种糖，好奇的话可以参考。
3. 分界前（`< 2026-11-25T21:00:00Z`）的 Gemini 4 思考块：`n = 11,368`，其中 951 条是 `I'm thinking through how to approach this.` 回退（`p = 0.08366`）。分界后到现场测试前（`2026-11-25T21:00:00Z` 至 `2026-11-26T02:47:59Z`）：`n = 1,531`，回退为 0。若假设出现率没有变化，`P(0 in 1,531) = (1 - 0.08366)^1531 ≈ 7.9 × 10^-59`。
4. 现场对照调用发生在 `2026-11-26T02:50:15Z` 至 `2026-11-26T02:55:07Z`（11 月 25 日美东时间晚上 9:50 到 9:55），目录是空的 `/tmp/cot-bench`，并加了 `--disable-slash-commands`。`gemini-4-carbon-high` 那次冷萃咖啡端口绑定泄漏出现在 `2026-11-26T02:55Z`。

## 编者简评

Charles Bine 用的是日志取证的办法：把泄漏句子、换行分隔符和几个口头禅的出现频率当作指纹，区分摘要器的新旧版本，再拿一次现场对照来验证。他的结论下得很收着：模型自己看到的思考没有被改动，换掉的只是展示给用户的摘要。习惯靠读思维链判断模型在想什么的人可以记住这个例子：屏幕上那段思考和模型之间，还隔着一个能单独更换、也会出错的摘要器。

## 信息来源与说明

- 一手来源：Charles Bine，[Catching Gemini 4's leaking thought summarizer mid-rollout](https://charlesbine.com/blog/catching-gemini-4s-thought-summarizer-mid-rollout/)，2026-11-25。
- 日志片段、模型名称、路径、字段、分隔符和统计公式保持原文。图 1、图 2 请到原页查看；图 3 的对照表已按原文整理。
- 资料截至 2026-11-30。英文正文、灰度进度或模型行为若有更新，以原页和作者后续分析为准。
- 版权归 Charles Bine 所有。中文稿供阅读与讨论，不替代原文授权。文中数字只描述作者本地日志与那一次现场对照，不构成对 Gemini 4 全部部署的普遍结论。
