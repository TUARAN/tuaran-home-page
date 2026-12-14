# SEO / GEO 现状审计与内容增长改造路线图

更新日期：2026-12-14
状态：A1、A2 已上线并经线上抽检；路由 SEO 审计（C2 的源码静态部分）已接入 CI；A3 结构化数据直出已上线（2026-12-14 调研详情抽检）；A4 首页 H1 与 canonical 已实现并通过完整构建验证，线上待抽检；A5 已完成 7 天真实请求核验，Cloudflare 放行设置待站长调整后复测；A6 已实现待跑 migration 0153；B1–B4、C1、C3、C4 未开始，C2 的线上检查部分未做
分析与后台路线图接入：GPT6-Astra（按站长要求署名）
适用站点：https://2aran.com
用途：内部审计、后续任务拆分与验收；不作为公开调研发布。

## 1. 目标与使用方式

站长目标：让新内容更快被搜索引擎和 AI 检索发现，提高有来源的引用、真人阅读、连续阅读与回访。

后续任务可引用：“按 docs/context/seo-geo-growth-roadmap.md 推进 A1”，一次完成一个可验证的改动。任务开始前复核当前实现，完成后在执行记录中补充日期、证据与剩余问题，再更新状态。

本记录保存 2026-09-08 的代码与线上抽样观察，不代表全站实时状态。路线图是建议执行顺序，不代表所有设计、平台设置或发布动作已获实施授权，也不承诺收录时间或流量增幅。

后台查看入口：`/admin/seo#growth-roadmap`，仅站长可见。后台构建直接读取本文件；勾选状态与正文更新后随部署同步，不在浏览器中另存一套进度。

现有正本保持不变：

- [AGENTS.md](../../AGENTS.md)：项目规则与发布约定。
- [内容信息架构](content-information-architecture.md)：分类契约、新访客、有效起点与事件口径。
- [UI / 交互审计路线图](ui-ux-audit-roadmap.md)：页面体验问题与复测清单；推荐、订阅等共同任务合并推进，避免重复建设。
- [内容层重构计划](content-layer-refactor-plan.md)：已有统一内容管线与复用方向。
- `lib/content/contentTaxonomy.js`、`lib/content/contentPipeline.js`：分类与统一内容实现；执行时以当前代码为准。
- 公开调研写作继续遵守 `research/README.md` 与当前生效风格；本记录不新增公开写作规范。

## 2. 审计范围与限制

已检查：仓库 SEO 与内容相关实现；线上首页、单篇调研的初始 HTML；线上 robots.txt、sitemap.xml、llms.txt；搜索结果样本；Google、OpenAI、Bing 和 IndexNow 官方说明。

运行 `npm run seo:audit`：4 项测试通过。该套测试主要覆盖索引策略与重定向，不能证明全站 SEO 合格。

未检查：Search Console / Bing 账户数据、Cloudflare 真实爬虫日志与 WAF 配置、真实阅读和留存报表、邮件实际送达、全路由状态码、移动端视觉与 Core Web Vitals。未向订阅接口提交邮箱，未更改线上配置。

## 3. 现状基线与发现

| ID | 状态与证据 | 影响与处理方向 |
|---|---|---|
| F1 | 线上 sitemap 共 327 个不重复 URL；搜索结果可找到 Codex 工程实践、智能体记忆等文章 | 已有发现基础；URL 数不是收录数，搜索出现也不证明 AI 稳定引用 |
| F2 | 已有 robots、RSS、llms.txt、文章 metadata、JSON-LD 实现及阅读埋点 | 优先完善现有链路，避免重复建设 |
| F3 | `lib/research/loader.js` 的条目未传递 `updated`；调研详情的 `dateModified` 读取此字段并回退到发布日期；sitemap 仅取发布日期 | 实质更新缺少一致日期信号，需要打通数据契约 |
| F4 | `app/(site)/sitemap.js` 和 `rss.xml/route.js` 未读取后台数据库发布文章；目录客户端另行获取动态内容 | 数据库文章没有进入这两个发现入口；其线上数量与实际遗漏清单待核实 |
| F5 | 抽检首页与调研的结构化数据位于 `self.__next_s` 队列，初始 HTML 未出现直接的 `script[type="application/ld+json"]` | 需要 JS 才生成标准标签；不执行 JS 的读取器可能不能直接提取。不能据此断言 Google 无法识别 |
| F6 | 抽检首页初始 HTML 未发现 H1 与 canonical | 补充语义与 URL 规范化；不单独归因为排名问题 |
| F7 | 首页部分主题入口是 `/articles?subject=…`；目录 canonical 为 `/articles` | 保留筛选去重策略，为重点主题另建有独立编辑内容的落地页 |
| F8 | 调研详情的普通专题推荐使用同 category 的前三篇，部分公司内容另有过滤 | 推荐可能不延续当前问题；优先复用统一内容管线的推荐能力 |
| F9 | 已有邮件订阅表单及 Buttondown 同步代码；未配置服务商时可只本地保存邮箱 | 不能把保存邮箱视为完成邮件运营；线上配置、发送、送达、退订待核验 |
| F10 | SEO 治理代码将搜索效果接入标为待办；已有多种流量与阅读统计 | 不能据代码状态推断站长没有外部报表；应核对数据访问与报表口径 |
| F11 | 线上 llms.txt 约 99 KB、260 行，主要列出专题与公司调研 | 可精简和改善入口覆盖，但属于低优先级辅助目录 |

主要代码入口：

- `app/layout.jsx`、`app/robots.js`、`app/(site)/page.jsx`
- `app/(site)/sitemap.js`、`app/(site)/rss.xml/route.js`、`app/(site)/llms.txt/route.js`
- `lib/research/loader.js`、`app/(site)/articles/research/[category]/[slug]/page.jsx`
- `app/(site)/articles/page.jsx`、`app/(site)/articles/ArticlesIndexClient.jsx`
- `app/(site)/components/ArticleFooterCta.jsx`、`NewsletterSignup.jsx`（同目录）
- `app/api/newsletter/route.js`、`lib/site/seoGovernance.js`、`lib/site/analyticsSources.mjs`
- `tests/seo/indexing-policy.test.mjs`

### 线上爬虫规则的解释

线上 robots.txt 在仓库规则之外包含 Cloudflare Managed Content，观测到 `search=yes,ai-train=no,use=reference`，以及 GPTBot、ClaudeBot、Google-Extended 等具体 agent 的禁止规则。未看到针对 OAI-SearchBot 的专门禁止项。

这不等于“禁止所有 AI 搜索”。OpenAI 的搜索爬虫与训练爬虫分开控制；robots 放行也不能证明 WAF 放行。后续应按目标平台的官方 agent 和 IP 验证规则检查真实请求，不以伪造 User-Agent 的成功请求作为充分证据，不为追求收录直接关闭全站防护。

2026-12-14 用真实请求复核（见第 9 节 A5 记录）：托管段里的 Baiduspider、KimiBot、PetalBot 是搜索类爬虫，被禁止后真实爬虫不再抓取；PerplexityBot 没有被 robots 禁止，却在边缘被托管规则拦截。robots 与边缘两层要分开判断。

## 4. 改造原则

1. 优先保证公开正文、链接、日期和结构化数据可直接读取。
2. 沿用统一内容标识与注册表；数据库与构建期内容去重，不另造平行内容系统。
3. 真实实质更新才修改日期，不以每日刷新日期制造新鲜度。
4. 重点主题页提供整理与阅读顺序，参数筛选页维持合理去重；不批量制造薄页面。
5. 主题推荐、资源动作与订阅围绕读者当前问题展开。
6. 搜索发现、AI 引用、真人访问、有效阅读和回访分别衡量。
7. llms.txt、特殊标记和关键词堆积不能替代原创价值与可抓取性。

## 5. 建议内容与板块方向

以下为待验证的编辑方向，不是新增分类契约。优先使用现有 subjects、series 和内容管线，是否新增主题按既有供给门槛判断。

| 主线 | 读者任务 | 内容资产 |
|---|---|---|
| AI 编程与 Agent 实践 | 安装、配置、排错、完成实际任务 | Codex / WorkBuddy、记忆、Skills、MCP、工程案例 |
| 前端与部署工程 | 做出可运行、可维护的项目 | Next.js、Cloudflare、发布、性能、故障复盘 |
| 技术创作者工作流 | 整理、发布和复用内容 | 写作工具、浏览器扩展、分发实践与效果记录 |

其他内容可继续保留，首页主要推荐位置先验证上述主线的效果。首个试点建议选择 Codex / Agent，整理已有 8–12 篇内容；具体清单在实施前按质量与相关性筛选。

### 内容资产

- 实践文章补充环境、版本、前提、验证步骤、结果与失败条件。
- 工具比较尽量使用同一任务和明确评价标准，区分实测与文档整理。
- 原始记录、可下载脚本、模板、检查表和持续更新的兼容性记录，提供访问与收藏理由。
- 长文可按“简短结论 → 适用条件 → 操作或比较 → 证据与限制”组织，不强制固定字数或 FAQ。
- 保留来源与核验日期，明确作者判断、产品事实与未验证事项。

### 页面组织

首页试验顺序：清晰定位 → 三条主题入口 → 精选入门 → 最近实质更新 → 工具与模板 → 订阅。最终布局需结合移动端检查和实际入口数据确定。

主题页包含：适用读者、入门顺序、常见任务、排错入口、可复用资源与最近更新；拥有独立标题、canonical、可读正文和可抓取内链。

文章末尾优先呈现：解决下一步问题的一篇内容、当前主题的实用资源、主题更新订阅。复用现有组件，避免把全部动作并列堆满页面。

### 宣传与回站

重点文章配套站内完整原文、平台短内容、可复用资料。先使用已有渠道小范围验证；外部分发链接指向对应文章或章节，必要时带统一来源参数，canonical 保持干净 URL。

平台短内容展示一个实际发现或结果；回站理由具体到配置、数据、模板、工具或后续更新。宣传发布由站长选择具体渠道与内容，不因本路线图自动发送外部消息。

## 6. 执行清单与验收

状态约定：下列未勾选任务均为未完成。阶段表示依赖顺序，不是承诺工期。

### A：先修发现链路

- [x] **A1｜高：真实修改日期。** 已上线（2026-09-09 实现，GPT6-Astra；2026-11-30 线上抽检：sitemap 调研条目 `lastmod` 为各自真实修改时间，例如 a-share-000031 为 2026-09-25T17:15）。frontmatter 契约见 `research/README.md`；loader 统一输出 `publishedTime` / `modifiedTime`，详情 metadata / JSON-LD 与 sitemap 复用。非法值安全回退或省略，不使用构建时间。已覆盖有更新、无更新、非法日期、时区与构建时钟变化样本。
- [x] **A2｜高：发现入口内容覆盖。** 已上线（2026-09-10 实现；2026-11-30 线上抽检：`/articles/published` HTTP 200，不执行 JS 即可读到 411 条文章链接，抽样的数据库文章 `blogger-future-community` 同时出现在 `/sitemap.xml` 与 `/rss.xml`）。复用 `listPublishedArticlePosts({ metadataOnly: true })`，仅查询 published 元数据；按详情页优先级排除静态同名 slug、调研重定向和日记旧入口，重复 slug 去重。`/sitemap.xml`、`/rss.xml`、`/articles/published` 通过 rewrites 共用一个 Edge 函数；目录提供普通 HTML 链接，公开数据库文章无需客户端 JS 即可发现。
- [x] **A3｜高：直接输出结构化数据。** 已实现，待部署（2026-11-29，Claude Code，#720）。新增 `lib/site/jsonLd.js` 的 `serializeJsonLd`（转义 `<` `>` `&` U+2028 U+2029，`JSON.parse` 结果不变）与 `app/(site)/components/JsonLd.jsx`；全站布局、调研详情、文章详情、年终总结、日记、富页面及 7 个工具 / 资源页从 `next/script` 或未转义 `JSON.stringify` 改为普通 `<script type="application/ld+json">`。已自带转义的其余页面未改动。`tests/seo/structured-data.test.mjs` 禁止回退。待上线后用官方富媒体结果测试抽检。
- [x] **A4｜中：首页基础元信息。** 已实现，待部署（2026-11-29，Claude Code，#720）。首页 `metadata.alternates.canonical = '/'`（根 layout 仍不设 canonical，避免子页继承）；首页加中英双语 `sr-only` H1，视觉不变。可见 H1 涉及首页设计，留待站长决定。
- [ ] **A5｜高：真实爬虫访问核验。** 核对目标平台、robots、Cloudflare 拦截与真实日志。验收：记录验证身份、时间、URL、状态及挑战情况；不足以确认的项目继续标为待验证。（2026-12-14 已完成一次 7 天核验，结果见第 9 节；待站长在 Cloudflare 放行百度、Kimi、PetalBot 与 PerplexityBot 后复测，复测确认真实爬虫返回 200 再勾选。）
- [x] **A6｜中：IndexNow 增量通知。**（2026-12-11 代码已实现，Issue #891：`scripts/indexnow-submit.mjs` + `.github/workflows/indexnow.yml` + `/api/automation/indexnow`，记录见后台 SEO 管理；需执行 migration 0153 后生效） 先核对外部是否已接入；仅在内容发布成功且 URL 可访问后通知实质变更。验收：密钥文件验证成功，去重、重试、响应记录齐全；提交成功与收录成功分开显示。

### A2 验收记录（2026-09-10）

- 静态盘点：公开站构建产物包含 331 条 sitemap URL、304 条 RSS 条目。保留原有静态文章、调研、富页面、资源等范围和过滤规则；静态 RSS 的全文、加密调研摘要边界及版本化 GUID 保持原样。动态发现只取 `article_posts`；不把 `content_index` 的手工登记记录视为公开正文凭据，不读取分享或私域数据。
- 构建与运行时：`sitemap-static/sitemap.js`、`rss-static.xml/route.js` 在构建期调用原有 loader；Edge 经 Pages `env.ASSETS.fetch()` 读取同一部署的 XML，再合并数据库文章。实现入口是 `app/(site)/discovery/[format]/route.js`，策略在 `lib/article/articleDiscovery.js`。静态资源读取方式依据 [Cloudflare Pages API](https://developers.cloudflare.com/pages/functions/api-reference/)。
- 缓存：静态 XML 使用 Pages 静态资源缓存，动态合并响应及 HTML 目录均 `Cache-Control: no-store`；不使用 Edge ISR 或 stale 缓存。数据库故障沿用现有访问封装的空列表降级，保留静态发现内容；静态产物无效不返回成功的空 feed。
- 验证：46 项相关测试通过；完整公开站 Pages 构建通过，Worker gzip 2.743 MiB（仓库预算 2.750 MiB）。本地隔离 D1 插入公开文章、静态同名文章和草稿后，HTTP 实测 sitemap 332 条、RSS 305 条且 URL 无重复；HTML 目录直接输出公开文章链接。公开测试文章改回草稿后，三个入口的下一次请求均不再包含该链接。
- 线上复核（2026-11-30）：已上线，见上方 A2 条目的抽检结果。
- 线上边界（2026-09-10 当时）：本次未部署。线上 `/api/articles` 读取结果为空；该 API 在 D1 不可用时也会返回空列表，因此不能据此断言线上数据库没有公开文章。部署后仍需以真实公开文章抽样确认。

### B：先做一条连续阅读路径

- [ ] **B1｜高：Codex / Agent 主题试点。** 整理 8–12 篇现有内容并设计独立主题页，具体 URL 在实现时确定。验收：有独立编辑价值，关键内容通过普通链接可达；遵守既有分类契约，不生成批量重复页。
- [ ] **B2｜高：相关推荐。** 复核并复用 `getRelatedContent()` 等已有能力，支持编辑精选或阅读顺序。验收：排除当前页、不可访问内容和重复项；抽查试点文章推荐能延续问题，记录推荐点击与后续阅读。
- [ ] **B3｜中：主题化订阅与资源动作。** 复用现有 CTA、订阅和资源组件。验收：入口清晰、操作可用，来源与主题可区分，移动端不阻挡正文。
- [ ] **B4｜高：邮件运营核验。** 核对配置、同步失败、本地保存、发送、送达和退订。验收：获授权的测试收件人走通链路；页面承诺符合实际能力，不能把本地入库误报成已完成发送能力。

### C：建立衡量与迭代

- [ ] **C1｜高：数据基线。** 核对 Search Console、Bing、已有 Umami / D1 数据与权限，能导出则先复用导出，无需先做大后台。验收：来源、时间窗口、分母和缺失值明确，至少按来源和落地内容拆分。
- [ ] **C2｜中：扩展 SEO 审计。** 增加代表路由的 HTTP / canonical / robots / 初始正文 / JSON-LD / sitemap 覆盖检查。验收：针对本次发现设置有意义的失败样本，保留线上检查时间与结果；通过不能解释为排名保证。
  - 部分推进（2026-09-14，`6fc94fc49`）：新增 `scripts/audit-route-seo.mjs`、`lib/site/staticPageRegistry.mjs` 与快照 `docs/seo/route-audit.snapshot.json`，CI 跑 `npm run seo:routes:audit`。它只读源码，检查路由登记、canonical、Open Graph、JSON-LD、noindex 与 sitemap 冲突，新增页缺 OG / JSON-LD 会让 CI 变红。HTTP 状态、初始正文与线上结果检查尚未实现，所以不勾选。之后各页补 OG / JSON-LD 与快照刷新属于日常维护，不对应清单新任务。
- [ ] **C3｜中：宣传试点。** 为试点文章准备短内容与资源，在选定渠道发布后比较有效访问和回访。验收：保留发布记录、来源参数、落地 URL 和实际转化，不以平台曝光替代站内效果。
- [ ] **C4｜低：llms.txt 整理。** 依据访问需求决定精简导航或补充入口。验收：链接有效、公开范围正确、维护成本可控；不把存在该文件当成收录成果。

第一批建议范围：A1–A4、C1。抓取与邮件核验可在取得相应数据后推进；B1–B4 构成首个内容增长试点。先完成有限范围验证，再决定扩大到更多主题或重排首页。

## 7. 指标与效果判定

继续沿用[内容信息架构](content-information-architecture.md)的有效起点、新访客、事件和评审口径；不在此复制另一套事件契约。

| 目标 | 观察指标 | 限制 |
|---|---|---|
| 内容发现 | 发布到首次已验证爬虫访问的时差 | 没有日志不能用提交时间代替 |
| 搜索效果 | 索引状态、曝光、点击、CTR | sitemap 数不是索引数，索引不保证曝光 |
| AI 可见性 | 支持平台的引用报告、被引用 URL、可识别来源访问 | 引用报告覆盖有限，不能将一次人工问答外推为全平台引用率 |
| 阅读与使用 | 既有有效起点率、有效阅读、资源动作 | 8 秒可见上报与 30 秒加滚动的有效起点不是同一指标；均不等于读完 |
| 连续阅读 | 推荐点击率、第二篇有效阅读会话占比 | 统一分母，排除自身测试和可识别自动流量 |
| 留存 | 订阅完成、邮件回访、7 / 30 日回访 | 匿名识别受清理存储和跨设备影响；等待观察窗成熟 |

先收集 2–4 周同口径基线。低流量按四周滚动窗口判断，记录样本量；足够流量时再采用随机实验。前后比较要标注内容更新和宣传渠道变化，不直接把所有增长归因于改版。不在缺少基线时设承诺型增长百分比。

## 8. 资料来源

以下来源用于解释机制，不代表平台保证本站被收录或引用；实施前检查是否已更新。

- [Google：AI features and your website](https://developers.google.com/search/docs/appearance/ai-features)：索引、预览与常规 SEO 仍适用，不需要专用 AI 标记。
- [OpenAI：Overview of crawlers](https://developers.openai.com/api/docs/bots)：搜索与训练 agent 分开管理，需同时考虑 IP 与基础设施放行。
- [IndexNow FAQ](https://www.indexnow.org/faq)：通知内容变更，提交不保证立即收录。
- [Bing：AI Performance](https://www.bing.com/webmasters/help/ai-performance-9f8e7d6c)：部分 AI 场景的引用可见性与数据范围。
- 线上抽样：[首页](https://2aran.com/)、[robots](https://2aran.com/robots.txt)、[sitemap](https://2aran.com/sitemap.xml)、[llms.txt](https://2aran.com/llms.txt)、[智能体记忆文章](https://2aran.com/articles/research/topics/agent-memory-mechanisms)。这些链接会随部署变化，不能替代历史快照。

## 9. 执行记录

| 日期 | 任务 | 状态 | 验证与说明 |
|---|---|---|---|
| 2026-09-08 | 初次审计与建档 | 已完成记录 | 代码检查、线上抽样与官方资料核对；SEO 测试 4/4 通过。未实施网站改造，未读取效果报表 |
| 2026-09-08 | 后台路线图入口 | 已实现，待部署 | GPT6-Astra 分析与改造；本地 Next.js 页面 HTTP 200，9 个分节、14 项只读状态及署名通过检查；相关 lint 与 10 项索引策略 / 后台隔离测试通过。A1–C4 的实际改造仍未实施 |
| 2026-09-09 | A1 真实修改日期 | 已实现，本地验证通过，待部署 | GPT6-Astra；SEO 审计 12/12 通过，相关 lint 通过；本地调研页与 sitemap 均 HTTP 200，同一文章 Open Graph / JSON-LD / lastmod 时间一致。独立临时 Markdown 样本验证 loader 的修改、回退与非法值处理。未运行完整生产构建；扩展文章测试 1 项因 HEAD 正文已不含其断言的“原始来源超链接缺失”而失败，确认与日期修改无关，未改该正文或测试 |
| 2026-09-10 | A2 发现入口内容覆盖 | 已实现，本地验证通过，待部署 | 验收细节见第 6 节「A2 验收记录」 |
| 2026-09-14 | C2 路由 SEO 审计（源码静态部分） | 已接入 CI | `6fc94fc49`：路由审计脚本、静态页登记与快照；HTTP / 线上检查部分未做，C2 不勾选 |
| 2026-11-30 | 状态复核 | 已完成记录 | 对照 git 历史与线上 HTML 抽检：A1、A2 已上线；A3 文章 / 调研详情与站点级 JSON-LD 仍不在初始 HTML；A4 首页仍无 canonical 与 H1；未发现 A5、A6、B 组、C1、C3 的改动；`llms.txt` 2026-06 前已存在，C4 的按需整理未做。同日修复 `/checkin` 缺 OG / JSON-LD 导致的 CI 红灯（`7c82f61a2`） |
| 2026-11-29 | A3 结构化数据直出、A4 首页 H1 / canonical | 已实现，完整构建验证通过，待部署 | Claude Code，Issue #720；`npm run seo:audit` 30/30 通过；`npm run pages:build:public` 通过。扫描 217 个预渲染 HTML：JSON-LD 全部可解析，`self.__next_s` 中无 ld+json，无重复 Person；首页初始 HTML 含 H1 与 `https://2aran.com` canonical。调研详情、`articles/[slug]` 等 Edge 页面不在预渲染产物中，靠代码路径与源码扫描测试覆盖，部署后需线上抽检及官方工具验证 |
| 2026-12-14 | A5 真实爬虫访问核验 | 已核验，待站长调整 Cloudflare 后复测 | Claude Code。数据：Cloudflare GraphQL `httpRequestsAdaptiveGroups`，窗口 2026-12-07 至 2026-12-14，按 User-Agent 统计状态码、`securityAction`、`securitySource` 与来源 IP；OpenAI、Perplexity 按官方 IP 段 JSON 核对身份。结果：OAI-SearchBot 39,208 次，97% 返回 200，抽查 IP 均在 OpenAI 官方段内；ChatGPT-User 1,288 次、Claude-SearchBot 478 次、Claude-User 87 次均正常；Sogou 9,675 次、YisouSpider 7,890 次正常；Googlebot 3,612 次、bingbot 3,630 次正常，Googlebot 的 47 次拦截全部来自 185.177.72.x，为冒名请求。问题：PerplexityBot 75 次中 53 次 403，来源 18.97.9.96–103 在 Perplexity 官方段内，读取 robots.txt 放行，抓文章被 `firewallManaged` 拦截；Baiduspider 84 次全部来自非百度 IP（台湾 HiNet 等），真实百度爬虫遵守托管 robots 禁止规则，7 天内未抓取；KimiBot 0 次；Bytespider 只读 robots.txt。待办：站长在 Cloudflare AI Crawl Control 将 Baiduspider、KimiBot、PetalBot 改为 Allow（若屏蔽百度并非有意），定位并只放行 PerplexityBot 的拦截规则，可选在 Content-Signal 加 `ai-input=yes`；一至两周后用同一查询复测。限制：wrangler OAuth 令牌无权读取 Bot Management、WAF 规则集与 AI Crawl Control 配置，托管 robots 段由 AI Crawl Control 生成属推断；免费套餐不提供 ASN 字段，Claude、搜狗、神马 IP 未按官方段逐一验证；豆包、Kimi 回答实际依赖的爬虫未核实 |

后续每完成一项，记录任务 ID、改动范围、测试 / 线上验证、部署状态、相关提交（如有）与剩余风险。代码完成但未上线时明确写“待部署”，不可仅凭本地测试将线上问题标为解决。

## 10. AI 引用与客情证据

记录 AI 检索引用本站内容并带来真人主动联系的案例。来访者信息匿名，不记录昵称、联系方式或截图原图。一次人工问答不能外推为平台稳定引用率。

| 日期 | 平台 | 被引用页面 | 引用形态 | 客情结果 | 证据与限制 |
|---|---|---|---|---|---|
| 2026-11-25 | 腾讯元宝 | [企业短信怎么发：IP 消息、码号和通道生态](https://2aran.com/articles/research/topics/enterprise-sms-ip-messaging-code-numbers) | 元宝回答「运营商系（最接近亚马逊短信购物）· 5G 消息 / RCS Chatbot」一节，在「短板：iPhone 国内支持仍在推进……」处挂了本文链接 | 访客通过元宝结果页进站，再从文章作者卡加站长微信，主动询问是否做了 GEO | 站长私信截图留档（未入库）；没有拿到元宝原始提问词；服务端日志未核对来源 referrer；该文 frontmatter 仍为 `review_ready: false` |

飞轮链路：调研落盘 → sitemap / llms.txt 可抓取 → AI 回答引用为信息源 → 读者点链接进站 → 作者卡转化为私信。下一次出现同类案例时，补全提问词和来源访问日志。
