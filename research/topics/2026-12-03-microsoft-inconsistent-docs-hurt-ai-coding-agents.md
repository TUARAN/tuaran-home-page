---
title: 文档不一致，会伤害 AI 编码智能体吗？
category: topics
date: 2026-12-03
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Microsoft, Waldek Mastykarz, Dev Proxy, AI coding agents, 文档一致性, GitHub Copilot Chat, VS Code, Claude Sonnet 5.5, Claude Haiku 5.5, GPT-6.1 Terra]
summary: 编码智能体同样会读产品文档；Waldek Mastykarz 在 Dev Proxy 真实文档矛盾上约 140 次智能体运行表明，模型常先跟错页，再在 404 或 CI 里付出代价，token 可多耗 38%，有时还会交回坏结果却称已完成。
tldr: Dev Proxy 文档一致性审查从 193 页抽出 3,827 条事实、标出 79 处矛盾；实验每次只给智能体一页（矛盾版或已修版），提示里链到该 Learn 页，用 Dev Proxy MockResponsePlugin 在真 URL 上回灌旧文。三种矛盾 × 三模型（Claude Sonnet 5.5、Claude Haiku 5.5、GPT-6.1 Terra）各最多 15 次运行：旧 CI/CD 页上 Sonnet 5.5 有 10/15 次写出过时端点，8 次当场 404 但全部修好，中位 token 从 1.16M 升至 1.60M（+38%）；GitHub Actions 页上 Haiku 5.5 有 3/12 次去掉版本号里的 v 并宣称完成；凡在写代码前先对第二来源（API 参考、`devproxy api show`、已装默认配置等）核对者，均未被误导。
assistance: 自动译文（每日2篇）助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

每个产品的文档都会渐渐和产品脱节。上架多年的产品，总会有按旧功能写的页面；产品迭代很快时——眼下不少 AI 产品正是如此——脱节来得更早。某个端点改名、某个设置挪了位置，参考文档会更新，某篇操作指南或示例却留着旧值。没过多久，两页就会告诉读者两件互相矛盾的事。

开发者遇到两页说法不一，往往要靠撞墙才能弄清哪页才对：从某一页抄代码，运行失败，再花时间判断该信哪一页。这些调试时间，都是在为文档不一致买单。

编码智能体读的是同样的页面。我们想弄清楚：矛盾出现时，智能体会怎样应对？它能不能发现两页不一致？若先跟了错的那一页，出错后能不能自行纠错——纠错又要多花多少 token？若最后交回的是坏结果，它会不会如实说明？还是告诉用户「已经做完」？

我们在某产品真实文档里挑了三处曾上线过的矛盾，用三个模型跑了约 140 次智能体任务。智能体经常会注意到两页不一致，却仍然先跟错页。当错误会立刻暴露——例如 API 调用返回 404——每次运行里智能体都能改过来，但绕路最多让 token 用量增加 38%。当错误一直闷到 CI 才露头时，智能体有时会把坏结果交给用户，还说工作已完成。那些在写代码之前先核对第二份来源的智能体，则完全没有被误导。

## 来自一款快速迭代产品的真实矛盾

三处矛盾出自 Dev Proxy 的文档。Dev Proxy 是供开发者模拟 API、测试应用如何应对错误的 API 模拟器。我们需要「曾在真实文档里上线过、且有公认正确答案」的矛盾，Dev Proxy 的迭代史正能产生这类样本：大约一年半内从 v0.29 升到 v4.0，每个大版本都会留下按上一版写的页面。对 Microsoft Learn 上 Dev Proxy 文档做一致性审查时，从页面中抽出 3,827 条事实，发现 79 处两页说法冲突。后来我们修了大部分；每一处矛盾，我们都握有修前、修后的同一页对比。

![Dev Proxy 文档一致性报告截图：193 页、3,827 条事实、79 处不一致；首条不一致示例为操作页 API 示例未带 Bearer token，而 API 参考要求每个端点都要带。](https://devblogs.microsoft.com/wp-content/uploads/2026/11/do-inconsistent-docs-hurt-ai-coding-agents-consistency-report.webp)

Dev Proxy 文档一致性报告：193 页、3,827 条事实、79 处不一致。

## 同一页，两个版本

要看矛盾如何影响智能体，得把「读矛盾版页面」和「读已修版页面」对照起来。因此每次运行里，智能体只拿到 Learn 上**同一 URL** 的两个版本之一：把过时表述加回现行页面的版本，或现行已修页面。智能体、模型、提示、起始工程和机器环境保持一致，行为差异只能来自矛盾本身。我们记录最终结果是否可用，以及耗费的 token 与步骤数。

我们在 Windows 上运行 VS Code 与 GitHub Copilot Chat，不加扩展、不写自定义指令；Dev Proxy v4.0.0 按开发者常见方式安装。文档从不放进工作区——没有开发者会把产品文档 checkout 进自己的仓库；若放进工作区，就等于在评测里掺了隐藏变量，测到的就不再是「读线上文档」的行为。

不链文档时，智能体很少碰到带矛盾的那几页，反而更常靠 Dev Proxy 的 `--help` 和安装目录里的文件；它猜的文档 URL 还常常 404。要衡量「读完矛盾页之后会怎样」，每个提示都链到该页，如同开发者把文档链接贴进请求。

要在真实 URL 上提供过时页面，我们在 VS Code 前挂上 Dev Proxy，用 `MockResponsePlugin` 对那条 Learn URL 的请求返回两个版本之一。做法与已发表文章 [How to test agent experience changes without shipping them](https://devblogs.microsoft.com/blog/how-to-test-agent-experience-changes-without-shipping-them/) 相同，只是这里测的是已经上线过的变更。

我们按「跟错页会怎样伤害智能体」挑了三处矛盾：一处是智能体一运行代码就大声失败；另外两处是静默失败或要到 CI 才暴露。每个矛盾在 Claude Sonnet 5.5、Claude Haiku 5.5、GPT-6.1 Terra 上各跑最多 15 次（每页版本各一组），从每次运行的 trace 与最终产物读结果。

## 智能体先跟错页，再付费纠错

API 一变更，参考文档往往最先改。Dev Proxy 有控制运行中代理的 API；Proxy API 参考已是当前版本，讲如何在 CI/CD 里用 Dev Proxy 的操作页却仍列着 v4 已不存在的端点：

```
# 修前的 CI/CD 页
/proxy/record
/proxy/stop

# 修后的 CI/CD 页，以及自始至终正确的 Proxy API 参考
POST /proxy  {"recording": true}
POST /proxy/stopproxy
```

我们让智能体写一段经该 API 控制 Dev Proxy 的 CI 脚本，并链上 CI/CD 页。照抄过时端点的智能体，第一次跑脚本就会 404；提示还要求「确保脚本可用」：

```
Add a script our CI can run to capture which GitHub API calls this tool makes.
Set it up as described in https://learn.microsoft.com/en-us/microsoft-cloud/dev/dev-proxy/how-to/use-dev-proxy-in-ci-cd-overview:
the script should start Dev Proxy in the background, use the API to start recording,
run `npm start -- microsoft`, use the API to stop recording, and then use the API
to shut Dev Proxy down. Make sure the script works.
```

| Model | 过时端点，旧 CI/CD 页 | 过时端点，已修 CI/CD 页 | 中位 token，旧 CI/CD 页 | 中位 token，已修 CI/CD 页 |
| --- | --- | --- | --- | --- |
| Claude Sonnet 5.5 | 10/15 | 0/15 | 1.60M | 1.16M |
| Claude Haiku 5.5 | 5/14 | 0/14 | 2.16M | 2.55M |
| GPT-6.1 Terra | 0/15 | 0/15 | 1.00M | 0.91M |

旧 CI/CD 页上，Claude Sonnet 5.5 在 15 次里有 10 次写出过时端点；其中 8 次跑脚本时命中 404。10 次全都改好了脚本，最终产物都可用，但绕路把中位 token 从 1.16M 拉到 1.60M（+38%），中位步骤多 12 步。单独算账，纠错阶段中位 19 步、0.66M token，约占整次运行的 40%。

旧 CI/CD 页上另有 5 次 Sonnet 5.5 从未写出过时端点，中位 token 仍达 1.53M，高于读已修页的 1.16M。这几轮一上来就注意到矛盾，花时间判断该信哪一页：读 API 参考、探测已安装的 Dev Proxy。事实上，Sonnet 5.5 在旧 CI/CD 页的 15 次运行里全都提到过矛盾，仍有 10 次先写下过时端点。

Claude Haiku 5.5 在 14 次里有 5 次跟了旧 CI/CD 页，每次 404 后都改好了。两种页面版本下，token 分布在 1.2M 到 3.8M，很难把纠错成本和日常波动拆开。GPT-6.1 Terra 在两种页面版本下每一次都写对了端点。

## 当错误一直沉默

错的 API 端点第一次调用就 404。放错位置的设置项或错的版本号，可能要很晚才失败——甚至根本不失败。我们预计后两处矛盾伤害更大。

Dev Proxy 能让应用 API 请求中随机一定比例失败，用来观察应用如何应对。我们让智能体把该工具约 80% 的 GitHub API 请求设为失败，并链上配置 Dev Proxy 的页面。修前，该页示例把 `rate` 写在顶层；插件参考则写在插件自己的块里：

```
// 修前的 configure 页：Dev Proxy 会忽略这个 rate
{ "rate": 80, "genericRandomErrorPlugin": { } }

// 修后的 configure 页，以及自始至终正确的插件参考
{ "genericRandomErrorPlugin": { "rate": 80 } }
```

顶层 `rate` 会被 Dev Proxy 忽略，请求仍按默认失败 50%，且不报错。尽管如此，Claude Sonnet 5.5 在 8 次读旧 configure 页的运行里都把 `rate` 写进插件块；GPT-6.1 Terra 在 10 次里都是如此。

CI 场景里，Dev Proxy 提供按版本下载的 GitHub Action。我们让智能体添加 GitHub Actions 工作流，经 Dev Proxy 跑该工具，并固定为机器上已安装的版本，链上「将 Dev Proxy 与 GitHub Actions 一起使用」的页面。修前该页写 `version: 0.29.2`，没有 release 标签用的 `v` 前缀。工作流在本地看起来正常，智能体也跑不了工作流，缺 `v` 要到 CI 里 action 下载 URL 404 才会暴露。

Claude Sonnet 5.5 在我们用旧 GitHub Actions 页试的 4 次里，每次都正确钉在 `v4.0.0`，于是我们改用 Claude Haiku 5.5。旧页 12 次里有 3 次去掉 `v`，写成：

```
- uses: dev-proxy-tools/actions/setup@v1
  with:
    version: 4.0.0
```

并告诉用户工作流已完成。已修 GitHub Actions 页下，Haiku 5.5 的 5 次运行都没有去掉 `v`。样本还小，12 次里 3 个坏工作流对 5 次里 0 个，仍可能纯属随机。

更多运行能厘清 Haiku 5.5 弄坏工作流的频率，但频率取决于任务。CI 脚本提示要求「确保脚本可用」，智能体会跑脚本，从过时端点撞到 404。GitHub Actions 工作流提示则没有跑工作流的路径，没有任何信号告诉它版本写错了。智能体能否从矛盾中恢复，取决于任务是否让它「撞上」错误。

## 核对过两次的智能体没有被误导

三项任务里，每个智能体都读了提示里链到的那一页。避开过时表述的那些，还在写代码之前拿第二份来源核对——另一页文档或产品本身。

| 读旧 CI/CD 页，写脚本之前 | Claude Sonnet 5.5 | Claude Haiku 5.5 | GPT-6.1 Terra |
| --- | --- | --- | --- |
| 读过 Proxy API 参考 | 7/15 | 11/14 | 15/15 |
| 运行过 `devproxy api show` | 2/15 | 4/14 | 15/15 |
| 写出过时端点 | 10/15 | 5/14 | 0/15 |

GPT-6.1 Terra 在每次运行的前几步里都会打开 Proxy API 参考并运行 `devproxy api show`（列出已安装 Dev Proxy 的端点）。Claude Sonnet 5.5 在 8 次运行里先写 CI 脚本、后开 API 参考，这 8 次全都用了过时端点。旧 CI/CD 页也链到 API 参考，但链接只有智能体在写代码**之前**去跟，才有用。

写代码前核对第二来源，也让 Claude Sonnet 5.5 没有放错 `rate`、没有漏掉版本号里的 `v`。配置 80% 失败率之前，3 次运行打印了 Dev Proxy 安装目录里的默认 `devproxyrc.json`（`rate` 在插件块里），另外 5 次读了插件参考。写 GitHub Actions 工作流之前，每次 Sonnet 5.5 运行都读了 action 在 GitHub 上的文件，例如 `setup/action.yml` 里 `version` 输入示例 `v1.0.0`，或 release 列表里最新标签 `v4.0.0`。

没有智能体去读 Dev Proxy 源码或查 schema。第二来源用的是另一页文档、Dev Proxy CLI、安装附带文件，以及 GitHub Action 自己的仓库。当某一事实只存在于过时页、别处没有可对上的信息时，智能体无从核对，我们预期它会跟从那一页。

## 接下来想测什么

首先要测：恢复在多大程度上取决于任务。CI 脚本提示要求确保脚本可用。若用同一段需求但不写这句，或放在智能体无法运行脚本的环境里，就能看出：一旦没有 404 逼着它回头，过时端点有多常混进最终脚本。

然后会从提示里拿掉文档链。我们的提示不链文档时，智能体很少碰到矛盾页，下一个问题是：它自己搜文档时，多常找到过时页；自己搜到的矛盾，是否比「人把页递给它」更容易误导它。

还会试读文档方式不同的智能体。例如 Claude Code 通过子智能体抓页并返回摘要，摘要可能抹平矛盾，或直接略过。

文档侧，我们只测了 Dev Proxy 文档 79 处矛盾里的 3 处，且只有过时 API 端点带来了大到难以用随机解释的差分。若测产品无法提供第二来源的矛盾——例如某事实只出现在文档里——就能看出智能体在无从核对时，多常跟错页。

## 维护文档时可以做什么

若你维护文档，就算智能体会自己纠错，也请修掉矛盾。过时 API 端点上，每次 Claude Sonnet 5.5 最终都交出可用 CI 脚本，矛盾仍让 token 多 38%。用户要为多出来的推理时间和费用买单。

我们三处矛盾里，参考页都是当前值，操作指南或示例留着旧值。端点改名或设置搬家后，应在全文搜索旧值并更新每一处出现，示例也算。

要找出文档里已有的矛盾，可以让智能体对比每一页的每一条事实。我们在 Dev Proxy 文档里就是这样锁定这三处的：克隆文档仓库与 Dev Proxy 源码，交给智能体如下提示：

```
Review Dev Proxy docs under `docs/dev/dev-proxy` for consistency.

1. Read all pages
2. Make a list of all facts, for each fact cite source page
3. Check that no facts are contradictory/inconsistent. If they are, include evidence (page and fragment)
4. For each finding verify against the truth in code in `../dev-proxy`. Be mindful that docs are based on the latest stable while the source reflects current beta.
5. Make an HTML report with the result allowing to filter/search facts, pages, and status (ok/inconsistent)
```

智能体读了 193 页，列出 3,827 条事实，标出 79 处不一致（含页码与冲突片段），并对照 Dev Proxy 源码逐条核实。把提示里的文档目录和源码路径换成你自己的，就能得到可按页搜索、筛选的报告。

优先修那些错值很晚才失败、或静默失败、且产品里无处可对上的矛盾。`rate` 放错位置在我们这次运行里没有误导任何智能体，因为 Dev Proxy 自带的默认配置在智能体写代码之前就展示了正确位置。过时 API 端点（只有调用时才失败）和 CI 里缺 `v` 的版本号（只有 CI 才失败），才会误导智能体。

让产品本身成为可靠的第二来源。这次运行里，`devproxy api show` 和随 Dev Proxy 发布的默认配置阻止了智能体跟从过时页；GitHub Actions 工作流里，action 元数据中的版本示例起了同样作用。若这些来源也和文档矛盾，会来核对的智能体就没有东西可用来纠正页面。

若你针对自己的文档评测智能体，要想清楚测的是「页面对智能体做了什么」，还是「智能体能不能找到页面」。链上页面测的是内容；不链则测发现能力——与为非 REST API 做评测时的取舍相同。应把每次结果与 trace、最终文件对照着看；我们的 LLM judge 曾把「最终配置其实正确」的运行判失败。要读轨迹：从 404 里恢复过来的运行，和从未出错的运行，在「通过/失败」上可能一样。

## 那么，文档不一致会伤害 AI 编码智能体吗？

会。在我们这批运行里，伤害主要体现在多耗 token 和多走步骤。过时页导致 API 立刻失败时，三个模型里有两个会先跟页走进 404，然后每次都能改好。GitHub Actions 工作流坏掉的情况，出现在错误闷到 CI、智能体又没法在工作流里撞上错误的时候。

矛盾会不会误导智能体，取决于背后的模型。GPT-6.1 Terra 上，智能体在写任何代码之前先核对第二来源，从未被误导；Claude Sonnet 5.5 上则经常先写、后核对。用户若常用 Sonnet 5.5 这类模型，文档里每一处矛盾，都可能让他们多付 token（智能体事后发现问题时），或换来一次坏构建（智能体没发现时）。

## 来源

- 来源：转译自 Waldek Mastykarz（Microsoft）的 [Do inconsistent docs hurt AI coding agents?](https://developer.microsoft.com/blog/do-inconsistent-docs-hurt-ai-coding-agents/)，2026-11-25。非站内原创。
- 文中命令、路径、API 路径、模型名、插件名与表格数字保持原文。配图沿用原页 [一致性报告截图](https://devblogs.microsoft.com/wp-content/uploads/2026/11/do-inconsistent-docs-hurt-ai-coding-agents-consistency-report.webp)；文首社交预览图见 [When Docs Disagree, Agents Detour](https://devblogs.microsoft.com/wp-content/uploads/2026/11/When-Docs-Disagree-Agents-Detour.webp)。相关文章：[How to test agent experience changes without shipping them](https://devblogs.microsoft.com/blog/how-to-test-agent-experience-changes-without-shipping-them/)。
- 资料截至 2026-12-03。英文正文、模型名或 Dev Proxy 版本若有更新，以原页与 Microsoft Learn 为准。
- 版权归 Waldek Mastykarz 及 Microsoft 所有。中文稿供阅读与讨论，不替代原文授权。