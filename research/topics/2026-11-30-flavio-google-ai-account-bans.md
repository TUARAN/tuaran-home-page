---
title: Google Antigravity 和 Gemini Neon：哪些行为会封号，怎么降低风险（Flavio Copes 全文转译）
category: topics
date: 2026-11-30
time: 10:50
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Google, Antigravity, Gemini Neon, Gemini, 账号封禁, 服务条款, ACP, Flavio Copes, 全文转译]
summary: Flavio Copes 2026-11-29 的全文中译：围绕 Antigravity 与 Gemini 订阅的封号讨论里，条款实际禁止什么、哪些用法官方允许，以及怎样把风险从主账号上拆开。
tldr: 条款点名禁止的，是用第三方套件或代理去吃 Antigravity 的 OAuth。官方应用、交互式 agy，以及拉起正版 agy acp 的 ACP 客户端是允许的；第三方智能体应走 Gemini API 密钥。Noah 的封号后来被说明与 Antigravity 无关，但主 Google 账号和编程订阅绑在一起，误伤成本仍然很高。
assistance: 译文助手
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

> 适用范围：译自作者对公开条款、FAQ、论坛回复与开发者讨论的整理，不构成法律意见或账号申诉建议。Google 条款与执行口径以当时官方文本为准。

原文为 Flavio Copes 于 2026 年 11 月 29 日发表的 [Google Antigravity and Gemini Neon: what gets accounts banned (and how to stay safe)](https://flaviocopes.com/google-ai-account-bans/)。全文按原文顺序译出，外链保留英文出处；括号里的译注是译者补的说明。讨论仍建议在原文底下进行。

[Gemini 4 Neon](https://flaviocopes.com/gemini-4-neon-review/) 眼下是最强的编程模型之一，[Google AI Ultra](https://flaviocopes.com/google-ai-ultra/) 又把大量配额和附带权益打进一个套餐里。

可不少开发者连订阅都不敢用了。

让人怕的，远不止被限速，或者丢掉一个编程工具。已经有人看到**整个 Google 账号**被停用。这个登录入口通常还管着 Gmail、Google Drive、相册、银行登录，以及多年积下来的个人记录。

## 为什么现在人人都在谈 Google 账号被封

2026 年 11 月 28 日，[Noah（@itsnoahd）](https://x.com/itsnoahd/status/2126815531189596363) 发了一张截图：他的 Gmail 地址上，出现了 Google 完整的账号停用页面。

页面上的说明是：这个账号看起来像是与多个其他账号一起创建或使用，从而违反了 Google 政策，可能由计算机程序或机器人操作；账号将从 2027 年 10 月 24 日起进入删除考虑。

这条帖子很快在 X 上的开发者圈子里传开。

[Steve Ruiz（@steveruizok）](https://x.com/steveruizok/status/2126838911620256243) 转帖时只写了一句：

> im actually terrified of using my gemini sub
>
> （说白了：我现在真有点不敢用自己的 Gemini 订阅了。）

[Morgan Linton（@morganlinton）](https://x.com/morganlinton/status/2126870379717386610) 解释了自己为什么决定，先等 Google 把这件事理顺，再碰 Antigravity 和 Neon：

> If you get banned from Claude, Grok, Codex, etc. you just lose access to a coding tool, not your personal email that your whole life is connected to.
>
> （Claude、Grok、Codex 被封，丢掉的只是编程工具；Google 被封，搭上的是和整个生活绑在一起的个人邮箱。）

我也一样。我按服务条款使用 Antigravity 和 Neon，只希望别触发封禁，因为丢掉主 Google 账号会是大麻烦。

### 补充：Noah 的账号已经解封

2026 年 11 月 29 日稍晚，[Noah 发了更新](https://x.com/itsnoahd/status/2127063986550034473)：账号已经恢复，封禁原因不是 Antigravity。

他有一段时间没用这个 Google 账号，后来在上面激活了一份获赠的试用期，这两件事叠在一起，触发了 Google 的自动欺诈信号。

在 Google DeepMind 做 Antigravity 的 [Varun Mohan（@_mohansolo）](https://x.com/_mohansolo/status/2127065492393431175) 转了 Noah 的帖子，并确认：

> Just to make clear what happened here: the account ban was related to account inactivity and trial activation after a long time and not Antigravity usage.
> Will continue to take these cases very seriously and hope the clarification clears up the narrative!
>
> （先把事实说清楚：这次封号和账号长期不用、之后又激活试用有关，与 Antigravity 的使用无关。我们会继续认真对待这类情况，也希望这则说明能把外面的说法扳正。）

如果你担心的是「正常使用 Antigravity 导致了 Noah 被封」，这条说明能让人松一口气。即便如此，X 上的反应已经说明：开发者对把编程订阅绑在主 Google 账号上有多不安。Google 给 Antigravity 写下的规则，仍然值得先弄清楚。

## Google 的服务条款到底禁止什么

围绕 Antigravity 的这轮执行，大多是因为开发者把第三方运行框架、代理，以及自动切账号的工具，用 Antigravity 的 OAuth 令牌接到了 Google 后端。

Google 把这条规则直接写进了 [Google Antigravity 附加服务条款](https://antigravity.google/terms) 第 6 条：

> You must not abuse, harm, interfere with, or disrupt the Service. This includes, but is not limited to, using the Service in connection with products not provided by us. Using third party software, tools, or services to access the Service (e.g. using OpenClaw with Antigravity OAuth) is a breach of this Agreement. Such actions may be grounds for suspension or termination of your Antigravity and/or Gemini CLI accounts.
>
> （不得滥用、损害、干扰或破坏本服务。这包括但不限于，将本服务与非由我们提供的产品一起使用。使用第三方软件、工具或服务访问本服务，例如用 OpenClaw 搭配 Antigravity OAuth，即构成违反本协议。此类行为可能成为暂停或终止你的 Antigravity 和／或 Gemini CLI 账号的理由。）

译注：条款以英文原文为准，上面中文只作阅读对照。

![Google Antigravity 附加服务条款第 6 条：禁止用 OpenClaw 这类第三方软件搭配 Antigravity OAuth](https://images.flaviocopes.com/google-ai-account-bans/antigravity-terms-oauth.webp)

[官方 Antigravity FAQ](https://antigravity.google/docs/faq/) 写得更具体。它直接点了 **Claude Code、OpenClaw 和 OpenCode** 的名，又加了一条关于无头模式（`agy -p`）和轮换账号的规则：

![Antigravity FAQ：说明第三方软件不能使用 Antigravity 登录，以及封装 agy 无头模式、轮换账号均不受支持](https://images.flaviocopes.com/google-ai-account-bans/antigravity-faq-third-party.webp)

这两张截图里有两个细节值得盯住：

- 第一，如果你想在第三方编程智能体里用 Gemini，Google 明确告诉你该用什么：**Gemini Enterprise** 账号，或 **Google AI Studio 的 API 密钥**。
- 第二，Antigravity 条款说，违规可能暂停或终止的是你的 **Antigravity 和／或 Gemini CLI 账号**。

恐惧就是从这里来的。

按字面看，违反 Antigravity 条款，按说只会让你没法再用 Antigravity 和 Gemini CLI。

实际操作里，Google 更大范围的自动反滥用系统，一旦认为你在做可疑的事，比如使用多个账号或使用机器人，仍可能停用整个 Google 账号。在申诉通过之前，你会被锁在所有相关服务之外。

## Gemini 订阅里，哪些能做、哪些不能做

再开一轮编程会话之前，最好先分清：Google 明文允许的是什么，违反服务条款的又是什么。

| 用法或工具 | Pro / Ultra 是否允许 | 原因 |
|---|---|---|
| Antigravity 应用、Antigravity IDE、agy CLI、官方 IDE 扩展、Antigravity SDK | 是 | 消费级套餐覆盖的第一方产品 |
| 在终端工作区或多路复用器里跑交互式 agy（Herdr、cmux、Rex、tmux、Ghostty、Paradev） | 是 | 只是在普通终端窗格里运行未修改的交互式 agy CLI |
| 官方 ACP 编辑器拉起 agy acp（Zed、JetBrains IDE、Android Studio、Xcode） | 是 | 写在 Google 的 ACP 指南里 |
| 控制面拉起真正的 agy acp 二进制（T3 Code、单账号下的 Orca、经 ACP 使用的 bb） | 是（Gemini 模型） | 通过 stdio JSON-RPC 运行 Google 未修改的 ACP 服务器 |
| 在个人脚本或 CI 里使用 agy -p 无头模式 | 是 | 面向单账号下的直接脚本和 CI |
| 把 agy -p 封装进第三方编程智能体或应用 | 否 | Antigravity FAQ 对消费级套餐写明不允许 |
| 第三方 OAuth 垫片和代理（OpenClaw、OpenCode、Pi 的垫片、经 Antigravity OAuth 使用的 Claude Code） | 否 | 直接违反 Antigravity 条款第 6 条 |
| 自动切账号，或多账号配额池化（包括 Orca 的多账号切换器） | 否 | FAQ 不允许，也和多账号机器人滥用信号对得上 |
| 在同一台机器上同时跑 2 个及以上付费消费级账号 | 否 | Google 支持警告：在反滥用系统看来，这和账号池化无法区分 |
| 手动退出一个付费账号，再登录第二个 | 字面上允许，实际有风险 | Google 论坛支持说允许，但同一台机器上仍有用户报告误伤 |
| 第三方智能体（OpenClaw、OpenCode、Pi、自建工具）搭配 Gemini API 密钥 | 是 | Google FAQ 建议的做法，经 Google Cloud 或每月 API 点数计费 |
| 通过 Google Cloud 项目或 Gemini Enterprise 使用 Antigravity 按量付费 | 是 | 适用 Google Cloud 服务条款，遥测关闭 |

这些请求在底层走的路，并不一样。

译注：原文此处有一张路径示意图。大意是：第一方 Antigravity 工具、在终端工作区里跑交互式 agy，以及拉起正版 `agy acp` 二进制的 ACP 客户端，都走受支持的路径；用 Gemini API 密钥的第三方运行框架，直接调用 Gemini API。第三方 OAuth 垫片和账号轮换器会绕开 Antigravity，可能带来停用或滥用标记。交互图见[原页](https://flaviocopes.com/google-ai-account-bans/)。

### 为什么 T3 Code 这类 ACP 工具，和 OAuth 垫片不是一回事

这件事我一度也很糊涂。因为在「和 Antigravity 一起用」的语境里，[T3 Code](https://flaviocopes.com/t3-code/)、Zed、JetBrains IDE、Xcode 等等，也常被说成「第三方软件」。

后来才发现，Google 在 `agy` CLI 里就带了一个官方的 **Agent Client Protocol（ACP，智能体客户端协议）** 服务器，命令是 `agy acp`，文档写在 [Other editors (ACP)](https://antigravity.google/docs/ide/extensions/acp/)。终端里可以直接看到：

```
agy --version
agy acp --help
```

![终端输出：agy 版本 1.5.17，以及官方 ACP stdio 服务器 agy acp 的参数](https://images.flaviocopes.com/google-ai-account-bans/agy-acp-help.webp)

ACP 客户端启动会话时，会在本地拉起 Google 自己的 `agy acp` 二进制，再用 stdio JSON-RPC 和它通信。智能体循环、工具、认证和遥测设置，仍然留在 Google 的 CLI 里面。

[Theo 在 X 上把差别概括成这样](https://x.com/theo/status/2124665075638411641)：

```
T3 Code -> Antigravity binary -> Google API (allowed)
Pi -> (fake antigravity shim) -> Google API (not allowed)
```

[Google 的 ACP 文档](https://antigravity.google/docs/ide/extensions/acp/) 里还有一个小细节：Gemini 模型可以在任何 ACP 客户端里使用；Antigravity 里的第三方模型（比如 Claude）只对 JetBrains IDE、Android Studio、Android Performance Analyzer、Zed 和 Xcode 开放。

### Herdr、cmux、Rex、Orca 和其他智能体管理器，分别算哪一类

如果你读过我写工作区管理器和多智能体工具的文章，可能会问：在这些工具里运行 `agy`，算不算被禁止的第三方软件。

只要你一直用同一个 Google 账号，它们可以分成两个相对稳妥的篮子。

第一类是终端工作区和多路复用器，比如 [Herdr](https://flaviocopes.com/herdr/)、[cmux](https://flaviocopes.com/cmux/)、Superlogical 的 [Rex](https://www.superlogical.com/)、[tmux](https://flaviocopes.com/tmux/)、[Ghostty](https://flaviocopes.com/ghostty/)，以及 [Paradev](https://flaviocopes.com/conductor-alternatives/#paradev-formerly-superset)。它们并不封装 Antigravity，也不会碰你的 OAuth 令牌。

它们只是打开一个普通终端窗格，在里面运行交互式 `agy` CLI，和你在 Terminal.app 里做的事一样。Herdr 对 Antigravity 的集成，只是读取终端屏幕底部，判断是在工作还是被堵住，并保存会话 ID 以便窗格恢复；Rex 从伪终端（PTY）读取 OSC 7501 状态转义序列；Paradev 只加了用于状态通知的生命周期钩子。

第二类是控制面，比如 [T3 Code](https://flaviocopes.com/t3-code/)、[Orca](https://flaviocopes.com/conductor-alternatives/#is-orca-a-good-conductor-alternative) 和 [bb](https://flaviocopes.com/bb-agentic-ide/)。它们通过 stdio JSON-RPC 连接 Google 的 `agy acp` 二进制（Orca 也可以在终端模式里直接跑普通的 `agy`）。

和 T3 Code 一样，它们经 ACP 拿到的是 Gemini 模型，拿不到托管在 Antigravity 里的第三方模型。

不过 Orca 有一个功能要小心。它内置了 Antigravity 多账号保险库和切换器，可以保存多个 Google 登录，并在某次对话碰到用量上限时，切换 `agy` 的当前账号。

如果你用的是消费级 Google AI Pro 或 Ultra，请只保留一个 Google 账号（或改用 Gemini API 密钥），不要用它的多账号切换器。在同一台机器上切换消费级账号，会重新掉进后文说的多账号轮换风险里。

[OpenCode](https://flaviocopes.com/opencode/)、[Pi](https://flaviocopes.com/pi/)、OpenClaw，以及 [Claude Code](https://flaviocopes.com/claude-code-guide/) 这类第三方编程运行框架，则是另一边。它们用自己的智能体循环替换 Google 的循环，所以应当用每月 Cloud 点数支撑的 Gemini API 密钥去连接，不要走 Antigravity OAuth 垫片。

### 付两份订阅、开两个账号，行不行

常见问题是：能不能在两个不同的 Google 账号上各买一份 Google AI Pro 或 Ultra，把配额翻倍。

答案取决于你怎么跑，而且 Google 的书面答复，和自动过滤器实际怎么动作，中间是有缝的。

在 [2026 年 10 月 19 日 Google AI 开发者论坛的一则回复](https://discuss.ai.google.dev/t/google-antigravity-using-two-separate-paid-google-ai-pro-accounts/190436) 里，Google 支持说：同一个人维护两个分别付费的账号，并通过官方登录流程**手动**退出一个、再登录另一个，是允许的。

在同一台机器上**同时**运行多个付费消费级账号，比如把两个或多个 Antigravity 账号并行接到 T3 Code，则是另一回事。在 [2026 年 11 月 16 日的论坛回复](https://discuss.ai.google.dev/t/tos-clarification-parallel-antigravity-acp-sessions-across-multiple-paid-ai-pro-accounts-in-t3-code/200536) 里，Google 支持说这不受支持：

> To our automated anti-abuse systems, multi-account concurrency on one host is indistinguishable from account pooling/rotation and risks automated account suspension.
>
> （对我们的自动反滥用系统来说，同一主机上的多账号并发，和账号池化／轮换无法区分，存在被自动停用账号的风险。）

即便是在同一台电脑上手动切换，眼下也有实打实的风险。已有用户报告，[在官方 Antigravity 应用里刚切完账号，就遭到误伤封禁](https://discuss.ai.google.dev/t/false-positive-tos-ban-when-switching-accounts-in-official-antigravity-app-appeal-form-gives-zero-room-to-explain/200651)。

如果你觉得一份订阅不够用，[Google 的 Antigravity Plans 指南](https://antigravity.google/docs/plans/) 里写明的更稳妥做法，都还是留在同一个账号里：打开 **AI Credit Overages**（5 小时或每周配额用完后再买额外点数），升一档（从 Pro 到 Ultra 5x 或 Ultra 20x），或者把溢出的请求转到由每月 Cloud 点数支撑的 Gemini API 密钥上。

## Google 说 12 月 2 日会有变化

眼下 Google 这边在 X 上有两个承诺，都来自做 Gemini、Google AI Studio 和 Gemini API 的 **Logan Kilpatrick**（`@OfficialLoganK`）。

先是 2026 年 **11 月 20 日**，[Kun Chen（@kunchenguid）写道](https://x.com/kunchenguid/status/2123643593688822222)：Gemini 4 Neon 用起来像呼吸到新鲜空气，Google 只需要让大家能在任意运行框架里使用自己的 Gemini 订阅。

[Logan Kilpatrick 回复](https://x.com/OfficialLoganK/status/2123657759896007035)：

> December 2nd we take the first step
>
> （12 月 2 日，我们迈出第一步。）

随后在 2026 年 **11 月 29 日**，就在 [Steve Ruiz 说自己不敢用 Gemini 订阅](https://x.com/steveruizok/status/2126838911620256243) 的评论区里，[Logan Kilpatrick 回复](https://x.com/OfficialLoganK/status/2126866427235934325)：

> don’t be, we will fix, you have my word
>
> （别怕，我们会修好，我向你保证。）

大约一小时后，同一条讨论里又有开发者说自己先不试了，[Logan 跟了一句](https://x.com/OfficialLoganK/status/2126880865867501939)：

> my email is [Lkilpatrick@google.com](mailto:Lkilpatrick@google.com) if you ever run into any issues, but will make sure we root cause this and fix
>
> （遇到问题可以写信给 Lkilpatrick@google.com。我们会把根因查清，并修好。）

平心而论，Google 团队眼下展现出不少善意和配合。他们显然知道这是真问题，我也相信他们会处理。

不过，12 月 2 日那次发布的具体内容，我们还不知道。「第一步」可能是官方支持某一家合作运行框架、提供一种范围受限的开发者令牌，或更新条款，并不等于一夜之间给所有第三方封装开绿灯。

在 Google 真正把变更上线、并更新 [antigravity.google/terms](https://antigravity.google/terms) 之前，仍应按今天书面条款执行。

## 眼下怎样降低风险

如果你不想把整份数字生活押在一个自动滥用分类器上，同时又想继续用 Gemini 4 Neon 和 Antigravity，比较现实的选择有 4 条：

| 方案 | 被标记后的波及范围 | 能否使用 Pro / Ultra 配额 | 能否搭配第三方运行框架 | 取舍 |
|---|---|---|---|---|
| 个人主 Google 账号 | 高（Gmail、Drive、Photos、各类登录） | 能 | 不能（仅限 Antigravity 与 ACP） | 如果你本来就把 Google One 和 YouTube Family 放在这个账号上，会比较方便 |
| 专门另开的次要 Google 账号 | 低（与主 Gmail 隔离） | 能（需要单独买套餐） | 不能（仅限 Antigravity 与 ACP） | 要另付一份，或把权益拆到两个账号上 |
| 经 Google AI Studio 使用的 Gemini API 密钥 | 低（范围限于 API／计费项目） | 使用每月 API 点数 | 能 | 每月点数用完后按 token 付费 |
| Google Cloud 按量付费或 Gemini Enterprise | 低（适用 Google Cloud 条款，范围在组织／项目） | 不用消费级配额 | 能（经 API 或 Enterprise） | 按 token 计价或付 Enterprise 席位费，遥测始终关闭 |

我眼下会建议先做这些事：

- **订阅只走官方入口。** 用 Antigravity 应用、Antigravity IDE、`agy` CLI、官方 IDE 扩展，或运行未修改的 `agy acp` 二进制的 ACP 客户端。如果是刚接触官方应用，我写过[完整的 Google Antigravity 指南](https://flaviocopes.com/antigravity/)（也可离线阅读免费的 [Antigravity Handbook](https://flaviocopes.com/ebooks/antigravity-handbook/)）。
- **不要用 OAuth 垫片和账号轮换器。** 别把 Antigravity 的 OAuth 会话插进 OpenClaw、OpenCode、Pi 的垫片或代理池，也不要写脚本轮换多个账号。这些正是 Google 点名说的模式。
- **第三方工具，用套餐里自带的 API 点数。** Google AI Pro（每月 10 美元）和 Google AI Ultra（5x 每月 40 美元，20x 每月 100 美元）都包含可在 Google AI Studio 领取的每月 Google Cloud 点数。具体步骤我写在 [如何用 Google AI Ultra 领取免费 Gemini API 点数](https://flaviocopes.com/google-ai-ultra-api-credits/)。从这个项目拿到的 API 密钥，可以干净地用在任何第三方运行框架里，或配合 [Gemini API CLI](https://flaviocopes.com/gemini-api-cli/)，不必碰 Antigravity OAuth。
- **如果是新买套餐，可以考虑另开一个 Google 账号。** 还没买 Pro 或 Ultra，也不需要把 30 TB 的 Drive 空间放在主 Gmail 上，就把编程订阅放到专用 Google 账号里，主邮箱和网盘就不必落在波及范围内。
- **别把单点故障留在 Gmail 里。** 不管你用哪套 AI 工具，密码管理器不要只放在 Chrome 里，偶尔用 Google Takeout 导出备份，并确保关键账号有不依赖同一个 Gmail 地址的恢复方法。

## 我自己现在怎么安排

我在自己的 Google 账号上付了 [Google AI Ultra](https://flaviocopes.com/google-ai-ultra/)，每天都通过官方 Antigravity 运行时和 [T3 Code](https://flaviocopes.com/t3-code/) 使用 Gemini 4 Neon。我完全待在服务条款里面：没有第三方 OAuth 封装，没有把 `agy -p` 包进其他运行框架，也不在账号之间切换。

当我想从自己的脚本，或从 Antigravity 之外的工具调用 Gemini 模型时，我会使用付费档的 Gemini API 密钥，背后是 Ultra 套餐里每月 100 美元的 Cloud 点数。

即便我每条规则都遵守，把个人 Google 账号和编程订阅绑在一起，还是让我不踏实。丢掉一个编程工具只是麻烦；丢掉主 Google 账号，就是灾难。

我会密切关注 Google 在 12 月 2 日会宣布什么。我最希望看到的，正是 Morgan Linton 要的那一项：有一种干净的办法，把 AI 开发者身份，从整个生活所依赖的个人 Google 账号上分开。

## 编者简评

这篇出现在 11 月 29 日至 30 日的舆情窗口里，背景是开发者社区集中讨论「用 Gemini／Antigravity 会不会把整个 Google 账号搭进去」。作者后补的更新很关键：Noah 那次停用，官方侧后来说明是长期不用再激活试用触发了风控，并点明与 Antigravity 使用无关。恐惧还在，是因为主账号的波及范围，比丢掉一个编程工具大得多。

对站内读者更有用的，是作者把「第三方软件」拆开了。封装 OAuth、轮换账号，和在终端里跑官方 `agy`、或拉起正版 `agy acp`，不是同一类做法。12 月 2 日 Google 会迈出哪一步，原文也写明了还不知道，发布前仍以书面条款为准。

## 信息来源与适用范围

- 一手来源：Flavio Copes，[Google Antigravity and Gemini Neon: what gets accounts banned (and how to stay safe)](https://flaviocopes.com/google-ai-account-bans/)，2026-11-29。
- 原文引用的条款与说明：[Google Antigravity Additional Terms of Service](https://antigravity.google/terms)、[Antigravity FAQ](https://antigravity.google/docs/faq/)、[ACP 文档](https://antigravity.google/docs/ide/extensions/acp/)、[Antigravity Plans](https://antigravity.google/docs/plans/)，以及文内给出的 Google AI 开发者论坛回复和 X 帖。二级引用未逐条复核最新版本。
- 原文中的路径示意图未在本站重绘，请到原页查看。
- 资料截至 2026-11-30。英文正文或条款若有更新，以原文和 Google 官方页面为准。
- 版权归 Flavio Copes 所有；本站为全文中译并附编者简评，不替代原文授权，也不构成法律、合规或账号申诉建议。
