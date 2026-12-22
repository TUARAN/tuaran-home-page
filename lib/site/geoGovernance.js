// GEO（Generative Engine Optimization，生成式引擎优化）治理口径
// 与 seoGovernance.js 并列：SEO 回答「能不能被搜索引擎收录」，GEO 回答「会不会被 AI 答案引用」。
// 这里只放可审计的口径与静态策略；任何真正改变线上输出的动作仍走代码评审。

export const GEO_STRATEGY_LAYERS = [
  {
    id: 'ai-entry',
    name: 'AI 检索入口',
    scope: 'robots 里的 AI 抓取策略、llms.txt、Sitemap 与 Cloudflare 边缘放行。决定 AI 拿不拿得到页面。',
    source: 'GEO_AI_CRAWLER_POLICY → app/robots.js · app/(site)/llms.txt/route.js · app/(site)/sitemap-static/sitemap.js（/sitemap.xml 经 /discovery/sitemap）· Cloudflare AI Crawler policies',
    status: 'fragmented',
    owner: '平台层',
    rules: [
      '检索类（OAI-SearchBot、PerplexityBot、Claude-SearchBot、Applebot）必须放行，拦一个就少一个 AI 入口',
      'Cloudflare 边缘策略优先于 robots.txt；两边口径必须一致，否则改完 robots 也不生效',
      'llms.txt 只列真实可访问的入口，坏链比不列更糟',
    ],
  },
  {
    id: 'entity',
    name: '实体与身份',
    scope: 'Person / WebSite 结构化数据、@id 与 sameAs 指向的跨平台主页。决定 AI 是否确认「涂阿燃是这个人」。',
    source: 'lib/site/siteEntity.js（Person / WebSite @id）· app/(site)/layout.jsx · lib/site/contactChannels.js · 文章、调研、富页面用 personRef() 引用',
    status: 'established',
    owner: '实体注册表',
    rules: [
      '姓名、头像、一句话简介在站内、掘金、GitHub、小红书等渠道保持同一口径',
      'sameAs 只指向本人可控主页，不指向转载页或聚合站',
      '同一实体全站只定义一次，其余页面用 @id 引用',
    ],
  },
  {
    id: 'extractable',
    name: '可抽取内容',
    scope: '答案胶囊、问句标题、对比表格、FAQ 区块与自包含句式。决定 AI 能不能整段拿走引用。',
    source: '文章详情模板 · lib/article · 调研详情模板',
    status: 'planned',
    owner: '内容生产',
    rules: [
      '每个 H2 下第一段 40–60 字给完整结论，再展开证据',
      '标题尽量写成用户会敲进 AI 的问句',
      '对比、参数、耗时一律用真表格，不用图片或长段落',
      '句子自带主语、实体与时间，脱离上下文仍成立',
    ],
  },
  {
    id: 'offsite',
    name: '站外佐证',
    scope: '出版作品、平台主页、原创数据在其他信源上的准确复述。决定 AI 在各处看到的事实是否一致。',
    source: '出版作品 ISBN · 豆瓣条目 · 掘金 / 知乎 / GitHub 主页',
    status: 'planned',
    owner: '站长',
    rules: [
      '一本书可核验的信息（ISBN、出版社、目录）优先于个人博客被引用',
      '同一事实不得存在两套口径；官网为母源，站外跟随',
      '原创数据（Codex 重置日历、实测账单）是最容易被引用的资产',
    ],
  },
  {
    id: 'citation-ops',
    name: '引用监测',
    scope: '问题库、周度复测、AI 引荐流量与引用来源记录。决定优化是否真的生效。',
    source: '本页问题库 · GA4 AI referrer · Cloudflare AI Crawl Control',
    status: 'planned',
    owner: 'SEO / GEO 管理台',
    rules: [
      '固定问题库复测，不凭感觉判断「AI 有没有提我」',
      '同时记四列：是否提及、是否给链接、引的是哪个页面、谁被引了',
      '无任何平台售卖 AI 引用位；承诺包上首页的一律排除',
    ],
  },
]

// AI 爬虫口径，robots.txt 的唯一来源（app/robots.js 直接读取本表）。
// 真实执行位置在 enforcedBy：Cloudflare 是边缘硬拦，robots.txt 只是建议；Cloudflare 控制台需按本表人工核对。
// agents 是写进 robots.txt 的 User-Agent token；bot 是管理台展示名。
export const GEO_AI_CRAWLER_POLICY = [
  { bot: 'OAI-SearchBot', agents: ['OAI-SearchBot'], behavior: 'Search', purpose: 'ChatGPT 搜索检索', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'ChatGPT-User', agents: ['ChatGPT-User'], behavior: 'Agent', purpose: '用户贴链接时抓取', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'PerplexityBot', agents: ['PerplexityBot'], behavior: 'Search', purpose: 'Perplexity 索引与引用', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Perplexity-User', agents: ['Perplexity-User'], behavior: 'Agent', purpose: '用户请求时抓取', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Claude-SearchBot', agents: ['Claude-SearchBot'], behavior: 'Search', purpose: 'Claude 搜索索引', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Claude-User', agents: ['Claude-User'], behavior: 'Agent', purpose: '用户请求时抓取', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Applebot', agents: ['Applebot'], behavior: 'Search', purpose: 'Apple Intelligence 与 Spotlight', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Googlebot / Bingbot', agents: ['Googlebot', 'Bingbot'], behavior: 'Search', purpose: '传统索引，也是 AIO 与 ChatGPT Search 的上游', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'DuckAssistBot', agents: ['DuckAssistBot'], behavior: 'Search', purpose: 'DuckDuckGo AI 答案引用', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'MistralAI-User', agents: ['MistralAI-User'], behavior: 'Agent', purpose: 'Le Chat 用户请求时抓取', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'GPTBot', agents: ['GPTBot'], behavior: 'Training', purpose: '模型训练', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'ClaudeBot', agents: ['ClaudeBot'], behavior: 'Training', purpose: '模型训练', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Google-Extended', agents: ['Google-Extended'], behavior: 'Training', purpose: 'Gemini 训练开关（不影响搜索收录）', decision: 'allow', enforcedBy: 'robots' },
  { bot: 'CCBot', agents: ['CCBot'], behavior: 'Training', purpose: 'Common Crawl 数据集', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Bytespider', agents: ['Bytespider'], behavior: 'Training', purpose: '字节系语料', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Meta-ExternalAgent', agents: ['Meta-ExternalAgent'], behavior: 'Training', purpose: 'Meta AI 语料与检索', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
  { bot: 'Amazonbot', agents: ['Amazonbot'], behavior: 'Training', purpose: 'Alexa / Amazon 语料', decision: 'allow', enforcedBy: 'robots + Cloudflare' },
]

/** robots.txt 用：按决策取 User-Agent token，保持与管理台同一口径。 */
export function geoCrawlerAgents(decision = 'allow') {
  return GEO_AI_CRAWLER_POLICY.filter((row) => row.decision === decision).flatMap((row) => row.agents)
}

export const GEO_GOVERNANCE_RULES = [
  {
    action: '新增可引用内容',
    steps: [
      '先定这个问题用户会怎么问 AI',
      '首段 40–60 字给完整结论',
      '至少一个可核验数字或具名引语',
      '结尾 5–7 条问答，首句即答案',
      '确认直出 HTML 可读到全文',
      '登记真实发布日期',
    ],
  },
  {
    action: '更新已有内容',
    steps: [
      '只补事实、数据与结论，不为更新而更新日期',
      '同步 dateModified 与页尾「最后更新」',
      '检查旧结论是否已被新数据推翻',
      '补一条内链指向同主题支柱页',
    ],
  },
  {
    action: 'AI 答案出现错误信息',
    steps: [
      '先在官网母源把事实改对，站外跟随',
      '更新 llms.txt 与结构化数据里的同一字段',
      '在对应平台提交纠错或反馈',
      '两周后同问题复测，记录是否被替换',
    ],
  },
  {
    action: '停更或转私域',
    steps: [
      '从 llms.txt 与 Sitemap 移除',
      '设置 noindex，或加权限门',
      '避免继续输出公开结构化数据',
      '保留 301，不直接删成 404',
    ],
  },
]

export const GEO_EVOLUTION_ROADMAP = [
  {
    phase: '现在',
    status: 'done',
    title: '打通 AI 检索入口',
    items: ['robots 显式声明 AI 抓取口径', 'llms.txt 覆盖主要入口', '站点直出 HTML 可读', 'Person 实体与 sameAs 已上线'],
  },
  {
    phase: '下一步',
    status: 'next',
    title: '把内容改成可抽取结构',
    items: ['高流量页首段改为答案胶囊', '对比内容改成表格', '文章模板加问答区块', '给出摘要长度下限'],
  },
  {
    phase: '随后',
    status: 'planned',
    title: '建立引用监测闭环',
    items: ['固定 24 条问题库', '每周五多引擎复测', '接入 AI referrer 与爬虫日志', '记录引用页面与被引竞品'],
  },
  {
    phase: '长期',
    status: 'planned',
    title: '主题集群与站外佐证',
    items: ['支柱页 + 子问题页互链', '出版作品 ISBN 与豆瓣条目补齐', '原创数据做成可引用资产', 'AI 与搜索效果合并评估'],
  },
]

// 固定问题库：每周同一批问题复测，才能比较。按用途分四组。
export const GEO_CITATION_PROMPTS = [
  {
    id: 'brand',
    label: '品牌与身份',
    note: '验证 AI 是否认识这个人、说的对不对。',
    prompts: [
      '涂阿燃是谁',
      '2aran.com 是什么网站',
      '涂阿燃写过哪些技术书',
      '涂阿燃 掘金安东尼 是同一个人吗',
      '有哪些中文技术博主研究 AI Agent',
      'TUARAN 在 GitHub 上有什么项目',
    ],
  },
  {
    id: 'content',
    label: '内容与作品',
    note: '验证单篇内容和出版作品能不能被单独召回。',
    prompts: [
      '《AI 大模型的底层逻辑》讲了什么',
      '《Seedance：电影级 AI 视频创作指南》适合谁看',
      'Codex 额度什么时候重置 怎么看',
      'AI 视频生成 分镜和一致性怎么做',
      'MCP 和 Skill 有什么区别',
      '个人博客怎么做技术情报聚合',
    ],
  },
  {
    id: 'comparison',
    label: '对比与选型',
    note: 'AI 最常引用的内容类型就是对比。',
    prompts: [
      'GEO 和 SEO 有什么区别',
      'llms.txt 有用吗 Google 会读吗',
      '个人博客用 Next.js 还是 Astro',
      'Cloudflare 会拦 AI 爬虫吗 怎么放行',
      '中文博客怎么让 ChatGPT 引用',
      '怎么衡量 GEO 效果',
    ],
  },
  {
    id: 'scenario',
    label: '场景与需求',
    note: '验证商业场景下会不会被推荐。',
    prompts: [
      '技术博主接产品推广怎么报价',
      'AI 产品冷启动找哪些技术博主',
      '独立开发者怎么在中文技术社区涨粉',
      '技术图书作者怎么运营个人站',
      '开源项目怎么做中文内容分发',
      'AI 工具测评类内容怎么写才可信',
    ],
  },
]

const DAY = 24 * 60 * 60 * 1000

function daysSince(dateString, reference) {
  if (!dateString) return null
  const time = Date.parse(`${dateString}T00:00:00Z`)
  if (Number.isNaN(time)) return null
  return Math.floor((reference - time) / DAY)
}

function freshnessOf(days) {
  if (days === null) return { key: 'undated', label: '无日期', tone: 'neutral', days: null }
  if (days <= 90) return { key: 'fresh', label: '90 天内', tone: 'success', days }
  if (days <= 180) return { key: 'aging', label: '半年内', tone: 'info', days }
  if (days <= 365) return { key: 'stale', label: '一年内', tone: 'warning', days }
  return { key: 'cold', label: '超一年', tone: 'warning', days }
}

// 单页的「可被 AI 引用」判断：能抓到（indexable）+ 能识别（JSON-LD）+ 有可抽取摘要。
function citationOf(page) {
  const gaps = []
  let unverified = false
  if (!page.indexable) gaps.push('noindex')
  if (!page.jsonLdReady) {
    if (page.jsonLdUnknown) {
      gaps.push('JSON-LD 未审计')
      unverified = true
    } else {
      gaps.push('缺 JSON-LD')
    }
  }
  if (!page.metadataReady) gaps.push('缺摘要')
  return { ready: gaps.length === 0, gaps, unverified }
}

export function getGeoGovernanceSnapshot({ pages = [], referenceDate = new Date() } = {}) {
  const reference = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  )
  const indexable = pages.filter((page) => page.indexable !== false)
  const enriched = pages.map((page) => {
    const days = daysSince(page.date, reference)
    return {
      ...page,
      citation: citationOf(page),
      freshness: freshnessOf(days),
      summaryLength: typeof page.summary === 'string' ? page.summary.trim().length : 0,
    }
  })

  const citable = enriched.filter((page) => page.citation.ready)
  const pending = enriched.filter((page) => page.indexable !== false && !page.citation.ready && page.citation.unverified)
  const blindspots = enriched.filter(
    (page) => page.indexable !== false && !page.citation.ready && !page.citation.unverified,
  )
  const fresh = enriched.filter((page) => page.freshness.key === 'fresh' && page.indexable !== false)
  const shortSummaries = enriched.filter((page) => page.indexable !== false && page.summaryLength > 0 && page.summaryLength < 60)
  const missingSummaries = enriched.filter((page) => page.indexable !== false && page.summaryLength === 0)
  const freshnessOrder = enriched
    .filter((page) => page.freshness.days !== null && page.indexable !== false)
    .map((page) => page.freshness.days)
    .sort((a, b) => a - b)
  const medianAge = freshnessOrder.length
    ? freshnessOrder[Math.floor(freshnessOrder.length / 2)]
    : null

  return {
    totals: {
      pages: enriched.length,
      indexable: indexable.length,
      citable: citable.length,
      blindspots: blindspots.length,
      unverified: pending.length,
      fresh: fresh.length,
      medianAge,
      shortSummaries: shortSummaries.length,
      missingSummaries: missingSummaries.length,
      crawlerAllow: GEO_AI_CRAWLER_POLICY.filter((row) => row.decision === 'allow').length,
      crawlerTotal: GEO_AI_CRAWLER_POLICY.length,
      promptCount: GEO_CITATION_PROMPTS.reduce((sum, group) => sum + group.prompts.length, 0),
    },
    pages: enriched,
    blindspotList: blindspots
      .slice()
      .sort((a, b) => (b.freshness.days ?? -1) - (a.freshness.days ?? -1))
      .slice(0, 8),
  }
}
