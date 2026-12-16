import {
  SEO_EVOLUTION_ROADMAP,
  SEO_GOVERNANCE_RULES,
  SEO_STRATEGY_LAYERS,
  getSeoGovernanceSnapshot,
} from '../../../../lib/site/seoGovernance'
import {
  GEO_AI_CRAWLER_POLICY,
  GEO_EVOLUTION_ROADMAP,
  GEO_GOVERNANCE_RULES,
  GEO_STRATEGY_LAYERS,
  getGeoGovernanceSnapshot,
} from '../../../../lib/site/geoGovernance'
import { listPublishedArticlePosts } from '../../../../lib/article/articlePosts'
import { AdminButton, AdminPage, Section, StatCard, StatusPill } from '../../components/ui'
import GeoCitationPrompts from './GeoCitationPrompts'
import SeoRegistryTable from './SeoRegistryTable'
import SeoGrowthRoadmap from './SeoGrowthRoadmap'
import IndexNowRunsSection from './IndexNowRunsSection'
import SearchFeedbackSection from './SearchFeedbackSection'

const STATUS_META = {
  stable: { label: '稳定运行', tone: 'success' },
  standardized: { label: '已统一', tone: 'success' },
  established: { label: '已覆盖', tone: 'info' },
  guarded: { label: '已隔离', tone: 'success' },
  fragmented: { label: '待统一', tone: 'warning' },
  planned: { label: '规划中', tone: 'neutral' },
}

const ROADMAP_META = {
  done: { label: '已完成', tone: 'success' },
  next: { label: '优先推进', tone: 'warning' },
  planned: { label: '规划中', tone: 'neutral' },
}

function StrategyLayer({ layer }) {
  const meta = STATUS_META[layer.status] || STATUS_META.planned
  return (
    <article className="border-b border-[#e2e3da] py-3 last:border-0 dark:border-[#243040]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-[#15140f] dark:text-gray-100">{layer.name}</h3>
          <p className="mb-0 mt-0.5 text-[12px] leading-5 text-[#67695d] dark:text-gray-400">{layer.scope}</p>
        </div>
        <StatusPill tone={meta.tone} size="sm">{meta.label}</StatusPill>
      </div>
      <div className="mt-2 font-mono text-[10.5px] leading-5 text-[#6f7166] dark:text-[#8f9bad]">
        {layer.source}
      </div>
      <ul className="mb-0 mt-1.5 space-y-1 text-[11.5px] leading-5 text-[#55574f] dark:text-gray-400">
        {layer.rules.map((rule) => (
          <li key={rule} className="flex gap-1.5">
            <span className="shrink-0 text-[#9a9c8e] dark:text-[#5d6b80]" aria-hidden="true">·</span>
            <span>{rule}</span>
          </li>
        ))}
      </ul>
      <p className="mb-0 mt-1.5 text-[10px] uppercase tracking-[0.14em] text-[#96988d] dark:text-[#657286]">Owner · {layer.owner}</p>
    </article>
  )
}

function CrawlerTable() {
  return (
    <div className="overflow-x-auto rounded-lg border border-[#e4e5dc] dark:border-[#263142]">
      <table className="w-full min-w-[720px] border-collapse text-left text-[12px]">
        <thead className="bg-[#f7f8f3] dark:bg-[#111821]">
          <tr className="border-b border-[#e4e5dc] text-[#85877c] dark:border-[#263142] dark:text-[#78869a]">
            <th className="px-3 py-2 font-medium">爬虫</th>
            <th className="px-3 py-2 font-medium">行为</th>
            <th className="px-3 py-2 font-medium">用途</th>
            <th className="px-3 py-2 font-medium">本站口径</th>
            <th className="px-3 py-2 font-medium">执行位置</th>
          </tr>
        </thead>
        <tbody>
          {GEO_AI_CRAWLER_POLICY.map((row) => (
            <tr key={row.bot} className="border-b border-[#eceee6] last:border-0 dark:border-[#1b2430]">
              <td className="px-3 py-2 font-mono text-[11px] text-[#303129] dark:text-gray-300">{row.bot}</td>
              <td className="px-3 py-2">
                <StatusPill tone={row.behavior === 'Training' ? 'neutral' : 'info'} size="sm" icon={false}>{row.behavior}</StatusPill>
              </td>
              <td className="px-3 py-2 text-[#62645b] dark:text-gray-400">{row.purpose}</td>
              <td className="px-3 py-2">
                <StatusPill tone={row.decision === 'allow' ? 'success' : 'warning'} size="sm">{row.decision === 'allow' ? '放行' : '拦截'}</StatusPill>
              </td>
              <td className="px-3 py-2 text-[11.5px] text-[#67695d] dark:text-gray-400">{row.enforcedBy}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function RuleGrid({ rules }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {rules.map((rule, index) => (
        <article key={rule.action} className="rounded-lg border border-[#e2e3da] p-4 dark:border-[#243040]">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9a7a3c] dark:text-[#c8a35c]">0{index + 1}</p>
          <h4 className="mt-2 text-[13.5px] font-semibold text-[#15140f] dark:text-gray-100">{rule.action}</h4>
          <ol className="mb-0 mt-3 space-y-2 text-[12px] leading-5 text-[#62645b] dark:text-gray-400">
            {rule.steps.map((step, stepIndex) => <li key={step}>{stepIndex + 1}. {step}</li>)}
          </ol>
        </article>
      ))}
    </div>
  )
}

function RoadmapGrid({ items }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => {
        const meta = ROADMAP_META[item.status] || ROADMAP_META.planned
        return (
          <article key={item.phase} className="rounded-lg border border-[#e2e3da] bg-[#fbfcf8] p-4 dark:border-[#243040] dark:bg-[#0d131b]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8f9185] dark:text-[#68768b]">{item.phase}</span>
              <StatusPill tone={meta.tone} size="sm">{meta.label}</StatusPill>
            </div>
            <h4 className="mt-3 text-[13.5px] font-semibold leading-6 text-[#15140f] dark:text-gray-100">{item.title}</h4>
            <ul className="mb-0 mt-3 space-y-2 text-[12px] leading-5 text-[#62645b] dark:text-gray-400">
              {item.items.map((entry) => <li key={entry}>· {entry}</li>)}
            </ul>
          </article>
        )
      })}
    </div>
  )
}

export default async function SeoManagementConsole() {
  const publishedArticles = await listPublishedArticlePosts()
  const snapshot = getSeoGovernanceSnapshot({ publishedArticles })
  const { totals, pages } = snapshot
  const geo = getGeoGovernanceSnapshot({ pages })
  const { totals: geoTotals } = geo

  return (
    <AdminPage
      title="SEO / GEO 管理"
      description="SEO 争链接排名，GEO 争被 AI 答案引用。本页分两条线审计：收录与结构化数据（SEO），AI 检索入口、可抽取内容与引用监测（GEO）。注册表来自内容注册源与实际模板，缺失项如实标记；后台只负责发现问题和规划，不在线直接改 SEO。"
      actions={(
        <>
          <AdminButton href="#growth-roadmap" size="sm">审计与改造路线图</AdminButton>
          <AdminButton href="/sitemap.xml" target="_blank" rel="noreferrer" size="sm">Sitemap</AdminButton>
          <AdminButton href="/robots.txt" target="_blank" rel="noreferrer" size="sm">Robots</AdminButton>
          <AdminButton href="/llms.txt" target="_blank" rel="noreferrer" size="sm">LLMs</AdminButton>
        </>
      )}
    >
      <SeoGrowthRoadmap />

      <Section
        className="mt-5"
        title="GEO 引用就绪度"
        description="只统计公开可索引页面。可引用＝能抓到、能识别、有可抽取摘要三者同时成立。"
        actions={<StatusPill tone={geoTotals.citable === geoTotals.indexable ? 'success' : 'warning'} size="sm">{geoTotals.citable}/{geoTotals.indexable} 可引用</StatusPill>}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="AI 可引用页"
            value={`${geoTotals.citable}/${geoTotals.indexable}`}
            sub="索引 + JSON-LD + 摘要齐全"
            icon="seo"
            tone={geoTotals.citable === geoTotals.indexable ? 'success' : 'warning'}
          />
          <StatCard
            label="引用盲区"
            value={geoTotals.blindspots}
            sub={`待审计 ${geoTotals.unverified} · 无摘要 ${geoTotals.missingSummaries} · 短摘要 ${geoTotals.shortSummaries}`}
            icon="audit"
            tone={geoTotals.blindspots === 0 ? 'success' : 'warning'}
          />
          <StatCard
            label="90 天内更新"
            value={geoTotals.fresh}
            sub={geoTotals.medianAge === null ? '无可比日期' : `中位年龄 ${geoTotals.medianAge} 天`}
            icon="analytics"
            tone={geoTotals.fresh > 0 ? 'info' : 'neutral'}
          />
          <StatCard
            label="爬虫口径"
            value={`${geoTotals.crawlerAllow}/${geoTotals.crawlerTotal}`}
            sub={`问题库 ${geoTotals.promptCount} 条 · 每周五复测`}
            icon="articles"
            tone="info"
          />
        </div>

        {geo.blindspotList.length ? (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
            <b className="text-[12.5px] text-amber-800 dark:text-amber-200">优先补这 {geo.blindspotList.length} 个页面的引用缺口</b>
            <ul className="mb-0 mt-1.5 space-y-1 text-[11.5px] leading-5 text-[#6a5a3b] dark:text-amber-200/80">
              {geo.blindspotList.map((page) => (
                <li key={page.id} className="flex flex-wrap gap-1.5">
                  <a href={page.href} target="_blank" rel="noreferrer" className="font-medium hover:underline">{page.title}</a>
                  <span className="text-[#8a7a58] dark:text-amber-200/60">· {page.citation.gaps.join(' / ')}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,.75fr)]">
        <Section title="GEO 五层策略地图" description="从「AI 能不能拿到」到「拿走后会不会引用」。状态为“规划中”的层是下一阶段重点。">
          <div className="grid gap-3 md:grid-cols-2">
            {GEO_STRATEGY_LAYERS.map((layer) => <StrategyLayer key={layer.id} layer={layer} />)}
          </div>
        </Section>

        <Section title="治理边界" description="后台能审计什么、什么必须走代码或控制台。">
          <div className="space-y-3 text-[12.5px] leading-6 text-[#55574f] dark:text-gray-400">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
              <b className="text-emerald-800 dark:text-emerald-200">后台可审计</b>
              <p className="mb-0 mt-1">引用就绪度、盲区清单、时效分布、爬虫口径、问题库、注册表覆盖。</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
              <b className="text-amber-800 dark:text-amber-200">代码内管理</b>
              <p className="mb-0 mt-1">canonical、robots、llms.txt、Metadata 与 JSON-LD 模板。变更经构建验证后发布。</p>
            </div>
            <div className="rounded-lg border border-[#d8dad0] bg-[#f5f6f0] p-3 dark:border-[#263142] dark:bg-[#151c26]">
              <b className="text-[#35372f] dark:text-gray-200">站外配置</b>
              <p className="mb-0 mt-1">Cloudflare 的 AI Crawler and Agent access policies 优先级高于 robots.txt，必须与控制台核对。</p>
            </div>
          </div>
        </Section>
      </div>

      <Section
        className="mt-5"
        title="AI 检索入口与爬虫口径"
        description="检索类拦一个就少一个 AI 入口；训练类是否放行按站长取舍。Cloudflare 边缘策略优先于 robots.txt。"
        actions={<StatusPill tone="info" size="sm">robots 已显式声明</StatusPill>}
      >
        <CrawlerTable />
        <p className="mb-0 mt-3 text-[11.5px] leading-5 text-[#85877c] dark:text-[#78869a]">
          核对方式：Security &gt; Settings &gt; Bot traffic &gt; AI Crawler and Agent access policies，Search 与 Agent 设为 Allow，Training 按需。
          关闭 Bot Fight Mode，避免 JS 挑战把 AI 爬虫挡在正文之外。
        </p>
      </Section>

      <IndexNowRunsSection />
      <SearchFeedbackSection />

      <Section
        className="mt-5"
        title="引用监测问题库"
        description="每周五用同一批问题复测，记录四列：是否提及、是否给链接、引的是哪个页面、谁被引了。问题变了就不具备可比性。"
        actions={<StatusPill tone="neutral" size="sm">{geoTotals.promptCount} 条 · 5 个引擎</StatusPill>}
      >
        <GeoCitationPrompts />
        <p className="mb-0 mt-3 text-[11.5px] leading-5 text-[#85877c] dark:text-[#78869a]">
          引擎：ChatGPT、Perplexity、豆包、Kimi、Google AI Overviews。数据面看 GA4 的 AI referrer 与 Cloudflare AI Crawl Control 的抓取路径。
        </p>
      </Section>

      <Section
        className="mt-5"
        title="全站内容 SEO / GEO 注册表"
        description="统一汇总多维页面、原创文章、分析和资源。新增“AI 引用”与“新鲜度”两列；可只看引用盲区。"
      >
        <SeoRegistryTable pages={geo.pages} />
      </Section>

      <Section className="mt-5" title="SEO 覆盖与一致性" description="收录与结构化数据的基础面，仍是 GEO 的前置条件。">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="内容 SEO 注册" value={totals.pages} sub={`多维页面 ${totals.richPages} · 文章 ${totals.articles} · 分析 ${totals.research} · 资源 ${totals.resources}`} icon="analytics" tone="info" />
          <StatCard label="Metadata 完整" value={`${totals.metadataReady}/${totals.pages}`} sub={`${totals.indexable} 个可索引 · ${totals.noindex} 个 noindex`} icon="articles" tone={totals.metadataReady === totals.pages ? 'success' : 'warning'} />
          <StatCard label="JSON-LD 完整" value={`${totals.jsonLdReady}/${totals.pages}`} sub="Schema 与发布时间字段" icon="researchStyle" tone={totals.jsonLdReady === totals.pages ? 'success' : 'warning'} />
          <StatCard label="Canonical 唯一" value={totals.canonicalUnique ? '通过' : '冲突'} sub={`${totals.withImages} 个专属 OG 图 · ${totals.withKeywords} 个关键词集`} icon="audit" tone={totals.canonicalUnique ? 'success' : 'danger'} />
        </div>
      </Section>

      <Section className="mt-5" title="当前 SEO 策略地图" description="按内容来源和技术职责分层；状态为“待统一”的部分是下一阶段治理重点。">
        <div className="grid gap-3 md:grid-cols-2">
          {SEO_STRATEGY_LAYERS.map((layer) => <StrategyLayer key={layer.id} layer={layer} />)}
        </div>
      </Section>

      <Section className="mt-5" title="索引与时间规则">
        <ul className="mb-0 grid gap-2 text-[12.5px] leading-6 text-[#55574f] dark:text-gray-400 md:grid-cols-2">
          <li>· `lastmod` 表示内容真实修改日，不是构建或部署时间。</li>
          <li>· 无可靠修改日的普通静态页省略 `lastmod`。</li>
          <li>· `noindex`、加密内容和后台 URL 不进入 Sitemap。</li>
          <li>· 路径迁移必须同时处理 301、canonical、Sitemap 和站内链接。</li>
        </ul>
      </Section>

      <Section className="mt-5" title="变更治理清单" description="SEO 管页面生命周期，GEO 管“这段话能不能被整段引用”。">
        <h3 className="mb-3 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">SEO</h3>
        <RuleGrid rules={SEO_GOVERNANCE_RULES} />
        <h3 className="mb-3 mt-5 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">GEO</h3>
        <RuleGrid rules={GEO_GOVERNANCE_RULES} />
      </Section>

      <Section className="mt-5" title="演进路线" description="SEO 从代码统一走向数据反馈；GEO 从入口打通走向引用监测闭环。">
        <h3 className="mb-3 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">SEO</h3>
        <RoadmapGrid items={SEO_EVOLUTION_ROADMAP} />
        <h3 className="mb-3 mt-5 text-[13px] font-semibold text-[#15140f] dark:text-gray-100">GEO</h3>
        <RoadmapGrid items={GEO_EVOLUTION_ROADMAP} />
      </Section>
    </AdminPage>
  )
}
