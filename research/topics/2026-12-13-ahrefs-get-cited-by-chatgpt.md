---
title: 如何让 ChatGPT 引用你（基于 Ahrefs 数据）
category: topics
date: 2026-12-13
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Ahrefs, ChatGPT, AI 搜索, 引用, OAI-SearchBot, GEO, SEO, llms.txt, schema]
summary: Ahrefs 的 Louise Linehan 结合自家研究和外部测试，梳理让 ChatGPT 引用一个网页需要经过的两道关：先被 ChatGPT 找到，再在它找到的页面里被选中。第一部分讲如何确认页面进入 OpenAI 的索引、放行 OAI-SearchBot、围绕 ChatGPT 实际发起的搜索写内容，以及 llms.txt 几乎没人读取；第二部分讲避免用 JavaScript 承载答案、直接回答问题、让标题贴合查询、BLUF 的实际效果、保持页面更新、回答关于自家品牌的问题、schema 的长期作用，以及如何持续跟踪引用。
tldr: ChatGPT 找到的页面里，只有大约一半会被引用。约 1.4 亿个网站中有 5.54% 屏蔽了 OAI-SearchBot；在 137,210 个站点的研究里，97% 的 llms.txt 文件一个月内请求数为零。被引用的页面中 54% 有一段直接回答问题的内容，被跳过的页面只有 22%；当一个页面在列表里被评为最佳答案时，ChatGPT 有 71% 的概率引用它。有日期的页面里，64% 的被引用页面在过去 12 个月内发布或更新，被跳过的页面为 50%。约 22 万个英文新页面中，ChatGPT 只引用了 0.87%，中位数要等 76 天。59% 的 ChatGPT 引用第二天就消失了。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

ChatGPT 答案里的一个链接，能让你的页面在人们正在寻找答案的那一刻出现在他们面前。

但要被引用，感觉有点像抽奖，因为 ChatGPT 是个黑箱。

即便是 OpenAI 的 [Business Hub](https://help.openai.com/en/articles/20001635-setting-up-your-business-on-chatgpt)，也就是 ChatGPT 最接近 Search Console 的东西，也只显示你整个网站的*总数*：你被引用了多少次，以及有多少人点了进来。

![](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/01-chatgpt-business-hub-guide-mentions-website-clicks.png)

图片来自 [Search Engine Journal](https://www.searchenginejournal.com/submit-website-chatgpt/596785/)

它不会告诉你，你的哪些页面被引用了，也不会告诉你这些页面出现在哪些提示词下。整体来看，要判断哪些策略真正有效，可能相当困难。

要让 ChatGPT 引用你，必须发生两件事。

第一，ChatGPT 必须能够**找到**你的页面。

然后，它必须在找到的其他页面中**选择**你的页面。

针对每一步，我们会分享自家研究和测试的结果，以及你可以采取的做法。

> **补充说明**
>
> 引用（citation）是把你的页面作为来源的链接。品牌提及（brand mention）是在答案里点名你的品牌。ChatGPT 可以引用你的页面却不提你的品牌，也可以提到你的品牌却不引用你。这里讨论的是引用。关于品牌提及和推荐，可以阅读我们的[在 ChatGPT 上获得排名](https://ahrefs.com/blog/how-to-rank-on-chatgpt/)指南。

## ChatGPT 如何引用页面

ChatGPT 引用的，是它在写答案之前查找过的页面。

当 ChatGPT 判断一个问题需要新鲜信息，或者你让它去搜索时，它会先在网上查找，然后链接到它找到的部分来源。

这个过程叫作[检索增强生成](https://ahrefs.com/blog/retrieval-augmented-generation/)（RAG）。

在 RAG 过程中，ChatGPT 并不会按你输入的原样搜索你的问题。

按照 OpenAI 的说法，它「[通常会把](https://help.openai.com/en/articles/9237897-chatgpt-search)你的查询改写成一个或多个有针对性的查询」。

这些改写后的搜索叫作[查询扇出](https://ahrefs.com/blog/query-fan-out-chatgpt/)（query fan-out）。这张图详细展示了它的工作方式。

![Ahrefs 绘制的查询扇出技术原理示意图](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/02-ahrefs-illustration-of-how-query-fan-out-works-on.jpg)

ChatGPT 找到的大多数页面，最终都进不了答案。

虽然它会为一个问题拉取几十个 URL，但在[我们的研究](https://ahrefs.com/blog/why-chatgpt-cites-pages/)中，它只引用了其中大约一半。

类似的研究发现的比例要低得多，在 [3%](https://suganthan.com/blog/chatgpt-decides-before-it-searches/) 到 [7%](https://think.resoneo.com/chatgpt-retrieval/) 之间。

这意味着你的页面要跨过两道门槛。

**被找到：** ChatGPT 搜索时必须碰到你的页面，这可能取决于 OpenAI 的爬虫能否访问它并把它加入索引。

**被引用：** 你的页面随后要胜过 ChatGPT 找到的其他页面，这主要取决于页面上的内容。

这两步分别该怎么应对……

## 第一部分：如何让 ChatGPT 找到你

ChatGPT 只能引用它找到的页面，所以先确保它能抓取并读懂你的页面。

### 检查你的页面是否在 ChatGPT 的索引里

如果 ChatGPT 还没有引用你的页面，先检查它们是否在它的索引里。

2026 年 10 月，OpenAI 在与 Cloudflare 的一个[联合项目](https://blog.cloudflare.com/cloudflare-openai-discovery-agentic-web/)中确认，ChatGPT 有自己的索引。

> 「[这项联合试点]让 OpenAI 能够发现并索引数亿个新网页，帮助人们发现更多有用的内容，并通过 ChatGPT 得到更多问题的答案。」

这个索引是 OpenAI 自己的可搜索网络记录，类似 Google 的索引，只是**小得多**。

比如，我们用 [Ahrefs Bot Analytics](https://ahrefs.com/bot-analytics) 研究了约 770 个网站，发现 2026 年 4 月到 10 月间，`Googlebot` 的请求量大约是 `OAI-SearchBot` 的 10 倍（8.62 亿次对 8,300 万次）。

![2026 年 4 月到 10 月 772 个网站每月请求量的折线图：Googlebot 每月在 9,700 万到 1.37 亿次之间，OAI-SearchBot 每月在 600 万到 1,700 万次之间](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/03-chatgpt-citations-crawl.png)

即便把 OpenAI 的三个爬虫全部算在一起，Googlebot 的抓取量仍然大约是它们的 2.9 倍。

抓取是页面进入索引的途径，所以一个抓取量只有十分之一的爬虫，知道的页面很可能少得多。

> **补充说明**
>
> 这些数字统计的是请求次数，不是去重后的页面数，所以它们衡量的是抓取量，不是索引规模。不过，在同一批网站上出现十倍的差距，说明 OpenAI 覆盖的网络范围要小得多。这些数字也只包含 Googlebot，不含 Google 的其他爬虫。

SEO 咨询公司 [Resoneo](https://think.resoneo.com/chatgpt-retrieval/) 的研究表明，在免费账户上，ChatGPT 搜索时找到的页面大多来自 OpenAI 自己的索引。

这几乎覆盖了所有人，因为[截至 2 月](https://x.com/nickaturley/status/2027418597728079989)，ChatGPT 每周 9 亿用户中只有 5,000 万是付费订阅用户。

所以，如果你希望 ChatGPT 引用你，就要确保*你*在这个索引里。

具体有三种做法：

#### 1. 检查 OpenAI 的爬虫是否访问过你的页面

在 [Ahrefs Bot Analytics](https://ahrefs.com/bot-analytics) 里，添加一个针对 `OAI-SearchBot` 的爬虫筛选，再添加一个针对你页面的 URL 筛选，然后把日期范围设为从页面发布那天开始。

比如，对我写的「[Google 是如何获取信息的？](https://ahrefs.com/blog/how-google-gets-information/)」这篇博客，我可以在 Bot Analytics 里看到，`OAI-SearchBot` 在页面上线当天就找到了它。

![按 OAI-SearchBot 筛选的 Ahrefs Bot Analytics Pages 报告](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/04-bot-analytics-oai-searchbot-v10.png)

如果你使用 Cloudflare、Vercel、Amazon CloudFront 或 Fastly，可以[接入 Bot Analytics](https://help.ahrefs.com/articles/14297049-about-bot-analytics)，但要注意，它只显示你接入那天之后的数据。

如果需要查看更早的记录，可以在服务器日志里搜索 `OAI-SearchBot` 和你页面的 URL。每条匹配记录都会显示一次访问的日期和时间。

如果你的重要页面没有出现，说明 OpenAI 的爬虫没有访问过它们，那么它们很可能不在它的索引里。

#### 2. 用 ChatGPT 和爬虫日志手动检查已索引的页面

这个技巧来自 [Jérome Salomon](https://lnkd.in/p/eNBK-Zgd)：在不登录的隐身窗口里，搜索你页面的完整标题加上 `site:yourdomain.com`，并告诉 ChatGPT 不要打开任何页面。

你可以直接使用这段提示词，把其中的空缺换成你自己网站的信息。

```
Search the web for: "Enter your exact page title" site:yoursite.com 
List the results with their URLs. Don't open any page.
```

![在未登录状态下，用 site: 查询并要求不打开任何页面的 ChatGPT 搜索，列出了匹配的 ahrefs.com 结果](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/05-chatgpt-citations-manual-1.png)

如果你的 URL 出现了，而 [Bot Analytics](https://ahrefs.com/bot-analytics) 显示在你运行测试的那个小时里，没有 `ChatGPT-User` 或 `OAI-SearchBot` 访问过该页面，那么这个结果很可能来自 ChatGPT 存储的副本。

![Ahrefs Bot Analytics 显示某个页面的 ChatGPT-User 和 OAI-SearchBot 访问记录](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/06-chatgpt-citations-manual-2.png)

多跑几次，因为 ChatGPT 通常会先改写你的查询再搜索，所以每次运行的搜索方式可能略有不同。

这是检查你的内容是否在 ChatGPT 索引里的快捷办法，但并非万无一失。

实际上并没有一个开关能让你命令 ChatGPT 不去打开页面。你只能在提示词里提出请求，它听不听都有可能。

#### 3. 通过 OpenAI 的 API 自动检查已索引的页面

这个方法同样来自 Jérôme Salomon。

他的[索引检查工具](https://jerome-salomon.bcsbl.fr/resources/chatgpt-index-cache-audit/)可以通过 OpenAI 的 API 帮你搜索多个页面。

这个检查会关闭实时联网访问，所以搜索只能返回 OpenAI 已经索引的页面。

具体来说，可以一次性对整张页面列表运行它，即便你不会写代码也可以。

把你的 URL 粘贴到这个工具里，它会修改 Jérome 提供的代码，把你的所有页面都加进去。

然后把它粘贴到 Google Colab 里，这是一个在浏览器中运行代码的免费 Google 工具。

[ChatGPT 索引检查器](https://blog-public.ahrefs.letaido.app/chatgpt-index-checker)

如果你的页面旁边显示「IN INDEX」，说明 ChatGPT 能找到你的页面。

「NOT FOUND」表示你的页面在两次针对其自身标题的搜索中都没有出现，通常是因为它没有被索引。

我用三篇最近的博客文章跑了这个测试。我和 SQ 的文章已经进入索引，Mateusz 的文章还没有出现。

![作者用 Jérome Salomon 的方法检查 Ahrefs 内容是否进入 OpenAI 索引的测试截图。截图是一个 Google Colab 项目，包含代码和运行结果：两篇文章以绿色标为在索引中，一篇文章以红色标为未找到。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/07-image-14.png)

这三种方法能帮你判断，你没有获得引用，是不是因为页面不在 OpenAI 的索引里。

如果不在，下一步要检查的是，原因是不是你无意中屏蔽了 OpenAI 的爬虫。

### 让 OAI-SearchBot 抓取你的网站

首先，确保你没有屏蔽 `OAI-SearchBot`。

OpenAI 表示，屏蔽它的网站[不会出现在](https://developers.openai.com/api/docs/bots) ChatGPT 的搜索答案里。

而且这种错误很容易犯。

我们[分析了约 1.4 亿个网站的 robots.txt 文件](https://ahrefs.com/blog/ai-bot-block-rates/)，发现其中 5.54% 屏蔽了 `OAI-SearchBot`。

Cloudflare 也可能在爬虫到达你的 robots.txt 之前就[把它挡回去](https://developers.cloudflare.com/ai-crawl-control/features/manage-ai-crawlers/)。

所以要检查两个地方。

先打开 yoursite.com/robots.txt，确认没有任何规则禁止 `OAI-SearchBot`。

![浏览器打开 yoursite.com/robots.txt 的示意图。OAI-SearchBot 的规则「Allow: /」用绿色框出，并注明 ChatGPT 搜索可以抓取并引用该网站。下方两张红色警告卡片显示会屏蔽 OAI-SearchBot 的规则：按名称禁止它，或者用「User-agent: *」和「Disallow: /」禁止所有用户代理。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/08-image-10.png)

然后检查你的 CDN 和防火墙里的爬虫规则。

比如，如果你使用 Cloudflare，进入 `Settings > AI crawler and agent access policies`，在「Search」部分选择 `Allow (do not block)`，确保 AI 爬虫能找到你的网站（如果你希望被智能体找到、或者希望内容用于 AI 训练，也可以选择这个设置）。

![Cloudflare 的 AI 爬虫与智能体访问策略设置页面](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/09-cloudflare-ai-crawler-policies-hd-orange-border.png)

### 围绕 ChatGPT 实际发起的搜索来写内容

还有一种办法能提高页面被找到的机会：覆盖 ChatGPT 搜索时探索的各种主题和角度。

我们已经知道，ChatGPT 很少搜索*完全一样*的问题，它会在[查询扇出](https://ahrefs.com/blog/query-fan-out/)过程中扩展问题。

我用我们的 AI 营销平台 [Letaido](https://letaido.com) 对这个过程做了一个快速测试。

我在 Brand Radar 里分析了 2026 年 8 月的 7,500 个 ChatGPT 答案，发现在查询扩展过程中，只有 0.2% 的搜索逐字照搬了用户的问题。

更多的情况是，它会根据问题需要的证据类型*添加*词语。

| 问题类型 | ChatGPT 最常添加的词（占答案的比例） | 原始查询 | 扇出后的查询 |
| --- | --- | --- | --- |
| 产品或价格 | “price”（16%）、“review”（7%）、“reliability”（3%） | “How much does a Sling cost per month?” | “Sling TV monthly price 2026 plans” |
| 公司自身的政策或服务 | “company”（11%）、“ownership”（6%）、“policy”（5%）、“service”（5%） | “Does O’Reilly Auto Parts price match?” | “O’Reilly Auto Parts price match policy” |
| 比较和「最佳」 | “comparison”（20%）、“review”（9%）、“reliability”（8%）、“spec”（5%） | “Which is more expensive, LV or Coach?” | “Louis Vuitton handbags prices Coach handbags prices comparison” |
| 健康 | “evidence”（17%）、“nutrition”（13%）、“FDA”（5%）、“guideline”（4%） | “Can kombucha lower cortisol?” | “kombucha cortisol randomized controlled trial” |
| 本地和地点 | “location”（27%）、“store”（10%）、“near”（4%） | “Does the UK have Arby’s?” | “Arby’s UK locations” |
| 人物和新闻 | “interview”（4%）、“latest”（3%） | “Why did Greta Gerwig make Barbie?” | “Greta Gerwig Barbie interview” |
| 定义 | “meaning”（32%）、“definition”（20%）、“origin”（5%） | “What does its aura mean?” | “aura meaning” |

对于比较类问题，ChatGPT 在 20% 的搜索里加上了「comparison」，还有更多搜索加上了「reliability」或「specs」。

对于关于某家公司的问题，它会搜索这家公司的「policy」、「ownership」或「customer service」。

对于健康类问题，它会查找「evidence」、「nutrition」数据和「FDA」指南。

所以，先弄清你的页面回答的是哪类问题，再确保页面里有 ChatGPT 会去搜索的证据，比如明确写出的政策、并排的规格对比表，或者有出处的研究。

### 不必费心做 llms.txt

[Llms.txt](https://ahrefs.com/blog/what-is-llms-txt/) 是一个 Markdown 文件，当初提出它，是为了帮助 AI 模型找到你网站上最重要的页面。

但根据我们自己的数据，几乎没人读它。

在我们对 137,210 个站点做的 [llms.txt 研究](https://ahrefs.com/blog/llmstxt-study/)中，97% 的 llms.txt 文件一个月内的请求数为零。

![柱状图展示 Ahrefs 对 13.7 万个域名的研究：97% 的 llms.txt 文件从未被请求。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/10-bar-chart-shows-ahrefs-study-of-137k-domains-97.png)

把时间花在改进页面本身上，会划算得多。

## 第二部分：如何让 ChatGPT 引用你

被找到只是让你的页面进入候选，然后要做的，是让它成为 ChatGPT 选择引用的那个页面。

### 避免通过 JavaScript 提供答案

大多数 AI 爬虫[不会渲染 JavaScript](https://ahrefs.com/blog/llm-visibility/)，所以要确保你的答案写在纯 HTML 里。

如果你的内容只有在 JavaScript 运行后才会加载，ChatGPT 可能会找到你的页面，却去引用另一个它真正能读懂的页面。

实际上，用 JavaScript 加载内容，可能从一开始就让你无法*被找到*。

因为如果你的内容要等 JavaScript 运行后才出现，索引里可能几乎没有可供匹配查询的内容。

这里有一个实际例子。

[Suganthan Mohanadasan](https://ae.linkedin.com/in/suganthan-mohanadasan) 阅读了 ChatGPT 在[几十次对话](https://suganthan.com/blog/how-chatgpt-picks-sources/)中的推理过程，模型在其中自言自语地寻找来源。

在一个 B2B SaaS 查询中，它很快找到了 Ahrefs 的价格，却找不到 Profound 和 Peec 的价格，并把原因归咎于 JavaScript 把它们藏了起来。

![ChatGPT 推理过程的截图：它把找不到 Profound 和 Peec 价格的原因归咎于 JavaScript](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/11-image-671x425.png)

话虽如此，一些 SEO 从业者看到了 ChatGPT 处理 JavaScript 的能力正在变好的迹象。

比如，技术 SEO 策略师 [Amin Foroutan](https://www.linkedin.com/feed/update/urn:li:activity:7526622503474098176/) 测试了一个用 JavaScript 加载商品的产品页面。

ChatGPT 的实时抓取只看到一个搜索框，而 ChatGPT 缓存的同一页面副本则显示了完整的商品网格、筛选器和价格。

他的日志还显示，从 9 月下旬起，`OAI-SearchBot` 请求了更多 JavaScript、CSS 和 API 文件。

这个结果令人鼓舞，但它只是一次测试，而且没有衡量引用情况。

此外，OpenAI 也没有确认任何事情。

你无法控制 ChatGPT 读取你页面的哪个版本（实时版本还是缓存版本），所以目前最好两手准备，把你希望被引用的答案保留在 HTML 里。

如果你不确定这是否影响到你，可以用 [Ahrefs 的 SEO Toolbar](https://ahrefs.com/seo-toolbar) 检查你的页面，把原始 HTML 和渲染后的版本放在一起看。

这样就能看到 ChatGPT 的爬虫看到的内容。

以 Moz 的 MozCast 页面为例，它的内容对 AI 爬虫来说完全不可见。

![两张截图由橙色箭头相连。上方是在 moz.com/mozcast 上打开的 Ahrefs SEO Toolbar，Content 标签下的 Inspect 菜单被放大，突出显示「Raw vs rendered」选项。下方是同一页面的原始与渲染对比视图：Raw 一栏为空，标注「Without JavaScript: the page body is missing.」；Rendered 一栏填满了页面文字，标注「With JavaScript: full page.」](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/12-ai-crawlers-raw-vs-rendered-v3.png)

要检查整个网站，可以在 [Site Audit](https://ahrefs.com/site-audit) 里开启 JavaScript 渲染运行一次抓取，然后打开 AI Discoverability 报告。

它会标出每一个需要 JavaScript 才能显示主要内容的页面，也就是大多数 AI 爬虫会完全错过的页面。

目前，我们网站上有 16 个页面大量依赖 JavaScript，因此 AI 很可能难以发现它们。

![Ahrefs AI Discoverability 报告分析网站中的 JavaScript 使用情况：仪表盘显示有 16 个已抓取页面需要 JS 渲染。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/13-image-1.png)

**延伸阅读：** [JavaScript SEO Issues & Best Practices](https://ahrefs.com/blog/javascript-seo/)

### 直接回答问题

这听起来可能太过明显，但如果你希望页面被 ChatGPT 引用，就要确保它清楚地回答了问题。

我们发现，与未被引用的页面相比，被引用的页面含有清晰答案的可能性高出一倍以上。

我们得出这个结论的方法，是比较 ChatGPT 引用的页面和它找到但跳过的页面，范围是通过 GPT-6 Luna 提出的约 760 个问题。

![示意图：一个关于邮轮的问题，找到十个页面，其中五个以橙色标为被引用，五个以灰色标为被跳过](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/14-chatgpt-citations-found-vs-cited.png)

我们让两个 AI 模型根据问题给每个页面打分。

如果读者在某一段停下来就能得到答案，这个页面就算回答了问题。

对于「Can you bring food back to your room on a cruise?」，这样的段落可能是「On most cruise lines you can bring food back to your room, though policies vary.」

被引用的页面中有 54% 含有这样的段落，被跳过的页面中这一比例是 22%。

![堆叠柱状图：被引用页面中 54% 回答了问题，被跳过页面中为 22%；覆盖了该主题的分别为 45% 和 61%；与问题无关的分别为 1% 和 17%](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/15-chatgpt-citations-answers.png)

不过，页面要被引用，并*不总是*需要直接给出答案。

被引用的页面中有 45% 覆盖了该主题，但没有回答那个具体问题。

我们还把每个页面的「最佳」答案与问题做了比对。

当一个页面在列表中被评为最佳答案时，ChatGPT 有 71% 的概率引用了它；同一列表中的普通页面，这一比例是 48%。

所以，弄清楚你的页面要回答的具体问题是什么。

> **方法**
>
> 我们是这样做的：取 Brand Radar 在 2026 年 10 月到 11 月间收集的约 760 个 ChatGPT 答案，涉及约 3,000 个页面。我们用关键词匹配（BM25）、语义匹配（OpenAI embeddings）和一个按问题给每个章节打分的 AI 模型（用来模拟重排序器）给每个页面评分，并让两个 AI 模型判断每个页面是否回答了问题，以及答案位于何处。

> **找出 ChatGPT 跳过你页面的问题**
>
> 在 Brand Radar 的「Prompts」报告里，筛选到 ChatGPT，并筛选你的网站未被提及、且被找到但未被引用的答案。
>
> 然后打开一个提示词，看看 ChatGPT 引用了哪些页面，再把它们的答案和你的答案做比较。

![两张 Brand Radar 截图由橙色箭头相连。上方的 Prompts 报告筛选为 United States、ChatGPT 和「Your brand: Not mentioned and Found but not cited」，提示词「Is rank tracking dead?」被高亮。下方打开了该提示词的 ChatGPT 回复，「Found but not cited」面板被高亮，显示 ahrefs.com 在 ChatGPT 找到但未引用的页面之中。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/16-image-8.png)

如果对方的页面回答了那个具体问题，而你的页面只是覆盖了主题，就先改写那一段。

### 让标题与查询相关

ChatGPT 在读任何其他内容之前，会先根据标题判断你的页面，所以标题越贴近问题，你被引用的机会就越大。

根据 [Dan Petrovic](https://au.linkedin.com/in/seoguy) 的[研究](https://dejanmarketing.com/gpt-search/)，ChatGPT 搜索时，每条结果只带回一个标题、一段简短摘要和 URL。

ChatGPT 据此决定哪些页面值得打开。

在我们早先对 [140 万个提示词](https://ahrefs.com/blog/why-chatgpt-cites-pages/)的研究中，ChatGPT 引用的页面，其标题在语义上比它找到但没有引用的页面更接近问题。

对于 ChatGPT 根据该问题写出的扇出查询，情况也一样。

![散点图：被引用页面的标题与问题在语义上更接近](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/17-image-2.png)

所以，一个含糊的标题可能意味着 ChatGPT 根本不会打开你的页面，无论里面的答案有多好。

如果你的页面回答的是「how long does a passport renewal take?」，就把它作为标题，比如「How Long Does Passport Renewal Take? (2026 Processing Times)」。

![护照续期问题的两张搜索结果卡片：标题含糊的一张标为被跳过，标题回答了问题的一张标为被引用](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/18-chatgpt-citations-titles.png)

### 为读者写 BLUF，把引用当作额外收获

[BLUF](https://ahrefs.com/blog/bluf/)（「bottom line up front」，结论先行）指把主要答案放在开头一两句话里，它常被推荐为获得 AI 引用的一种方法。

![BLUF 示例图](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/19-image-5.png)

但我们目前的数据表明，它不会为你赢得更多 ChatGPT 引用。

在我们的 [BLUF 研究](https://ahrefs.com/blog/bluf/)中，早早给出答案的页面被引用的可能性并没有更高。

![BLUF 研究的对比图：答案靠前的页面与其他页面的引用情况](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/20-image-3.png)

之后，我用 Brand Radar 数据和 [Letaido](https://letaido.com/) 做了后续分析，比较 ChatGPT 引用的页面和它找到但跳过的页面，两者看起来几乎一模一样。

在两类页面上，都有略少于一半的匹配文本来自页面的前 30%。

![两栏各画成一个从上到下的页面，比较 ChatGPT 的答案与它引用的页面和跳过的页面上文本匹配的位置。两者几乎一样：页面前 10% 为 25% 对 27%，随后的 20% 为 23% 对 22%，中间 40% 为 33% 对 32%，最后 30% 为 19% 对 19%。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/21-image-6.png)

然后我在章节层面测试了 BLUF。被引用的页面和被跳过的页面以答案开头的章节比例相同，两者都是 75% 的章节。

所以，ChatGPT 会倚重页面和章节的开头部分，但在我们的样本里，这一点并没有*决定*它引用哪些页面。

这个结果出人意料，因为 [Resoneo](https://think.resoneo.com/chatgpt-retrieval/) 发现，ChatGPT 在挑选要引用的页面时，通常只看每个页面的标题和前 200 个字符。

按这个逻辑，把答案放进这 200 个字符的页面本应占优势，但在我们的数据里并没有。

我目前的推测是时间因素。Resoneo 的数据收集于 7 月和 8 月，我们的数据收集于 10 月和 11 月，那时 ChatGPT 的免费模型（GPT-6 Luna）已经更新。

如果更新的模型会读每个页面的更多内容，那么位置更靠后的答案也有公平的机会被看到。

我们的研究中没有任何内容能证实这一点，所以欢迎掌握合适数据的人来检验它。

不过，我们测试的范围有一个明确的局限：每个页面都是 ChatGPT 已经找到的页面，所以 BLUF 仍可能帮助页面先被找到。

在了解更多之前，我仍然建议把答案放在每个页面和每个章节靠近开头的位置。

不管 ChatGPT 怎么看，BLUF 对读者都是好事。

> **补充说明**
>
> 另外，如果你的 H1 上方有横幅、面包屑导航或很长的图片 alt 文本，也值得把它们去掉，以防 ChatGPT *确实*只依据那 200 个字符的简短片段来判断。

### 保持页面更新，并在标题里说明

事实发生变化时更新页面，因为被引用的页面更可能是近期的。

这一结论基于我用 [Brand Radar](https://ahrefs.com/brand-radar) 数据做的一项研究。

在研究中显示了日期的页面里，64% 的被引用页面在过去 12 个月内发布或更新过，被跳过的页面中这一比例是 50%。

至于标题里带年份的页面，86% 的被引用页面显示「2026」，被跳过的页面中这一比例是 70%。

![四个环形图，比较 ChatGPT 引用的页面和它找到但跳过的页面。过去 12 个月内更新：被引用页面 64%，被跳过页面 50%。标题中含 2026：86% 对 70%。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/22-chatgpt-recent-pages-cited-pies-v4.png)

> **补充说明**
>
> 在标题里写年份的页面较少（大约六分之一），所以这个差距所依据的样本略小一些。

在你把发布过的所有内容都刷新一遍之前，有一点需要注意。

更新页面可能会为它带来更多引用，但同样有可能，近期的页面只是把主题讲得更好。

话虽如此，偏好新鲜内容的规律在更大的数据集里也出现了。

在我们对约 1,700 万次引用的[研究](https://ahrefs.com/blog/do-ai-assistants-prefer-to-cite-fresh-content/)中，ChatGPT 是我们分析的所有 AI 平台里对新内容偏好最强的一个，它引用的 URL 比 Google 引用的新 458 天。

![被引用页面的平均页面年龄与搜索结果页（SERP）结果的对比，Ahrefs Research](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/23-image-7.png)

ChatGPT 可能更愿意引用较新的页面，但你也应该知道，一个全新的页面可能要花**几个月**才能获得第一次引用。

我们的数据科学家 [Xibeijia Guan](https://ahrefs.com/blog/author/xibeijia-guan/) 对 2026 年初发布的约 22 万个英文页面跟踪了 220 天。

ChatGPT 只引用了其中 0.87%，而那些被引用的页面，获得引用的中位时间是 76 天。

相比之下，6.26% 的页面进入了 Google 的前 100 名，中位时间是 28 天。

所以，不要指望新页面很快被引用，但要持续更新已有内容：先刷新事实，再更新日期和标题里的年份。

> **在 Site Audit 里找出陈旧页面**
>
> 要弄清哪些页面需要刷新，打开 [Site Audit](https://ahrefs.com/site-audit) 里的 AI Discoverability 报告，查看「Content freshness」图表。
>
> 它会显示你网站中有多少内容不到 3 个月、3 到 12 个月、超过 12 个月，或者完全没有日期。
>
> 然后点进「Outdated content」问题。
>
> 它会列出所有超过 12 个月未更新的文章，以及它们的发布日期、修改日期和自然流量。

![在 Ahrefs Site Audit 中查找过时页面的两步流程。第 1 步：AI Discoverability 报告，Content freshness 饼图中红色的「Over 12 months」部分及其图例行（364 个页面）被高亮。一个箭头从这部分指向第 2 步：Outdated content 问题报告，列出 364 个 URL，包含每个页面的发布日期、修改日期和内容年龄，Date modified 列被高亮。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/24-site-audit-outdated-content-v8.png)

按流量或引用排序，你就知道该先刷新哪些页面。

另外也值得打开这个问题：`Date modified missing or not updated after content change`

这些页面你已经修改过，但日期一直没有跟上，所以它们是列表里最容易修复的。

**延伸阅读：** [Republishing Content for SEO & AI: How to Update Posts (Not Just Change Dates)](https://ahrefs.com/blog/republishing-content/)

### 掌握关于你品牌的问题的答案

当有人问起某个品牌时，ChatGPT 通常会引用该品牌自己的网站，所以要确保你的网站上有答案。

这意味着发布你自己的价格、功能和政策，并刷新任何已经过时的信息。

在我们 2026 年 10 月的 [4,000 个提示词研究](https://ahrefs.com/blog/where-does-chatgpt-get-its-information/)中，我们发现，ChatGPT 对品牌相关问题的回答中，有 83% 引用了该品牌自己的网站，70% 把它作为第一个来源。

![柱状图显示，ChatGPT 对品牌相关问题的回答中，83% 引用了该品牌自己的网站，70% 把它作为第一个来源。](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/25-chatgpt-brand-questions-own-site.png)

所以，这些引用你最有条件拿下，但前提是你的网站确实回答了问题。

如果没有，ChatGPT 只能引用别人，比如评测网站或竞争对手的对比页面。

因此，确保人们问到你的每一件事都有一个清晰、易读的页面：价格、套餐、功能、集成、退款。

### 使用 schema，但别指望它立刻见效

把添加 schema 当作对[实体优化](https://ahrefs.com/seo/glossary/entity-based-seo)的长期投入，不要把它当作提升 AI 可见度的速效办法，因为我们发现 schema 在短期内没有带来引用提升。

我们跟踪了 [1,885 个添加了 schema 的页面](https://ahrefs.com/blog/schema-ai-citations/)，发现它们的 ChatGPT 引用只上升了 2.2%，在测试窗口内没有统计显著性。

![点须图：添加 schema 后与匹配的对照页面相比的引用变化，ChatGPT +2.2%，Google AI Overviews -4.6%，Google AI Mode +2.4%，其中 ChatGPT 和 AI Mode 的区间都跨过了零](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/26-word-image-196889-6.png)

这并不意味着 schema 没用。

根据 Google 2026 年 12 月在苏黎世举办的 [Search Central Live](https://www.linkedin.com/feed/update/urn:li:activity:7534649467329802241/) 活动幻灯片，Google 会把 schema 转化为索引中的实体，比如产品、活动和评价，而 AI Mode 和 AI Overviews 的答案就建立在这些实体之上。

![在苏黎世 Google Search Central Live 活动现场拍摄的照片。Google 正在展示关于结构化数据去向的幻灯片，澄清关于 AIM 的迷思。一位男士站在投影幕前讲解。投影幕上是一张从左到右的流程图，内容为： Schema.org markup → cleaning and filtering → indexed entities, shopping events, reviews，然后分叉指向 1）SRPs, rich snippets, panels，以及 2）AIO/AIM grounded context for AI answers。 下方一个框写着：「Myth: AI mode reads raw page JSON-LD directly at query time.」 以及「Reality: schema.org feeds Google's cleaning and indexing pipelines.」](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/27-AleydaSolis-Twitter_GSCLiveZurich.png)

Google Search Central Live 活动幻灯片。照片由 [Aleyda Solis 通过 X](https://x.com/aleyda/status/2128842882643624214) 提供。

所以，schema 会在 AI 写出任何内容之前，影响 Google 索引里的内容。

这也可能影响到 ChatGPT，因为 ChatGPT 搜索的并不只有自己的索引。

比如，前 Google 工程师 Abhishek Iyer 做了一个只有 Google 能抓取的页面，ChatGPT 仍然[引用了它](https://acme.bot/blog/chatgpt-web-search-uses-google-search-and-not-bing-search-with-proof/)。

大约同一时期，The Information [报道称 OpenAI](https://searchengineland.com/openai-chatgpt-serpapi-google-search-results-461226) 使用了 SerpApi（一个抓取 Google 结果的服务）来回答关于新闻、体育和市场的问题。

在我们自己的研究中，我们也看到 ChatGPT 调用[第三方 SERP API](https://ahrefs.com/blog/chatgpt-google-citations/)。

[较新的研究](https://think.resoneo.com/chatgpt-retrieval/)表明，ChatGPT 越来越多地引用自己索引中的页面，所以 Google 作为入口的作用可能比从前小了。

即便如此，随着时间推移，schema 仍可能帮助 ChatGPT 理解你是谁、你提供什么。

所以，在你能描述具体事物的页面上添加 schema，比如产品、评价和活动，并确保它与页面上可见的内容一致。

然后以月为单位、不要以周为单位来评估它的影响。

## 持续跟踪你的引用

要在许多提示词上反复检查你的引用，因为 ChatGPT 的引用每天都在变。

在我们的[引用稳定性研究](https://ahrefs.com/blog/how-stable-are-ai-citations/)中，59% 的 ChatGPT 引用到第二天就消失了。

丢失的引用中，大约一半在三天内回来了，大约四分之三在 20 天内回来了。

所以，某一天的一次检查说明不了多少问题。

![柱状图：59% 的 ChatGPT 引用第二天就消失了，丢失的引用中一半在 3 天内回来，75% 在 20 天内回来](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/28-chatgpt-citations-stability.png)

持续跟踪引用有两种方式。

[OpenAI 的 Business Hub](https://help.openai.com/en/articles/20001635-setting-up-your-business-on-chatgpt) 会显示最多 28 天它称为「mentions」的数据，但它实际统计的是 ChatGPT *引用*你网站的次数，所以更接近前面所说的引用。

这是第一种选择。

但 Business Hub 不会显示你**竞争对手**的引用。

第二种选择是 [Brand Radar 这类 AI 监测工具](https://ahrefs.com/brand-radar)，在那里你既可以跟踪自己的引用，也可以跟踪竞争对手的页面。

![Ahrefs Brand Radar 中被引用页面报告的截图，突出显示自家被引用页面随时间的变化与竞争对手的对比](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/29-image-12.png)

ChatGPT 引用的那些替代你的页面，是你能拿到的最好的改进依据。

按前面讲到的几个方面把它们和你自己的页面做比较，比如标题与问题的贴近程度、页面最近一次更新的时间，你就会得到一份需要修改的简短清单。

然后，你可以把已经优化过的页面加入「Watch list」标签页，跟踪它们随时间的引用变化。

![Ahrefs Brand Radar 的关注列表](/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/30-image-9.png)

## 最后的想法

要被 ChatGPT 引用，首先要确保它能找到并读懂你的页面。

在此之后，我们研究中它选中的页面，是那些可访问、内容新鲜、并且直接回答了问题的页面。

引用每天都在来来去去，所以要在几周的时间里、跨许多问题来评估进展，不要只看某一个答案。

## 来源

- 来源：转译自 Ahrefs 的 Louise Linehan 所著 [How to Get Cited by ChatGPT (Based on Our Data)](https://ahrefs.com/blog/how-to-get-cited-by-chatgpt/)，原页日期 2026-12-08，发表于 Ahrefs Blog。非站内原创。
- 正文 30 张图片来自原文页面（其中第一张原文注明来自 Search Engine Journal），已存于本站 `/research-media/2026-12-13-ahrefs-get-cited-by-chatgpt/`。产品名、爬虫名、提示词、查询示例和代码保持原文；原页的目录、作者介绍和「加入 Google 首选来源」按钮未译入，原文的 Sidenote、Methodology、Further reading 等旁注框以引用块呈现。
- 资料截至 2026-12-13。英文正文、研究数字或产品界面若有更新，以原页为准。
- 版权归 Ahrefs 及原作者所有。中文稿供阅读与讨论，不替代原文授权。
