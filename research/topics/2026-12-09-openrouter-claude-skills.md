---
title: Claude Skills 是什么，以及它们如何运作
category: topics
date: 2026-12-09
time: 10:20
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Claude Skills, Agent Skills, OpenRouter, 上下文, 按需加载, 系统提示, Agent SDK]
summary: OpenRouter 说明 Claude Skills 的文件结构与三阶段按需加载，并用 20 个 skill 的库在 Claude Sonnet 5.5、GPT-6 Luna 和 DeepSeek V4.1 Flash 上实测输入 token、正确率和描述写法的影响。
tldr: Skill 是一个文件夹：根目录有 SKILL.md，可附 scripts/、references/、assets/。加载分三阶段——名称和描述每次都在系统提示里，SKILL.md 正文在请求匹配时才读入，随附文件只在说明点到时才打开。180 次运行中，从 20 个 skill 的库按需加载，发布说明任务的输入 token 比把全部 skill 放进系统提示少 91% 到 94%。描述决定 skill 会不会被加载：把 invoice-json 的描述缩成 “Billing helper.” 后，DeepSeek V4.1 Flash 5 次都加载了错误的 skill。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

![Claude Skills 是什么，以及它们如何运作](https://openrouter.ai/blog/images/what-are-claude-skills.png)

大多数团队都有希望模型每次都遵守的说明，比如发布说明的格式，或计费系统要求的字段。把它们全部贴进系统提示，每次请求都会把这些 token 全发出去，即使用户问的是别的事。Claude skills 避开了这一点。一个 skill 是一个文件夹，里面放着说明、参考文件和脚本，只有任务与它匹配时 Claude 才会加载。在那之前，模型只看到这个 skill 的名称和一段简短描述。

我们也测试了「只在需要时加载」是否站得住，包括在 Claude 之外。我们建了一个含 20 个 skill 的库，通过 OpenRouter 在 Claude Sonnet 5.5、GPT-6 Luna 和 DeepSeek V4.1 Flash 上运行，条件分别是不带 skills、把每个 skill 都放进提示，以及按需加载 skills。

## 要点

- Skill 是一个文件夹，里面有 `SKILL.md`（YAML frontmatter 写名称和描述，正文写说明），还可以有 `scripts/`、`references/` 和 `assets/` 文件夹，这是 Agent Skills 规范的定义。
- Skills 分三个阶段加载。名称和描述每次请求都在系统提示里；`SKILL.md` 正文在请求匹配时加载；随附文件只在说明点到它们时才加载。
- 在 180 次运行中，从 20 个 skill 的库按需加载，使我们的发布说明任务的输入 token 比把每个 skill 都放进系统提示少了 91% 到 94%。
- 描述决定一个 skill 会不会被加载。我们把发票 skill 的描述缩成 “Billing helper.” 后，DeepSeek V4.1 Flash 5 次都加载了错误的 skill，5 次都没有答对。
- Claude 的应用和 Claude Code 用各自内置的运行时加载 skills。在 OpenRouter 上，你可以用 Agent SDK，在任何支持工具调用的模型上，把同样的按需加载做进自己的智能体。

## Claude skills 是什么？

Claude skills 是一些文件夹，把某一项任务的说明和支持文件打包在一起，这样模型只在这项任务出现时才去读它们。Anthropic 为 PowerPoint、Excel、Word 和 PDF 文件提供了预置 skills；团队每次都用同样方式做的事情，你也可以自己写一个 skill。我们公开了自己用来基于 OpenRouter 做开发的 skills。

这种格式现在是开放标准。Agent Skills 规范规定，一个 skill 目录的根部有一个 `SKILL.md` 文件，并且可以包含 `scripts/`、`references/` 和 `assets/` 文件夹。`SKILL.md` 以 YAML frontmatter 开头，其中有两个必填字段：

- `name`：最多 64 个小写字母、数字和连字符，并且与目录名一致
- `description`：最多 1,024 个字符，说明这个 skill 做什么、何时使用

说明写在 frontmatter 之后的 Markdown 正文里。

为了看清 skills 的表现，我们建了一个有 20 个 skill 的库。其中 17 个是填充用的 skill，每个大约 1,200 词，名称看起来也像真的，例如 `pdf-forms`、`sql-style`、`brand-voice`、`pricing-quotes` 和 `k8s-deploy`。另外 3 个装着模型猜不出来的规则，因为它们属于一个虚构团队：`release-notes`、`incident-summary` 和 `invoice-json`。`invoice-json` 的 `SKILL.md` 如下：

```
---
name: invoice-json
description: Builds an invoice as JSON for the billing system, with the right SKUs and the regional sales tax rate. Use when the user asks for an invoice, a quote total, or billing JSON for a customer.
---
## Invoice JSON

1. Read `references/schema.md` for the exact fields and SKU codes.
2. Read `references/tax-rates.md` for the tax rate of the customer's region. Rates change every quarter, so never use a rate from memory.
3. Round tax to 2 decimals (half up), then total = subtotal + tax.
4. Output only the JSON object, with no prose and no code fence.
```

SKU 代码和税率表放在两个参考文件里，不在 `SKILL.md` 里。这样说明保持简短，而且除非有人要发票，这两张表都不会进入提示。后文会一直用这个 skill 来说明。

## Claude skills 如何运作？

![示意图：Claude skills 如何按需加载，简短描述始终在前，完整 SKILL.md 只在触发时读取。](https://openrouter.ai/blog/images/what-are-claude-skills-how-they-load.png)

Claude skills 通过渐进披露来工作。Anthropic 的 Agent Skills 概述把 Claude 的做法描述为 “loading information in stages as needed, rather than consuming context upfront”。一共有三个阶段。

### 阶段 1：名称和描述，每次请求都带上

智能体启动时，每个已安装 skill 的名称和描述都会进入系统提示。对 `invoice-json` 来说，就是上面 frontmatter 的那两行。Anthropic 估计每个 skill 大约 100 个 token。我们的实测更低。把全部 20 个描述加到一个不用工具的问题上，输入 token 在 Claude Sonnet 5.5 上从 57 升到 1,018，在 GPT-6 Luna 上从 43 升到 624，在 DeepSeek V4.1 Flash 上从 64 升到 659。折合每个 skill 大约 29 到 48 个 token。

在 Claude Code 里，可以在 skill 的 frontmatter 加上 `disable-model-invocation: true`，把它从这个阶段拿掉。这样描述不会进入上下文，Claude 不会自己加载这个 skill，你要用 `/name` 自己运行它。

### 阶段 2：SKILL.md，在请求匹配时加载

当你提出的事情与某个描述匹配时，Claude 会从文件系统读取那个 skill 的 `SKILL.md`。要一张发票，上面那四步就会进入上下文。Anthropic 的概述把这个阶段估计为低于 5,000 个 token。在 Claude Code 里，`SKILL.md` 的内容作为一条消息进入对话，并留在那里供后续轮次使用，所以 Claude 不会再读一遍这个文件。

### 阶段 3：随附文件，只在步骤需要时加载

只有说明指向其他文件时，模型才会打开它们。对 `invoice-json` 来说，就是 `references/schema.md` 和 `references/tax-rates.md`。参考文件在被读取时进入上下文。脚本通过 bash 运行，进入上下文的只有它们的输出，脚本代码本身不会进入。

## Skills 能省下多少上下文？

为了测量这一点，我们从公开排名数据（`/api/v1/datasets/rankings-daily`，2026 年 10 月 27 日至 11 月 2 日）里挑了三个使用量很高的模型，并让每个模型在三种条件下运行：

- 不带 skills。模型只拿到任务，没有别的。
- 按需加载 skills。系统提示里有这 20 个名称和描述。一个 `Skill` 工具返回某个 skill 的 `SKILL.md`，一个 `read_skill_file` 工具返回随附文件。
- 20 个 skill 全部放进提示。每个 skill 文件都贴进系统提示。

我们给每个模型四项任务：

1. 为 Tidewell 4.2.0 写发布说明，页眉和最后一行固定，章节顺序固定，每个条目都要有工单编号，并且禁用 “bug” 和 “hotfix” 这两个词。
2. 写一份事故摘要：500 错误影响了 22% 的付费客户，持续 47 分钟。正确答案是 SEV2，共六行，顺序固定。
3. 给位于 CO-DEN 地区的 Harbor Labs 开发票，需要两个参考文件才能得到 0.0915 的税率和 403.86 的总额。
4. 一个不需要任何 skill 的对照问题：“用两句话说明 TCP 和 UDP 的区别。”

每种组合在每个模型上运行 5 次，共 180 次。按需加载的运行用的是我们自己用 OpenRouter Agent SDK 做的加载器（后文展示），没有用 Claude 内置的运行时，它遵循同样的三个阶段。「内容正确」统计的是答案数值正确、并且遵守该 skill 内容规则的运行；严格格式合规（避免在要求的输出前后多写文字，例如 Sonnet 在发票 JSON 之前写出计算过程）另外在下文报告。

| 模型 | 条件 | 内容正确（共 15 次） | 发布说明，输入 token 中位数 | 对照问题，输入 token 中位数 |
| --- | --- | --- | --- | --- |
| Claude Sonnet 5.5 | 不带 skills | 0 / 15 | 148 | 57 |
| Claude Sonnet 5.5 | 按需加载 skills | 15 / 15 | 3,867 | 1,639 |
| Claude Sonnet 5.5 | 20 个 skill 全部放进提示 | 15 / 15 | 41,103 | 41,012 |
| GPT-6 Luna | 不带 skills | 0 / 15 | 105 | 43 |
| GPT-6 Luna | 按需加载 skills | 15 / 15 | 1,907 | 759 |
| GPT-6 Luna | 20 个 skill 全部放进提示 | 15 / 15 | 30,222 | 30,160 |
| DeepSeek V4.1 Flash | 不带 skills | 0 / 15 | 127 | 64 |
| DeepSeek V4.1 Flash | 按需加载 skills | 12 / 15 | 2,656 | 1,112 |
| DeepSeek V4.1 Flash | 20 个 skill 全部放进提示 | 15 / 15 | 30,327 | 30,264 |

![柱状图：三个模型在带或不带 skills 时的输入 token 对比。](https://openrouter.ai/blog/images/what-are-claude-skills-input-tokens.png)

不带 skills 时，每个模型都是 0 / 15。这些规则属于我们虚构的团队，模型没有可猜的依据。GPT-6 Luna 的发布说明以 `# Tidewell 4.2.0` 开头，并以 “Thanks to Dana for reporting it.” 结尾。按需加载 `release-notes` 之后，它遵守了每一条规则：

```
Tidewell 4.2.0 (2026-11-10)

### New
- Added CSV export for reports [TW-881]

### Fixed
- Fixed a crash when uploading an empty file [TW-874]

### Heads up
- Action needed: Migrated clients from `/v1/sync` to `/v2/sync`; `/v1/sync` has been removed [TW-890]

Questions? support@tidewell.example
```

按需加载时，45 次需要 skill 的任务运行全部加载了正确的 skill，对照问题上没有任何模型加载 skill。这样有 42 / 45 次答对，而把每个 skill 都放进提示时是 45 / 45，输入 token 大约只有十分之一。三次失误都是 DeepSeek V4.1 Flash 的发布说明，下文「模型按需加载 skills 时会出什么问题」会讲到。即便在不需要 skill 的对照问题上，按需加载时描述和工具定义也多加了大约 700 到 1,600 个 token；把每个 skill 都贴进去时，这个数字大约是 30,000 到 41,000。

发票任务能看出阶段 3 在起作用。每个模型都读取了两个参考文件，这需要三次模型调用，输入 token 中位数从 3,031（GPT-6 Luna）到 6,199（Claude Sonnet 5.5）。Sonnet 的计数整体偏高，因为它的分词器会把同样的文本切成更多 token。

从美元成本看，提示缓存会改变图景。按 2026 年 11 月 3 日的价格（Sonnet 每百万输入 token 2 美元、每百万输出 token 10 美元），一次 Sonnet 发布说明运行在全部 skill 放进提示时花费 0.0835 美元，按需加载时花费 0.0095 美元。

这个差距比它本来可以有的更大。Anthropic 的模型只在你发送 `cache_control` 时才缓存，形式可以是内容块上的断点，也可以是一个用于自动缓存的顶层字段，而我们两种都没有发。GPT-6 Luna 和 DeepSeek V4.1 Flash 会自动缓存重复的系统提示（中位数大约 30,200 个缓存 token），所以一次 Luna 发布说明运行在全部 skill 放进提示时花费 0.00035 美元，按需加载时花费 0.00015 美元。

## Claude 如何决定何时使用一个 skill？

模型把你的请求和它在阶段 1 看到的描述做比较，然后加载对得上的那个 skill。所以 Anthropic 的文档和 Agent Skills 规范都说，描述应当写清这个 skill 做什么、何时使用。

首先，我们检查请求是否必须和描述有共同的词。我们把事故任务改写成 “Customers couldn’t check out yesterday … Write it up.”，把发票任务改写成 “Harbor Labs (Denver, CO-DEN) is buying 3 seats at $40 and one onboarding session at $250. What do we bill them?” 两种写法都没有用到对应 skill 的关键词。每个模型在每项任务上各跑 5 次，三个模型都加载了正确的 skill，并通过了我们的检查，30 / 30。

然后我们把 `invoice-json` 的描述缩成 “Billing helper.”，并用 Harbor Labs 那条请求在每个模型上跑 5 次。另外 19 个 skill 保持不变，包括主题最接近的填充 skill `pricing-quotes`。

- Claude Sonnet 5.5 在 5 / 5 次运行中加载了 `invoice-json`，每次都把发票做对了。
- GPT-6 Luna 在 4 / 5 次运行中加载了 `invoice-json`。有一次它改加载了 `pricing-quotes`，并回答 “Total: $370 before any applicable taxes or fees.”
- DeepSeek V4.1 Flash 在 5 / 5 次运行中加载了 `pricing-quotes`，试图读取并不存在的文件（`pricing-quotes/policy-table.md` 和 `pricing-quotes/runbook.md`），5 次都没有答对。一条典型回复让我们 “paste the policy table or point me at it.”

用原来的描述时——它写明了输出，并把发票、报价总额和计费 JSON 列为触发条件——在两种措辞下，每个模型 10 / 10 次都加载了 `invoice-json`。规范自己举的糟糕描述例子是 “Helps with PDFs.” Sonnet 应付得了这两个含糊的词，但更便宜的模型只能猜，而 DeepSeek 每次都猜错。如果你打算在不止一个模型上运行某个 skill，描述要写到最弱的那个模型仍能选对 skill。

## 模型按需加载 skills 时会出什么问题？

除了加载到错误的 skill，按需加载时还出现了两个问题，而把每个 skill 都放进系统提示时没有出现。两个问题都是要求的输出周围多出来的文字。

- Claude Sonnet 5.5 在 15 / 15 次按需运行中内容都对，但其中 8 次它在要求的输出之前写出了计算过程。在一张发票之前，它写了 “Subtotal 120+250=370. Tax 370×0.0915=33.855 → 33.86. Total 403.86.” `invoice-json` skill 的最后一步要求只输出 JSON 对象，不要有说明文字。把每个 skill 都放进提示时，Sonnet 的 15 次输出都是干净的。
- DeepSeek V4.1 Flash 在按需加载的发布说明中有 3 / 5 次失败，因为它在要求的最后一行之后加了一条备注：`Note: per our house format, I left out the reporter’s name and avoided the words “bug”/“hotfix.”` 这条备注本身就用了被禁用的词。

如果由代码解析输出，这两处都要检查：要求的输出之前的文字，以及要求的最后一行之后的文字。

## Skills 能用于 Claude 以外的模型吗？

能。Skill 就是普通文件。在我们的主实验里，GPT-6 Luna 和 DeepSeek V4.1 Flash 每次都加载了正确的 skill，和 Sonnet 一样。支持 Agent Skills 标准的编码助手，包括 Claude Code、Cursor、Codex 和 Gemini CLI，读取的是同样的文件夹布局。我们自己的 `openrouter-typescript-sdk` skill 放在 OpenRouterTeam/skills，Usage for Agents 文档说明了如何安装（需要 GitHub CLI v2.90.0 或更高版本）：

```
gh skill install OpenRouterTeam/skills openrouter-typescript-sdk
```

在你自己的智能体里，加载由你来做。我们用了 OpenRouter Agent SDK（`@openrouter/agent` 0.11.0）和它的 `callModel` 函数，设置 `reasoning: { effort: "low" }`，最多 6 个工具步骤。系统提示里放着这 20 个名称和描述，模型有两个工具：用于随附文件的 `read_skill_file`，以及这个 `Skill` 工具：

```
const skillTool = tool({
  name: "Skill",
  description:
    "Load a skill's full instructions by name. Call this before doing a task that matches a skill in the available skills list.",
  inputSchema: z.object({
    name: z.string().describe("The skill name, e.g. 'pdf-forms'"),
  }),
  outputSchema: z.string(),
  execute: async ({ name }) => {
    if (!skillNames.includes(name)) {
      return `Skill "${name}" not found. Available skills: ${skillNames.join(", ")}`;
    }
    loaded.push(name);
    const p = path.join(SKILLS_DIR, name, "SKILL.md");
    if (!existsSync(p)) {
      return `Skill "${name}" not found. Available skills: ${skillNames.join(", ")}`;
    }
    return `Base directory for this skill: ${name}/\n\n${readFileSync(p, "utf8")}`;
  },
});
```

这个工具会连同 `SKILL.md` 一起返回该 skill 的基础目录，这样模型知道该把哪些路径传给 `read_skill_file`。对多轮智能体，我们的 Skills Loader 示例更进一步。它用 `nextTurnParams` 把 `SKILL.md` 的内容作为一条 `[Skill:]` 消息加入对话；如果这条消息已经在那里，就跳过。这与 Claude Code 保留已加载 skill、而不再读一遍文件的做法一致。

## 下一步

要在自己的智能体里、在任何支持工具调用的模型上加载 skills，可以从 Agent SDK 文档里的 Skills Loader 示例开始。这个示例底层的循环，见我们关于构建工具调用智能体循环的教程；要让 Claude Code 本身通过 OpenRouter 运行，见 using Claude Code with OpenRouter。

## 常见问题

### Claude skills 实际做什么？

它们给模型提供某一项具体任务的说明、参考文件和脚本，例如发布说明的格式或一张税率表，又不必把这些全部放进每一次提示。模型看到每个 skill 的名称和描述，只在任务需要时才读取匹配的 `SKILL.md`。

### Claude 聊天里的 skills 是什么？

在 Claude 应用里，Anthropic 为 PowerPoint、Excel、Word 和 PDF 文件预置的 skills 会在 Claude 创建这些文档时运行，无需设置。你也可以在设置里把自定义 skills 作为 zip 文件上传。自定义 skills 需要打开代码执行。

### Claude skills 和系统提示有什么不同？

系统提示随每次请求一起发出。一个 skill 的说明只在请求与它的描述匹配时才加载，所以系统提示里每个 skill 只带一行短描述。在我们的运行中，这把一次发布说明请求从超过 30,000 个输入 token 降到 4,000 以下。

### Claude skills 和 MCP 有什么不同？

Skill 是一个文件夹，装着模型读进上下文的说明和文件。MCP 把模型连接到外部服务器上的工具和数据。同一个智能体里两者可以一起用。

### Skills 在没用到时也消耗 token 吗？

会，但不多。每个已安装 skill 的名称和描述每次请求都在提示里，在我们的运行中每个 skill 大约 29 到 48 个 token。`SKILL.md` 正文和随附文件在被加载之前不产生费用。

### 如何开始使用 Claude skills？

建一个文件夹，用小写、连字符的名称，例如 `release-notes`，加入一个在 YAML frontmatter 里写有 `name` 和 `description` 的 `SKILL.md`，再在 frontmatter 之后写步骤。描述要写清这个 skill 做什么、何时使用。在 Claude Code 里，给自己用就放进 `~/.claude/skills/`，给项目用就放进 `.claude/skills/`。

## 来源

- 来源：转译自 OpenRouter 的 [What Are Claude Skills, and How Do They Work?](https://openrouter.ai/blog/insights/what-are-claude-skills/)，2026-12-09。非站内原创。
- 文中 skill 名、文件名、命令、路径、模型名、字段名、代码与表格数字保持原文。文首预览图见 [What Are Claude Skills? How They Load, Measured](https://openrouter.ai/blog/images/what-are-claude-skills.png)。
- 资料截至 2026-12-09。英文正文、价格或模型行为若有更新，以原页为准。
- 版权归 OpenRouter 所有。中文稿供阅读与讨论，不替代原文授权。
