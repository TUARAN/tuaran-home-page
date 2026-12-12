---
title: 智能体看得见网页吗？MDBench v2 发布
category: topics
date: 2026-12-12
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Expand, MDBench v2, 网页抓取, Markdown, 智能体, 视觉模型, 基准测试, Firecrawl]
summary: Expand 发布开源基准 MDBench v2，覆盖 1,000 个互不重复的域名，衡量网页转 Markdown 的抓取接口和网页智能体在真实网页上丢失关键信息的频率。全部 1,000 个域名上，读整页截图的 Gemini 4 Hydrogen 以 72.8% 领先；在 846 个非图片页面上，Expand Full 以 69.7% 略高于截图方案的 69.3%。文章还分析了像素与结构化数据各自占优的失败类型、换更强模型能否弥补残缺的 Markdown、基准的构建方式、成本与延迟，以及三个开放问题。
tldr: TradingView 定价页的反例里，灰色叉号在转成 Markdown 后消失，14 个系统中有 9 个把不包含「Chart data export」的 Essential 当成了最低价方案。13 个系统在全部 1,000 个域名上测试，另有 Codex CLI 在 161 页的 Public Dev 样本上测试；答案分为有依据的正确、明确未答、自信地答错和抓取错误四类。截图方案在纯图片（92.2%）和二维空间表格（94.3%）上占优，在隐藏 JSON 上只有 2.0%，Expand Full 在隐藏 JSON 上为 73.0%。在 100 页分层样本上，用最强推理模型读 Firecrawl v2 的输出，最多只从 41.0% 提到 42.0%。Expand Full 每 1,000 个有依据的页面有效成本为 12.67 美元，中位延迟 4.72 秒。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

几乎所有 AI 智能体读网页的方式都一样：下载 HTML，把它压平成 Markdown，再把剩下的内容交给语言模型。

这对博客文章和新闻报道效果很好。到了真实的网页上，它会悄悄失效，因为关键事实可能藏在没有标签的图标、视觉化的表格、JavaScript 状态、隐藏的 JSON，或者做成图片的图表里。以 [TradingView 的定价页](https://www.tradingview.com/pricing/)为例，问一个简单的问题：

> 带有「Chart data export」功能的 TradingView 套餐里，价格最低的是哪一个？

答案是 Plus（按年付费，每月 29.95 美元）。每张套餐卡片列出的功能标签完全相同，Essential（按年付费，每月 12.95 美元，或每年 155 美元）上用一个灰色叉号标出不包含的项目。把这个页面压平成 Markdown 后，叉号就消失了，被排除的一行变成了普通的列表项。ChatGPT 选了 Essential。Codex、Firecrawl v2、context.dev、Parallel、Perplexity、Exa、Jina 和 Playwright 也都选了 Essential。下载下来的每个字都还在，可 14 个系统里有 9 个凭空给它加了一个并不存在的功能。

![TradingView Essential（每月 12.95 美元）与 Plus（每月 29.95 美元）套餐卡片特写：Essential 的 Chart data export 旁是暗色叉号，Plus 旁是白色对勾](/research-media/2026-12-12-expand-mdbench-v2/tradingview-essential-plus.webp)

✕ Essential：不包含 · ✓ Plus：包含（[tradingview.com/pricing](https://www.tradingview.com/pricing/)）

普通 Markdown：

```
## Essential ($12.95/mo)
- Custom range bars
- Bar replay
- Intraday price-based charts
- Spread charts
- Chart data export
- Predefined second intervals
```

带 Chart data export 的最低价套餐？Essential（每月 12.95 美元）列出了 Chart data export。叉号丢了，于是自信地答错。

Expand Markdown：

```
## Essential ($12.95/mo)
✓ Custom range bars
✓ Bar replay
× Intraday price-based charts
× Spread charts
× Chart data export
× Predefined second intervals
```

带 Chart data export 的最低价套餐？Plus（每月 29.95 美元）。Essential 显示 ×。Iris 保留了 × 和 ✓。

照着这个推荐买 20 个按年付费的 Essential 席位，大约会白白花掉 3,100 美元，买到的授权根本导不出团队当初想要的数据。再想象一下，同样的无声丢失发生在比较供应商档位的采购智能体里、读取保障范围矩阵的合规检查里，或者提取费率表的财务流程里。因为 Markdown 读起来很干净，智能体根本不知道自己该再看一眼。

这就是聊天演示和真正的软件之间的差距，用 [TypeSafe AI](https://typesafe.ai) 的话说，是「prod, not god」。为了衡量这种情况在真实网页上出现得多频繁，我们做了 **MDBench v2**，一个包含 **1,000 个互不重复域名**的开源基准，地址是 [github.com/expandai/mdbench](https://github.com/expandai/mdbench)。200 页的 Public Dev 划分、清单和评估器以明文发布；800 个 Held-Out 页面和全部 1,000 份逐页记录用 canary 加密发布，并附上公开的解密密钥，这样既能挡住预训练爬虫，任何研究者又都能核验每一个分数。

先做个简短的披露。在 Expand，我们针对这些失败模式做了两个 System One 模型：[Iris](https://expand.ai/blog/announcing-expand-fetch#iris) 读取渲染后的页面，写出智能体看到的 Markdown；[X-Ray](https://expand.ai/blog/announcing-expand-fetch#x-ray) 收集隐藏的页面数据和网络数据，并在同一份文档里以 `## Expand State JSON` 为标题，把它们追加到围栏 `json` 代码块中。我们在这里的目标，是画出整个行业仍然会出错的地方，Expand Fetch 也包括在内。

| MDBench v2 概览 | 数值 | 说明 |
| --- | --- | --- |
| 互不重复的域名 | 1,000 | 每个站点 1 页，没有重复 |
| 失败模式 | 8 | 分布在 4 条不同的网页赛道上 |
| 测试的系统 | 14 | 抓取 API、智能体与视觉 |
| 评判错误 | 0 | 11,000 次 Hydrogen 评估，0 个错误 |

## 核心数字

我们让 13 个系统跑完了全部 1,000 个域名（在支持的情况下绕过缓存实时抓取，Parallel 的 API 最低设为 600 秒，Vision 使用存档的 PNG），另外让 Codex CLI 跑了 161 页的 Public Dev 样本。每个答案都按四种方式评分：**有依据的正确**、**明确未答**（弃答）、**自信地答错**和**抓取错误**。同一个模型 **Gemini 4 Hydrogen** 读取每个文本抓取器的输出和每张截图 PNG（原生网页智能体使用各自内置的模型），**GPT-6.1 Terra** 评判每一个回答，评判错误为 0。

### 全部 1,000 个互不重复的域名（含 154 个只存在于像素中的图片）

| 系统 | 设置 | 有依据的正确（越高越好） | 弃答 | 自信地答错（越低越好） |
| --- | --- | --- | --- | --- |
| Vision on Screenshot | Gemini 4 Hydrogen PNG | 72.8% | 26.3% | 0.9% |
| Expand Full（我们的） | Iris + State JSON（/v1/fetch） | 59.9% | 37.0% | 2.9% |
| Expand MD only | Iris 消融 | 50.2% | 47.2% | 2.4% |
| ChatGPT Native Web | gpt-6-luna | 45.3% | 46.6% | 8.0% |
| Firecrawl v2 | maxAge = 0（纯 v2） | 40.8% | 56.3% | 2.2% |
| context.dev | maxAgeMs = 0 | 37.8% | 59.6% | 2.3% |
| Playwright + MD | 筛选基线 | 33.6% | 60.7% | 0.8% |
| Parallel Extract | max_age_seconds = 600 | 32.2% | 64.7% | 2.7% |
| Claude Code WebFetch | haiku-4.5 | 31.8% | 59.7% | 8.3% |
| Perplexity Context | max_age_seconds = 0 | 31.5% | 62.0% | 3.0% |
| Jina Reader | r.jina.ai | 29.6% | 67.2% | 2.0% |
| Exa /contents | maxAgeHours = 0 · full | 27.0% | 66.9% | 2.6% |
| curl + Trafilatura | 静态 HTML | 13.2% | 71.7% | 0.7% |
| Codex CLI | Dev 划分 · n = 161 | 49.7% | 46.0% | 4.3% |

答案如何评分：Gemini 4 Hydrogen 只根据每个系统的输出作答（Vision 则读取存档的 PNG）。GPT-6.1 Terra 对照最多 48k 个字符的抓取内容评判每个答案（评判错误为 0）。有依据的正确要求答案既给出正确的值，又能在抓取到的内容里找到可核验的依据。

如何理解两种划分：切换到 846 个非图片页面的标签，可以把文本和 DOM 抽取与只能靠像素读取的图片分开看。Expand Full 运行原生 Markdown Mode（POST /v1/fetch，在一次响应里同时返回 Iris 的 Markdown 和 ## Expand State JSON），Firecrawl 运行 100% 实时的 v2 抓取（maxAge = 0）。

在全部 1,000 个域名上，读取存档整页截图的 Gemini 4 Hydrogen 以 **72.8%** 领先。看看这个数字的另一面：即便直接盯着渲染后的页面，视觉方案仍然漏掉了四分之一以上的题目，主要是因为像素显示不出藏在页面源码或网络 JSON 里的结构化数据。Expand Full 在所有抓取 API 中领先，为 **59.9%**，抓取错误只有 **0.2%**（1,000 个实时页面中有 998 个干净地抓取成功），高于 ChatGPT Native Web（45.3%，因能读取嵌入图片而有所提升）和 Firecrawl v2（40.8%）。

也看看红色的部分。在一个经过校准的阅读模型上，文本抓取 API 把错误答案控制在 2% 到 3%，细节缺失时会选择弃答；而完整产品形态的网页智能体仍然更容易产生幻觉（ChatGPT Web 答错 8.0%，Claude Code WebFetch 答错 8.3%）。一个会说「我看不到」的智能体是有用的。一个会编造套餐档位的智能体是危险的。

现在点击上面切换按钮里的 **846 non-image pages**，看看领先关系如何反转。在完全相同的 Gemini 4 Hydrogen 模型上，**Expand Full（69.7%）以四个页面的优势略高于 Vision on Screenshot（69.3%）**（432 页两者都对，158 页只有 Expand 对，154 页只有 Vision 对，102 页两者都错，McNemar p = 0.87）。

先别急着以为它们解出的是同一批页面，看看拆分：这 846 页里有 312 页是一个系统答对、另一个答错。

## 蝶形分裂：像素在哪里赢，又在哪里失明

如果两个系统在同样的 846 个 URL 上得分相差不到半个百分点，你可能会以为其中一个只是另一个噪声更大的复制品。看看下面的蛛网图。它们互为镜像。

按类别的得分（隐藏 JSON，n = 148）：

| 系统 | 隐藏 JSON 得分 |
| --- | --- |
| Expand Full | 73.0% |
| Vision PNG | 2.0% |
| ChatGPT Web | 7.4% |
| Claude Code | 12.8% |
| Firecrawl v2 | 4.1% |
| context.dev | 3.4% |
| Parallel | 6.1% |
| Perplexity | 2.7% |
| Exa | 3.4% |
| Playwright | 0.7% |

八个类别的页面数：Everyday n = 150，Icons n = 131，Hidden JSON n = 148，JSON charts n = 91，2D tables n = 70，JS apps n = 133，Browser-gated n = 123，Pixel images n = 154。

读取截图的 Vision（同一个 Gemini 4 Hydrogen 模型）在纯图片（92.2%）和二维空间表格（94.3%）上得分很高，但在隐藏 JSON 上跌到 2.0%。Expand Full 在隐藏 JSON（73.0%）、无标签图标（60.3%）、JS 配置器（82.0%）和浏览器拦截站点（81.3%）上领先。

在 **158 个页面**上，Expand Full 答对了，截图阅读方案却没答对。在这些 URL 上改用截图，会抹掉智能体原本已经拿到的答案。差距最悬殊的地方，是那些从来不会被画成像素的事实：在**隐藏 JSON**（148 个域名）上，Expand Full 得分为 **73.0%**，Vision 跌到 **2.0%**；在 **JSON 图表**（91 个域名）上，Expand 以 26.4% 领先于 15.4%。

再看另一侧。在**只存在于像素中的图片**（154 个域名）上，Vision 达到 **92.2%**，文本抓取器则停在 6% 以下。Vision 在**无标签图标**（91.6%，Expand 为 60.3%）和**高难度二维空间表格**（94.3%，Expand 为 45.7%）上也占绝对优势。日常文章几乎说明不了抓取器的好坏，因为几乎每个 API 在那里都集中在 85% 到 95% 之间。哪种失败模式会打到你的应用，比任何一个平均值都重要得多。

## 更聪明的模型能绕过残缺的 Markdown 推理出答案吗？

读到这里，持怀疑态度的读者自然会问一个问题：最强的前沿推理模型，能不能读 Firecrawl 或 context.dev 的 Markdown，自己把差距补上？

我们在一个按比例分层抽样的 **100 个非图片 Public Dev 页面**上测试了这一点，样本覆盖全部七个非图片类别。我们把完全相同的已保存抓取输出交给三个旗舰模型，并开到最高推理强度：**Claude Fable 5.2（max）**、**GPT-6.2 Astra（max）**和 **Gemini 4 Neon（xhigh）**，同时对照我们快速的 **Gemini 4 Hydrogen（low）**基线。

| 阅读模型 | Expand Full | Expand MD | context.dev | Firecrawl v2 | Playwright |
| --- | --- | --- | --- | --- | --- |
| Claude Fable 5.2（Anthropic，effort = max） | 70.0% | 60.0% | 44.0% | 41.0% | 41.0% |
| GPT-6.2 Astra（OpenAI，effort = max） | 68.0% | 58.0% | 43.0% | 42.0% | 41.0% |
| Gemini 4 Neon（Google，effort = xhigh） | 68.0% | 58.0% | 44.0% | 42.0% | 41.0% |
| 快速基线，同样的 100 页（Gemini 4 Hydrogen，low） | 68.0% | 58.0% | 43.0% | 41.0% | 41.0% |

差距几乎没有变化。把 Firecrawl v2 或 context.dev 的输出交给三个最强的推理模型，并给足思考预算，Firecrawl 最多从 41.0% 提到 42.0%，context.dev 最多从 43.0% 提到 44.0%。在三家实验室的模型上，Expand Full 都比 Firecrawl 领先 26 到 29 个百分点（68.0% 到 70.0% 对比 41.0% 到 42.0%）。

看看对角线方向的比较。快速、轻量的 **Gemini 4 Hydrogen 读 Expand Full（68.0%），比最高推理强度下读 Firecrawl v2 的 Claude Fable 5.2（41.0%）、GPT-6.2 Astra（42.0%）和 Gemini 4 Neon（42.0%）高出 26 到 27 个百分点**。无论推理多强，都找不回在 token 进入提示之前就被删掉的对勾或条形码。模型能读到什么，比由哪个模型来读更重要。

另一项 60 页的不可回答校准检查确认，每个覆盖完整的文本抓取器都在 **60 页中的 60 页（100.0%）**上干净地弃答，没有一次幻觉，说明当某个事实确实不存在时，阅读模型会稳定地收住，不会乱猜。

## 自己查看失败案例

定价卡片只是网页的一个角落。下面浏览来自已发布的 Public Dev 划分和 TradingView 专题的 **27 个精选案例**，其中包括支票账户的图标矩阵、隐藏的商品条形码、XHR 图表数据和锁在图片里的基准测试图。切换到 **Misses**，可以查看 Expand 自己的盲点，并把 Expand Full Markdown（在 `## Expand State JSON` 下追加围栏 `json` 代码块）直接与 Firecrawl v2 和 Playwright 对比。

案例可在 [GitHub 上的 Public Dev 与专题](https://github.com/expandai/mdbench/tree/main/datasets/v2)查看。

## 怎样做一个不会偏向自己的基准？

每当一个团队发布自己领先的基准时，保持合理的怀疑是对的。所以我们让发现页面、起草问题、核验和筛选这几个环节 100% 对 Expand 的输出保持盲态。在 1,000 个域名的集合锁定之前，没有发生过任何 Expand API 调用；在 1,394 个域名的候选池中严格执行每个域名只取一页，防止任何一个站点主导某个类别。

构建流程分三个对 Expand 盲态的阶段，从 1,394 次实时爬取到锁定的 1,000 个域名。第一阶段构建 1,394 个域名的候选池：在 7 个渠道中，每个互不重复的 eTLD+1 域名只取一个 URL，其中包括 166 个直接取自 Tranco 前 20k 的站点，不受搜索引擎偏差影响；用中立的 Chrome 存档一次性冻结原始 HTML、实时 DOM、网络 HAR 和整页 PNG；再由 Gemini 4 Hydrogen 和 GPT-6.1 Terra 做盲态的双模型问答核验。第二阶段核验与审计，筛掉 394 个候选，设有硬性排除门槛：闭卷记忆检查、Playwright 在非 Markdown 类别（5 类）上的检查、静态 curl 在 JS 和浏览器拦截页面上的检查，以及确定性的 DOM/JSON 审计。第三阶段冻结并发布，按 20 / 80 分层划分：Public Dev 200 页（Everyday 30、Hard web 140、Pixel images 30），加密的 Held-Out 800 页（Everyday 120、Hard web 556、Pixel images 124），清单 sha256:f53d1a9f…222b1b3。

保留下来的页面都通过了适用于其类别的门槛（1,394 个候选中筛掉了 394 个）：中立的 Chrome 存档（HTML、DOM、HAR、PNG），由 Gemini 4 Hydrogen 和 GPT-6.1 Terra 做盲态的双模型起草与核验（全部 1,000 个域名中 98.3% 得到核验），闭卷泄漏剔除，让模型无法凭记忆作答，以及排他性筛选，确认 Playwright 在五个非 Markdown 类别上答错、curl 在 JavaScript 页面和浏览器拦截页面上答错（150 个 Everyday 页面作为对照基线）。

第 4 道门槛需要单独审计，而发现我们自己的一个错误改变了这个基准。在 Forensic Error Investigator 里检查早期的漏答时，我们注意到，之前的一轮 VLM 检查把 **93 张只存在于像素中的图表和表格图片**放进了文本类别，因为一张表格的 PNG 里没有可供 Playwright 抽取的 HTML 行。在冻结数据集之前，我们用确定性的 DOM 和 JSON 检查替换了那个过滤器，并把这 93 张图片全部移入「只存在于像素中的图片」类别。

现有的网页基准大多测试技术栈里更靠前的环节：TRACE [1] 每周衡量抓取的可访问性，NEEDLE [2] 和 ATLAS [3] 测试搜索发现和多步汇总。MDBench v2 单独考察智能体*已经拿到正确 URL 之后*发生的事。

| 基准 | 日期 | 测试的环节 | 规模 | 闭卷 | 非 Markdown | 四分类评分 | 开放划分 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| BrowseComp [5] | 2025 年 4 月 | 多跳浏览智能体 | 1,266 个提示 | 是 | — | — | 全部公开 |
| NEEDLE [2] | 2026 年（持续更新） | 搜索 API 检索 | 每小时 / 每天持续更新 | — | — | — | 开源 |
| ATLAS [3] | 2026 年 10 月 | 深度与广度搜索智能体 | 547 个任务 · 11.3k 行 | 是 | — | — | 预览 + 刷新 |
| MDBench Hard v1 [4] | 2026 年 10 月 | 高难度页面抓取问答 | 326 页 · 1,094 题 | — | — | — | 私有 |
| TRACE [1] | 2026 年 11 月 | 每周抓取的可访问性与成本 | 每周约 2,500 页 | — | — | — | 每周 CSV + 代码 |
| MDBench v2（我们的） | 2026 年 12 月 | 页面阅读与非 Markdown 问答 | 1,000 个互不重复的域名 | 是 | 是 | 是 | 200 Dev + 800 canary 加密 |

TRACE 衡量爬虫每周在约 2,500 个新 URL 上能否返回非空的页面数据。NEEDLE 和 ATLAS 衡量搜索发现和多步汇总。MDBench v2 作为补充，单独考察智能体在已经拿到确切 URL 之后，能否回答一个可核验的问题。

## 为什么不用浏览器给每个页面截图？

有两个原因。第一，截图看不到从来不会被画成像素的事实：商品 GTIN、费率表，或者藏在 script 标签和 XHR 响应里的图表数组。

第二，经济成本和延迟。在我们计时和计价的抓取 API 与网页智能体中，我们测量了中位延迟和**每 1,000 个有依据的非图片页面的有效成本**（API 费用加上 Gemini 4 Hydrogen 每百万输入 token 1.50 美元的费用，再除以有依据的正确率，这样抓取失败的页面也会计入账单）。

| Expand Full | 数值 |
| --- | --- |
| 非图片页面有依据的正确率 | 69.7% |
| 每 1,000 页有效成本 | 12.67 美元 |
| 中位延迟（p50） | 4.72 秒 |
| 尾部延迟（p90） | 9.03 秒 |
| 中位 token 数 | 5,223 |

快速的 Markdown API 返回得快，但它们漏掉的页面会缩小分母（有依据的正确率），推高每个有依据答案的有效花费。Expand Full 要做一次真实的浏览器渲染以及 Iris 和 X-Ray，中位耗时 4.72 秒，并以**每 1,000 个有依据的页面 12.67 美元**占据前沿的顶端，略优于 Firecrawl v2（13.21 美元），每个有依据的答案比 ChatGPT Native Web（42.45 美元）**便宜 3.3 倍**。

## 开放的研究问题

网页是为人眼而建的，MDBench v2 为快速、低成本的网页抓取器指出了三个开放问题：

1. **做成图片的图表、示意图和表格（154 个域名）。** 基准测试图、扫描的费率表和信息图只以像素形式存在，文本抓取器在这里得分低于 6%，整页截图达到 92.2%。合适的架构很可能是选择性视觉：先把页面的 85% 快速当作文本和 JSON 读取，再只在问题指向的那一小块图片上花视觉 token。
2. **不用 HTML 表格标签搭建的视觉表格（70 个域名）。** 许多网站用嵌套的 `div` 盒子和 CSS grid 定位来排布矩阵和时间表，没有用 `<table>` 标签，线性化之后行列对应关系就会崩掉（Vision 94.3%，商业抓取 API 为 22.9% 到 45.7%）。如何在不消耗截图 token 的情况下保留二维空间布局，仍是一个开放问题。
3. **渐进式披露背后的大型网络数据。** 在几个 JSON 图表的漏答案例（`jsDelivr`、`6figr`、`Dataplot`）中，Expand Full 选择了弃答，同时把被截断的状态放在 `moreTokens` 指针后面，而我们单次作答的基准阅读模型没有继续跟进这些指针。要可靠地呈现大型图表数据，要么把关键序列直接放在正文里，要么让智能体能沿着指针请求指定的片段。

怎样才能即时读完整张网页，又不丢掉那些会改变答案的细节？把 HTML 转成 Markdown 还不够。

全部 1,000 个 Variation A 域名（200 个明文的 Public Dev，加上 800 个附带公开解密密钥的 canary 加密 Held-Out 页面）、305 个域名的 Dev 池、TradingView 专题、全部 1,000 份逐页记录、SHA-256 承诺和评估器，都在 [github.com/expandai/mdbench](https://github.com/expandai/mdbench) 开源。

让你的智能体看见。智能体值得拥有完整的网页。

感谢 Joseph 出色的研究。感谢 Ben Epstein、Aamir Shakir 和 Max Schmitt 的审阅。

## 参考文献

1. context.dev. [TRACE: Transparent Real-world Assessment of Content Extraction.](https://trace.context.dev/) 每周网页抓取 API 基准，2026 年 11 月。
2. Keenable AI. [NEEDLE: Live open-source search engine benchmarks for AI agents.](https://keenableai.github.io/needle/) Keenable Research，2026 年。
3. Alexander Goldberg、Joshua Ahn 与 Scott Langille. [ATLAS: Evaluating Agents on Search-Intensive Tasks.](https://exa.ai/blog/atlas-benchmark) Exa Blog，2026 年 10 月 8 日。
4. Tim Suchanek. [Announcing Expand Fetch (introducing MDBench Hard v1).](https://expand.ai/blog/announcing-expand-fetch) Expand Blog，2026 年 10 月 14 日。
5. Jason Wei 等. [BrowseComp: A simple yet challenging benchmark for browsing agents.](https://arxiv.org/abs/2504.12516) arXiv:2504.12516，2025 年 4 月。
6. Ryan Wong 等. [WideSearch: Benchmarking agentic broad info-seeking.](https://arxiv.org/abs/2508.07999) arXiv:2508.07999，2025 年 8 月。
7. Nikita Gupta 等. [DeepSearchQA: Bridging the comprehensiveness gap for deep research agents.](https://arxiv.org/abs/2601.20975) arXiv:2601.20975，2026 年 1 月。
8. Xiang Lisa Li、Farzaan Kaiyom、Evan Zheran Liu、Yifan Mai、Percy Liang 与 Tatsunori Hashimoto. [AutoBencher: Towards declarative benchmark construction.](https://arxiv.org/abs/2407.08351) arXiv:2407.08351，2024 年 7 月（ICLR 2025）。
9. Expand Team. [MDBench v2 Open-Source Dataset, Manifest, and Evaluator.](https://github.com/expandai/mdbench) GitHub 仓库（expandai/mdbench），2026 年 12 月。

## 引用

```
@misc{expand2026mdbenchv2,
  title        = {MDBench v2: Measuring What AI Agents Actually See on the Live Web},
  author       = {Suchanek, Tim and Expand Research},
  year         = {2026},
  month        = dec,
  howpublished = {\url{https://github.com/expandai/mdbench}},
  note         = {1,000 unique domains: 200 Public Dev, 800 canary-encrypted Held-Out}
}
```

## 来源

- 来源：转译自 Expand 的 Tim Suchanek 所著 [Can agents see the web? Introducing MDBench v2](https://expand.ai/blog/can-agents-see-the-web-mdbench-v2)，2026-12-11，发表于 Expand Blog。非站内原创。
- 正文中的 TradingView 套餐卡片截图来自原文页面，已存于本站 `/research-media/2026-12-12-expand-mdbench-v2/`。原文的排行榜、分类蛛网图、构建流程图、失败案例浏览器和成本延迟图是交互组件，这里按组件中显示的内容整理成表格或文字；组件里的纯界面文字（如按钮标签）未单独译出。产品名、模型名、字段名与代码保持原文。
- 资料截至 2026-12-12。英文正文、基准数字或数据集若有更新，以原页与 GitHub 仓库为准。
- 版权归 Expand 及原作者所有。中文稿供阅读与讨论，不替代原文授权。
