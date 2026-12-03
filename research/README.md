# 文章与分析（写作约定）

本目录是 TUARAN 长文内容的 Git 创作正本。新版内容存储改造上线后，新调研通过 D1 快照发布，不再依靠 `git push` 自动上线；代码改造目前尚未部署。

发布流程：把 Markdown 推到 `main`（纯内容提交用 `[CF-Pages-Skip]`），打开站长后台 `/admin/articles/research-import`，在「审批调研」里核对正文后点发布。修改或撤回也从该入口进行。须先应用 `migrations/0089_content_documents.sql` 并部署新版读取代码；Git 提交只保存创作正本，不会自动写线上数据库。

`data/content-archive.json` 固定迁移当日的历史归档范围。新文件不会自动加入静态目录、正文资产或旧 RSS；不要把扩充该清单当作日常发布方式。历史 URL 和评论/权益 key 保持不变。

> 作者统一为 **TUARAN**。选题、判断、取舍、编排和最终发布责任都由作者承担。
> Claude Code / Codex / 豆包 / Gemini 等只作为内部协助工具记录，默认不在前台逐篇展示。

---

## 目录结构

```
research/                     # 保留旧目录名，避免破坏链接和构建脚本
├── companies/                # 公司观察
│   └── 2026-05-15-anthropic.md
├── topics/                   # 专题（技术、产品、行业、观点……）
│   └── 2026-05-15-mcp-protocol.md
├── people/                   # 人物观察
│   └── 2026-06-05-dangnian-mingyue.md
├── templates/                # 自动化写作模板，不参与文章加载
│   └── a-share-company-research.md
├── drafts/                   # 未发布草稿，loader 不读取
│   └── report-source.md
└── README.md                 # 本文件
```

- `companies/` 用于公司观察（创业公司、大厂、被投企业等）
- `topics/` 用于专题文章（一项技术、一个标准、一个赛道、一个观点……）
- `people/` 用于人物观察（创作者、企业家、学者、公共人物等）
- `drafts/` 只放还不能发布的原稿。加载器、目录生成和措辞审计都只扫描 `companies/`、`topics/`、`people/`。草稿不要改名丢进这三个目录，否则会被当成正式调研。

## 文件命名

```
YYYY-MM-DD-<slug>.md
```

- 日期使用文章创建当日（北京时间），方便按时间排序
- `<slug>` 全小写英文/数字/连字符；公司名建议用域名主干（`anthropic`、`openai`、`bytedance`）

## Frontmatter（必填）

每篇 MD **必须**以 YAML frontmatter 开头：

```yaml
---
title: Anthropic 公司观察
category: companies          # companies | topics | people
date: 2026-05-15
time: 14:30              # 可选，北京时间 HH:MM；新调研建议填写，列表按日期+时间排序
tags: [AI, 大模型, 公司]
summary: 一句话概述本篇调研要回答的问题与结论。
tldr: 不写则回退用 summary；想突出与 summary 不同的一句话总结时填这里。
topic_type: market           # 仅 topics 用：industry | tech | product | market | thesis
subjects: [business_market]  # 建议填写；首项是卡片主分类，合法值见 lib/content/contentTaxonomy.js。未写时按 topic_type/tech_type 推断；topics 且 topic_type 为 thesis 且无合法 subjects 时前台会落到「人文与历史」。勿写未注册的别名（如 ai_llm、creator_economy）。
content_type: analysis       # opinion | analysis | engineering_case | build_log | practice | guide | fact_check | profile | archive | research
assistance: claude-code      # 协助工具：claude-code | cursor | codex | workbuddy | doubao | gemini | gpt | manual
model: claude-opus-4-7       # 底层模型 ID（可选，仅作内部记录）
show_assistance: false       # 默认不展示；多版本对照或确有披露必要时才开启
review_ready: false          # 人工完成原创性、证据、来源与风险复核后才能改为 true
ad_eligible: false           # 人工完成广告政策审查后才能改为 true
pv: 0                        # 阅读量（可选，列表页与详情页展示）
---
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `title` | ✅ | 列表页与详情页标题 |
| `category` | ✅ | `companies` 或 `topics`，必须与所在子目录一致 |
| `date` | ✅ | `YYYY-MM-DD` |
| `time` | ⭕ | `HH:MM` 或 `HH:MM:SS`（北京时间）；新文章建议填写。有则列表与 RSS 按日期+时间排序；旧文章无此字段仍只显示日期 |
| `updated` | ⭕ | 最后一次实质修改的 `YYYY-MM-DD`，或带明确时区的 ISO 时间，如 `2026-09-09T14:30:00+08:00`；不填写则修改时间回退到发布日期 |
| `tags` | ⭕ | 字符串数组，用于检索与归档 |
| `summary` | ⭕ | 一句话摘要，列表页展示 |
| `tldr` | ⭕ | 详情页顶部 TL;DR 框使用；不写则回退 `summary` 或正文首段 |
| `topic_type` | ⭕ | 仅 `topics` 用，二级类型：`industry` 行业 / `tech` 技术 / `product` 产品 / `market` 市场 / `thesis` 观点 |
| `subjects` | ⭕ | 面向读者的显式主题，填写 1–3 个稳定 ID，首项作为卡片主分类；省略时才按旧字段兼容推断，受控值以 `lib/content/contentTaxonomy.js` 为准 |
| `content_type` | ⭕ | 面向读者的内容形态；不写时会根据分类推断。真实项目落地用 `engineering_case`，本站建设与运营复盘用 `build_log`，避免与公司、人物和公共议题共用同一种研究包装 |
| `assistance` | ⭕ | 协助工具的内部记录。旧文章的 `source` 字段仍兼容读取；工具不是作者，也不决定公开内容类型 |
| `model` | ⭕ | 底层模型 ID，仅作内部追溯，不作为作者或文章来源 |
| `show_assistance` | ⭕ | 是否在前台展示协助信息，默认 `false`；多版本对照等确有必要的页面可设为 `true` |
| `review_ready` | ⭕ | 是否进入 AdSense 复审重点与验证脚本范围，默认 `false`。只有具备明确作者增量、可核验证据、来源与人工复核记录的内容才能开启；不影响 sitemap、RSS、llms、搜索索引或站内推荐 |
| `ad_eligible` | ⭕ | 是否进入人工广告白名单，默认 `false`；健康、金融、政治、儿童和互动内容完成政策审查前不得开启 |
| `pv` | ⭕ | 阅读量，填非负整数；不填时按 `0` 展示 |

> 📐 **阅读时长**由 loader 自动按字数估算（中文 ~300 字/分钟），不需要在 frontmatter 写。

### 发布与修改日期契约

- `date` 是首次发布日期，更新正文时保持不变；`time` 是可选的首次发布时间，按北京时间解释。
- `updated` 只在事实、结论、步骤或资料发生实质更新时填写。构建、部署、格式微调不自动修改它。
- 日期须为真实日历日期；精确的 `updated` 使用 `YYYY-MM-DDTHH:MM:SS[.SSS]Z` 或带 `±HH:MM` 偏移的同格式，拒绝没有时区的时间。不要另填隐含本地时区的字符串。
- 为兼容历史输出，仅日期值仍以 UTC 零点转换为机器时间；有 `time` 的发布日期使用 `+08:00`。只有日期时不声称知道实际发生时刻；同日需要精确区分先后时填写带时区的 `updated`。
- 缺失或非法 `date` 回退到文件名中的合法日期；两者都无效时不输出发布时间。非法 `time` 被忽略，仍保留合法日期。
- 非法或早于发布时间的 `updated` 被忽略，修改时间回退到有效发布时间；两者都无效时省略修改时间及 sitemap `lastmod`。若仅 `updated` 有效，可输出修改时间，发布时间仍省略。
- loader 统一输出 `publishedTime`、`modifiedTime`（UTC ISO），详情 Open Graph、JSON-LD 与 sitemap 使用同一字段；`updated` 保留通过校验的原始值。列表继续按首次发布时间排序。
- 不使用当前时间、部署时间或文件 mtime 补齐内容日期，重复构建应得到相同结果。

### 同题多版本

同一篇文章可用独占一行的 `<!-- variant:workbuddy -->` 分隔不同协助工具版本。
分隔符前的正文默认使用 `assistance` 指定的工具；后续版本 ID 对应
`lib/research/loader.js` 的 `VARIANT_LABELS`。设置 `show_assistance: true`，
详情页会显示版本切换，目录与正文同步更新；`?v=workbuddy` 可直达对应版本。
各版本独立保留来源与证据边界，作者仍统一为 TUARAN。

## 写作风格与审计（必读）

正文的唯一写作正本是 [`lib/research/researchStyleTemplates.js`](../lib/research/researchStyleTemplates.js)，在后台「写作方法论」（`/admin/books/research-methods`）可查看写作规范和调研风格。不要从本 README 或旧文章复述风格规则。

写作顺序固定为：**选风格 → 先列事实与来源 → 写结构分析 / 外部研判 → 跑措辞审计 → 人工复核。**

`review_ready: true` 不是“文章已经发布”的同义词。开启前必须同时满足：

1. 作者增量明确：包含亲历、代码、数据、截图、实测、独立模型或可辨认的专业判断；
2. 关键事实有一手来源；估算、推断和会改变结论的持续验证项已明确标注；
3. 标题、摘要和正文兑现同一个问题，没有批量模板痕迹或无关扩写；
4. 已完成人工事实复核、风险复核和页面阅读体验检查；
5. 健康、金融、法律、政治、儿童、转载档案和纯互动页面默认不得进入复审白名单。

`review_ready` 只控制 AdSense 复审重点与验证脚本范围，不控制 SEO 发现或索引；`ad_eligible` 继续控制审核通过后的实际广告投放。两者不得合并。

- 未指定时使用「默认分析风格」；人味、周刊解释、投研备忘、资料档案等风格按主题选用。
- 事实与研判必须分开。会改变结论的缺项才写入文末「持续验证」，不要补成结论，也不要单独做成大节；不会改变结论的缺口可以不写。
- 每个关键数字、日期、版本、价格都有来源，或明确标为估算。
- 所有文章共同遵守通用禁语。`不是 X，而是 Y` 是内容创作铁律中的强制禁用句式，直接陈述结论或拆成两句事实。`npm run research:style-audit` 会扫描其它候选表达，最终仍需人工复核。

### 默认调研骨架

骨架是帮手，不是要填满的表格。决定判断的点写透，背景和缺项收短。

```markdown
## 一、先给结论
一句话结论 + 3–5 个已经能站住的要点。不要用缺项开场。

## 二、事实层
公开资料、时间线、基本信息。按重要性写，不必面面俱到。

## 三、结构分析
商业模式、技术链路、组织约束、利益相关方。写透真正卡住判断的那一层。

## 四、外部研判
基于前文事实的观察。点到为止。

## 五、信息来源与持续验证
先写来源和资料截至日期。
持续验证只保留会改变结论的缺项，短列表即可。
```

普通文章直接从核心结论、文章原文、具体问题 / 事实或作者亲历场景开始。不要在顶部放"写在前面：资料口径与观察立场"或"信息来源说明"。

### 可视化图表

站点已内置内嵌 SVG 图表组件，写调研时可以直接复用。既有组件覆盖不到的可视化形态，**可以新建组件或引入图表库**；新增部分仍遵守 `docs/specs/site-design-language.md` 的明暗主题与可访问性要求，以及 `AGENTS.md` 的运行时约束。

内嵌 SVG 图表的写法是在正文需要位置插入一个带 `research-inline-diagram` 类的 `figure`，内含 `svg`，可选 `figcaption`：

```markdown
<figure class="research-inline-diagram">
<svg viewBox="0 0 720 320" role="img" aria-label="图表内容概述">
<rect x="24" y="40" width="200" height="60" rx="8" fill="#E6F1FB" stroke="#185FA5" stroke-width="0.5"/>
<text x="124" y="76" text-anchor="middle" font-size="13">节点文字</text>
</svg>
<figcaption>图 1：这张图说明什么</figcaption>
</figure>
```

渲染器会给这类 `figure` 自动加点击放大，明暗主题各有样式，无需额外脚本。内嵌 SVG 图表的约束与理由：

- **标签、属性走安全白名单**，实现见 `lib/research/markdown.js` 的 `SAFE_DIAGRAM_TAGS` / `SAFE_DIAGRAM_ATTRS`。可用 `svg / g / defs / rect / circle / ellipse / line / polyline / polygon / path / text / tspan / marker / linearGradient / radialGradient / stop / figure / figcaption`。渐变与多边形所需的 `points`、`offset`、`stop-color`、`stop-opacity`、`gradientUnits`、`gradientTransform`、`spreadMethod`、`fx`、`fy`、`fr`、`dx`、`dy`、`fill-opacity`、`stroke-opacity`、`fill-rule` 等属性已在白名单内。`style`、`href`、`xlink:href`、`src`、任何 `on*` 事件属性、`<title>`/`<desc>`/`<foreignObject>`/`<filter>`/`<script>`、`font-family`、`dominant-baseline`、`xmlns` 都不在白名单，带这些的整块图会被当成转义文本显示。`fill` 值可以是 `url(#id)` 引用 `defs` 里的渐变，但不能是 `javascript:` / `data:` / `vbscript:`。
- **统一色板优先用语义类**：`figure` 内可用 `sem-*` 系列语义色类（如 `sem-core`、`sem-good`、`sem-warn`、`sem-risk`、`sem-mute`、`sem-surface`、`sem-edge`），配色由 `app/globals.css` 统一维护，明暗各一套，契约见 `docs/specs/site-design-language.md`。需要精确控制时仍可用内联 `fill` / `stroke`，但要自行保证明暗两套都可读。
- **文字垂直定位用 `y` 基线加估算偏移**，不要依赖 `dominant-baseline`；对齐用 `text-anchor`，字号用 `font-size`，字重用 `font-weight`。多行文字用 `<tspan x="…" dy="…">`，不要用 `<foreignObject>`。多字节中文按约 13px `font-size` ≈ 13px 宽估算框宽，宁宽勿窄。
- **颜色保证明暗主题都可读**：优先浅色填充（如 `#E6F1FB`）配深色文字（如 `#0C447C`），避免深色填充配深色文字。箭头用 `<marker>` + `marker-end="url(#id)"`，`defs` 放在 `figure` 内。
- **图和正文共用一个事实口径**：图里的数字、日期、名称与正文及信息来源一致；不确定的推断标为推断，不把估算值画成确定结构。
- **一图一结论**：每幅图配 `figcaption` 讲清判断，`aria-label` 给读屏与放大视图简述；一张图只表达一层关系（结构、分工、时间线、流程择一），复杂关系拆成多张，别堆成一张大图。
- **先写能站住的事实，再决定要不要配图**。图服务于判断，缺图不影响结论时可不配；用来承载关键判断的图才值得做。
- **正文有内嵌图表时关掉自动氛围图**。frontmatter 设 `auto_images: false`，避免渲染层再从氛围图池抽一张无关的 Unsplash 图插进正文，与图表重复；这类外链图加载失败还会显示裂图。已有 `research-inline-diagram` 的调研按此处理。

#### 彩色语义标签与彩色表格

表格和正文里的分类、状态、量级用**成对语义标签**标注，写法与 `[!red]…[/!red]` 一致，颜色由站点统一维护，明暗主题各一套：

```markdown
| 层次 | 状态 | 判断 |
|---|---|---|
| 数据来源 | [!good]已核验[/!good] | 一手公开文本 |
| 估算值 | [!warn]待核[/!warn] | 区间口径，引用前回查 |
| 单点转述 | [!risk]高风险[/!risk] | 未见原始出处 |

关键结论落在 [!core]核心判断[/!core]，补充说明用 [!mute]次要[/!mute]。
```

可用类别只有 `core`（核心）、`good`（正向 / 已核验）、`warn`（提示 / 待核）、`risk`（风险 / 否定）、`mute`（次要 / 中性）。渲染成 `<span class="sem-tag sem-tag--类别">文字</span>`，标签内容会被转义，不解析内嵌 HTML；类别名不在清单内时整段按普通文本输出。配套样式见 `app/globals.css` 的 `.sem-tag` 与 `docs/specs/site-design-language.md`。

约束：

- **状态不能只靠颜色表达**。标签文字里要直接写出「已核验」「待核」「高风险」这类状态词；颜色只作辅助，读屏、灰度打印和深色模式下判断仍要成立。
- **一表一类语义**。一张表里语义标签承担的维度保持单一（都表示状态，或都表示分类），避免同一张表既标状态又标量级，读者无法从颜色反推含义。
- **汇总图仍守「一图一结论」**。信息密度更高的汇总大图挂 `research-inline-diagram`，表达的是同一层关系下的完整清单；跨层的派生、时间线、流程仍拆成各自的图，别把所有关系压进一张图。汇总图配一张语义表格承载逐项明细，图和表共用同一套事实口径。

### 边界说明

需要标明边界的说明，写成 frontmatter 之后、第一个标题之前的一条引用。渲染器会收成一行摘要并挪到文末，点开再看全文。

```markdown
> 适用范围：讨论的是健康成人在公开、被评价、结果不完全可控时的急性应激与表达表现。……不构成医疗建议。

> **风险与合规提示：** 资料用于理解产品机制，不构成投资、开户或法律建议。……
```

白名单标签（必须出现在引用开头，后接全角或半角冒号）：

- `适用范围`
- `风险与合规提示`
- `风险提示`
- `合规提示`（括号补充可保留，如 `合规提示（需自行核实最新法规）`）

用法：

- 只在省略后会误导、或涉及医疗、法律、投资、安全时使用。不要给每篇文章套一段。
- 用引用，不用二级标题，也不要写成「写在前面」「说在前面」「免责声明」「资料口径」。
- 一条引用说完；标签后直接写边界，不要再套一层「本文 / 本调研」。
- 稿件仍写在文首引用里；渲染器把这些说明从正文拆出，在文章页脚「注解」区展示（互动条与评论之间），不在标题下或正文开头露出。
- 正文里出现「缩小适用范围」或普通引语，不会折叠。
- 新增标签必须同时改 `lib/research/markdown.js` 的 `COLLAPSIBLE_NOTE_LABEL_RE`、对应测试和本段。不要临时发明标签。

医疗、法律、投资等必要风险提示，可能影响读者安全的说明，重大更正，以及会直接影响真实性的 OCR 错误或原文残缺提示，继续用上面的白名单。骨架可随风格和题材调整；资料档案、投研备忘等请以风格库对应配置为准。

---

## 一键生成（内部命令）

仓库内已配置 slash command，可直接：

```
/research-company anthropic
/research-topic mcp-protocol
```

让 Claude Code 按本约定生成 frontmatter 完整、章节齐备的 MD 并落到正确目录。

### A 股公司观察流水线

```bash
npm run a-share:sync
npm run a-share:pick
npm run a-share:status
```

- `a-share:sync` 更新公司池并重建 A 股上市公司名单文章。
- `a-share:pick` 返回下一家待调研公司；未完成的选题会优先重试。
- 完成文章后运行
  `npm run a-share:complete -- --code <证券代码> --file <文章路径>`。
- 通用模板位于 `research/templates/a-share-company-research.md`，模板版本随结构升级递增。
- 自动生成稿必须保持 `review_ready: false`，且不会自动提交或发布。

### 加密资产观察流水线

- 线上任务每天北京时间 01:30 刷新 CoinGecko 市值前 250 名，并选择尚未完成的最高市值币种。
- 专用模板位于 `research/templates/crypto-asset-research.md`，覆盖背景、发展、技术、用途、代币经济、市场、治理、安全、监管与风险。
- 草稿进入 `/admin/crypto-research` 复核；保持 `review_ready: false` 与 `ad_eligible: false`，不提供投资建议。

## 上线流程

```bash
git add research/
git commit -m "[CF-Pages-Skip] research: add <slug>"
git push
```

调研纯内容提交用 `[CF-Pages-Skip]`，不触发 Pages 部署。何时构建、何时跳过，以 `AGENTS.md` 与 `docs/runbooks/issue-first-workflow.md` 为准；含页面或运行时代码、且需要站长看过官方预览再说「合」的提交不加该标记。Git 提交用于保存创作正本。新版部署后，打开 `/admin/articles/research-import` 审批发布，无需等待 Pages 重建，也不用再导出 JSON；已部署的 A 股/加密资产专用发布入口会同步写入 D1。发布成功后访问：

- 列表页：<https://2aran.com/articles>（「文章与分析」入口）
- 详情页：`https://2aran.com/articles/research/<category>/<slug>`
  - 例：`/articles/research/companies/anthropic`（slug 为去掉日期前缀后的部分）
