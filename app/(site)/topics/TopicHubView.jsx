import Link from 'next/link'

import { TOPIC_HUB_GROUPS } from '../../../lib/content/topicHubs'
import { latestHubDate } from '../../../lib/content/topicHubRecentMatch'
import { listLiveHubRecent } from '../../../lib/content/topicHubRecentRuntime'
import { SITE_AUTHORITY_LINKS } from '../../../lib/site/siteNav'
import PageContainer from '../components/PageContainer'

export function topicHubJsonLd(hub, recent = []) {
  const seen = new Set()
  const items = []
  for (const item of [...recent, ...hub.leads]) {
    const href = String(item?.href || '')
    if (!href || seen.has(href)) continue
    seen.add(href)
    items.push(item)
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: hub.title,
    description: hub.description,
    url: `https://2aran.com${hub.path}`,
    author: {
      '@type': 'Person',
      name: '涂阿燃',
      alternateName: 'TUARAN',
      url: 'https://2aran.com/about',
    },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.label,
        url: item.href.startsWith('http') ? item.href : `https://2aran.com${item.href.split('#')[0]}`,
      })),
    },
  }
}

function hubChapters(hub) {
  return (hub.chapters || []).map((chapter, index) => {
    const items = hub.leads.filter((lead) => lead.chapter === chapter.id)
    const pick = items.find((lead) => lead.href === chapter.pick) || items[0]
    const rest = items
      .filter((lead) => lead !== pick)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    return { ...chapter, number: index + 1, anchor: `${hub.slug}-ch-${chapter.id}`, pick, rest }
  }).filter((chapter) => chapter.pick)
}

function hubSections(hub) {
  return TOPIC_HUB_GROUPS.map((group) => ({
    ...group,
    items: hub.leads
      .filter((lead) => lead.group === group.id && !lead.chapter)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
  })).filter((group) => group.items.length)
}

// OpenClaw 是 AI 智能体的子线；内容说明讲站点体例，放在主题之后。
const AUTHORITY_CHILD_OF = { '/topics/openclaw': '/topics/ai-agents' }
const AUTHORITY_META = new Set(['/topics/editorial'])

function authorityTree() {
  const topics = SITE_AUTHORITY_LINKS.filter((item) => !AUTHORITY_META.has(item.href))
  const roots = topics.filter((item) => !AUTHORITY_CHILD_OF[item.href])
  const tree = roots.map((item) => ({ ...item, children: topics.filter((child) => AUTHORITY_CHILD_OF[child.href] === item.href) }))
  const meta = SITE_AUTHORITY_LINKS.filter((item) => AUTHORITY_META.has(item.href))
  return { tree, meta }
}

function authorityLinkClass(active) {
  return `block rounded-md px-3 py-2 no-underline transition-colors ${active ? 'bg-[var(--site-panel)] text-[var(--site-ink)]' : 'text-[var(--site-muted)] hover:bg-[var(--site-panel)] hover:text-[var(--site-ink)]'}`
}

function AuthorityIndex({ current, chapters }) {
  const { tree, meta } = authorityTree()
  return (
    <aside className="hidden lg:sticky lg:top-[calc(var(--site-header-height)+1.5rem)] lg:block lg:self-start" aria-label="主线目录">
      <nav className="border-l border-[var(--site-line-strong)] pl-4" aria-label="主线目录">
        <p className="mb-3 font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--site-faint)]">主线目录</p>
        <ol className="m-0 grid list-none gap-1 p-0">
          {tree.map((item, index) => (
            <li key={item.href}>
              <Link href={item.href} aria-current={item.href === current ? 'page' : undefined} className={authorityLinkClass(item.href === current)}>
                <span className="mr-2 font-mono text-[10px] opacity-60">{String(index + 1).padStart(2, '0')}</span>
                <span className="text-[13px] font-semibold">{item.label}</span>
              </Link>
              {item.children.length ? (
                <ul className="m-0 ml-5 mt-1 grid list-none gap-1 border-l border-[var(--site-line)] p-0 pl-2">
                  {item.children.map((child) => (
                    <li key={child.href}>
                      <Link href={child.href} aria-current={child.href === current ? 'page' : undefined} className={authorityLinkClass(child.href === current)}>
                        <span className="text-[12.5px] font-semibold">{child.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ol>
        {meta.length ? (
          <ul className="m-0 mt-3 grid list-none gap-1 border-t border-[var(--site-line)] p-0 pt-3">
            {meta.map((item) => (
              <li key={item.href}>
                <Link href={item.href} aria-current={item.href === current ? 'page' : undefined} className={authorityLinkClass(item.href === current)}>
                  <span className="text-[12.5px]">{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {chapters.length ? (
          <div className="mt-6">
            <p className="mb-2 font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--site-faint)]">本页章节</p>
            <ol className="m-0 grid list-none gap-0.5 p-0">
              {chapters.map((chapter) => (
                <li key={chapter.id}>
                  <a href={`#${chapter.anchor}`} className="block rounded-md px-3 py-1.5 text-[12.5px] leading-5 text-[var(--site-muted)] no-underline hover:bg-[var(--site-panel)] hover:text-[var(--site-ink)]">
                    <span className="mr-1.5 font-mono text-[10px] opacity-60">{chapter.number}</span>
                    {chapter.title.split('：')[0]}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </nav>
    </aside>
  )
}

// 窄屏不放竖排侧栏：主线和章节各一行横向标签，内容先于导航出现在首屏。
function MobileChipRow({ label, children }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 lg:hidden">
      <ul className="m-0 flex w-max list-none gap-2 p-0">{children}</ul>
    </nav>
  )
}

function MobileAuthorityNav({ current }) {
  return (
    <MobileChipRow label="主线目录">
      {SITE_AUTHORITY_LINKS.map((item) => (
        <li key={item.href}>
          <Link href={item.href} aria-current={item.href === current ? 'page' : undefined}
            className={`block whitespace-nowrap rounded-full border px-3 py-1 text-[12.5px] no-underline ${item.href === current ? 'border-[var(--site-ink)] text-[var(--site-ink)]' : 'border-[var(--site-line)] text-[var(--site-muted)]'}`}>
            {item.label}
          </Link>
        </li>
      ))}
    </MobileChipRow>
  )
}

function MobileChapterNav({ chapters }) {
  if (!chapters.length) return null
  return (
    <div className="mb-6">
      <MobileChipRow label="本页章节">
        {chapters.map((chapter) => (
          <li key={chapter.id}>
            <a href={`#${chapter.anchor}`} className="block whitespace-nowrap rounded-full bg-[var(--site-panel)] px-3 py-1 text-[12.5px] text-[var(--site-muted)] no-underline">
              <span className="mr-1 font-mono text-[10px] opacity-60">{chapter.number}</span>
              {chapter.title.split('：')[0]}
            </a>
          </li>
        ))}
      </MobileChipRow>
    </div>
  )
}

function TopicLead({ lead, badge }) {
  return (
    <Link
      href={lead.href}
      className="group flex h-full flex-col [overflow-wrap:anywhere] rounded-xl border border-[var(--site-line)] bg-[var(--site-panel)] p-4 no-underline transition hover:-translate-y-0.5 hover:border-[var(--site-line-strong)] hover:shadow-[0_8px_22px_rgba(60,50,20,0.08)] hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-ink)]"
    >
      <div className="mb-2 flex items-center gap-2 text-[11px] text-[var(--site-faint)]">
        {badge ? <span className="rounded-full bg-[var(--site-ink)] px-2 py-[1px] font-semibold text-[var(--site-panel)]">{badge}</span> : null}
        {lead.date ? <span className="font-mono">{lead.date}</span> : null}
        {lead.section ? (
          <span className="rounded-full bg-black/5 px-2 py-[1px] dark:bg-white/10">{lead.section}</span>
        ) : null}
      </div>
      <h3 className="mb-0 text-[16px] font-semibold leading-snug text-[var(--site-ink)] transition-colors group-hover:text-[var(--site-accent-strong)]">
        {lead.label}
      </h3>
      {lead.note ? (
        <p className="mb-0 mt-1.5 line-clamp-2 text-[13px] leading-6 text-[var(--site-muted)]">{lead.note}</p>
      ) : null}
    </Link>
  )
}

function ChapterRow({ lead }) {
  return (
    <Link href={lead.href} className="group block [overflow-wrap:anywhere] rounded-lg px-3 py-2.5 no-underline transition-colors hover:bg-[var(--site-panel)] hover:no-underline">
      <span className="flex items-center gap-2 text-[11px] text-[var(--site-faint)]">
        {lead.date ? <span className="font-mono">{lead.date}</span> : null}
        {lead.section ? <span>{lead.section}</span> : null}
      </span>
      <span className="mt-0.5 block text-[14.5px] font-semibold leading-snug text-[var(--site-ink)] group-hover:text-[var(--site-accent-strong)]">{lead.label}</span>
      <span className="mt-0.5 line-clamp-2 md:line-clamp-1 text-[12.5px] text-[var(--site-muted)]">{lead.note}</span>
    </Link>
  )
}

function ChapterSection({ chapter }) {
  return (
    <section id={chapter.anchor} aria-labelledby={`${chapter.anchor}-title`} className="scroll-mt-[calc(var(--site-header-height)+1rem)]">
      <p className="mb-1 font-mono text-[11px] tracking-[0.14em] text-[var(--site-faint)]">第 {chapter.number} 章</p>
      <h2 id={`${chapter.anchor}-title`} className="mb-0 border-b-0 pb-0 text-[18px] font-bold text-[var(--site-ink)]">{chapter.title}</h2>
      <p className="mb-4 mt-1.5 max-w-3xl text-[14px] leading-7 text-[var(--site-muted)]">{chapter.conclusion}</p>
      <div className={`grid grid-cols-1 gap-3 ${chapter.rest.length ? 'md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]' : ''}`}>
        <TopicLead lead={chapter.pick} badge="先读" />
        {chapter.rest.length ? (
          <ul className="m-0 grid grid-cols-1 list-none content-start gap-0.5 p-0" aria-label={`${chapter.title}：延伸阅读`}>
            {chapter.rest.map((lead) => (
              <li key={lead.href}>
                <ChapterRow lead={lead} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}

function ExternalStrip({ items }) {
  if (!items.length) return null
  return (
    <details className="group mb-8 rounded-xl border border-[var(--site-line)] px-4 py-3">
      <summary className="flex cursor-pointer list-none items-baseline gap-3 [&::-webkit-details-marker]:hidden">
        <span className="text-[15px] font-semibold text-[var(--site-ink)]">外部动态</span>
        <span className="text-[12px] text-[var(--site-faint)]">同主题的全文转译，原作者见文末来源 · {items.length} 篇</span>
        <span className="ml-auto text-[12px] text-[var(--site-muted)] group-open:hidden">展开</span>
        <span className="ml-auto hidden text-[12px] text-[var(--site-muted)] group-open:inline">收起</span>
      </summary>
      <ul className="m-0 mt-2 grid grid-cols-1 list-none gap-0.5 p-0 md:grid-cols-2">
        {items.map((item) => (
          <li key={item.href}>
            <ChapterRow lead={{ ...item, section: '转译' }} />
          </li>
        ))}
      </ul>
    </details>
  )
}

function RecentStrip({ items }) {
  if (!items.length) return null
  return (
    <section className="mb-8" aria-label="最近更新">
      <div className="mb-3 flex items-baseline gap-3">
        <span className="inline-block h-2 w-2 rounded-full bg-[#d9772f]" aria-hidden="true" />
        <h2 className="mb-0 text-[17px] font-bold text-[var(--site-ink)]">最近更新</h2>
        <span className="text-[12px] text-[var(--site-faint)]">与已发布内容同步，只收原创稿</span>
      </div>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="group flex h-full flex-col rounded-xl border border-[#e4d3b4] border-l-[3px] border-l-[#d9772f] bg-[#fff8ec] p-4 no-underline transition hover:-translate-y-0.5 hover:shadow-[0_8px_22px_rgba(120,80,20,0.12)] hover:no-underline dark:border-[#5a4630] dark:border-l-[#f29a55] dark:bg-[#241b12]"
            >
              <span className="mb-1.5 font-mono text-[11px] text-[#a0763a] dark:text-[#d6a56b]">{item.date}</span>
              <span className="text-[15px] font-semibold leading-snug text-[#2a2214] group-hover:underline dark:text-[#f1e2c8]">{item.label}</span>
              {item.note ? (
                <span className="mt-1.5 line-clamp-2 text-[12.5px] leading-6 text-[#6a5a40] dark:text-[#bda987]">{item.note}</span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default async function TopicHubView({ hub }) {
  const chapters = hubChapters(hub)
  const sections = hubSections(hub)
  const { own: recent, external } = await listLiveHubRecent(hub.slug)
  const latest = latestHubDate(hub, recent)
  const jsonLd = JSON.stringify(topicHubJsonLd(hub, recent)).replace(/</g, '\\u003c')

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PageContainer className="grid gap-8 py-6 md:py-8 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-10">
      <AuthorityIndex current={hub.path} chapters={chapters} />
      <div className="min-w-0">
        <MobileAuthorityNav current={hub.path} />
        <header className="mb-6 mt-4 lg:mt-0 rounded-2xl border border-[var(--site-line)] bg-[var(--site-panel)] px-5 py-5 md:px-7 md:py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="mb-0 font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--site-faint)]">主线 · Topic</p>
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--site-muted)]">
              <span className="rounded-full border border-[var(--site-line)] px-2.5 py-0.5">{hub.leads.length} 条收录</span>
              {latest ? <span className="rounded-full border border-[#e4d3b4] bg-[#fff8ec] px-2.5 py-0.5 text-[#8a5a1a] dark:border-[#5a4630] dark:bg-[#241b12] dark:text-[#d6a56b]">最近更新 {latest}</span> : null}
            </div>
          </div>
          <h1 className="mb-0 mt-3 border-b-0 pb-0 font-serif text-[1.9rem] font-bold leading-tight tracking-wide text-[var(--site-ink)] md:text-[2.3rem]">{hub.title}</h1>
          <p className="mb-0 mt-2 max-w-3xl text-[14.5px] leading-7 text-[var(--site-muted)]">{hub.description}</p>
        </header>

        <MobileChapterNav chapters={chapters} />

        <RecentStrip items={recent} />
        <ExternalStrip items={external} />

        {chapters.length ? (
          <div className="mb-10 space-y-10">
            {chapters.map((chapter) => (
              <ChapterSection key={chapter.id} chapter={chapter} />
            ))}
          </div>
        ) : null}

        <div className="space-y-8">
          {sections.map((section) => (
            <section key={section.id} aria-labelledby={`${hub.slug}-${section.id}-title`} id={`${hub.slug}-${section.id}`}>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 id={`${hub.slug}-${section.id}-title`} className="text-[17px] font-bold text-[var(--site-ink)]">{section.title}</h2>
                <p className="text-[12px] text-[var(--site-faint)]">{section.note} · {section.items.length} 条</p>
              </div>
              <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
                {section.items.map((lead) => (
                  <li key={lead.href}>
                    <TopicLead lead={lead} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <footer className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--site-line)] pt-6 text-[13px] text-[var(--site-muted)]">
          <Link href="/articles" className="hover:text-[var(--site-ink)]">浏览全部内容 ↗</Link>
          <Link href="/about" className="hover:text-[var(--site-ink)]">关于作者 ↗</Link>
          <Link href="/contact" className="hover:text-[var(--site-ink)]">联系 ↗</Link>
        </footer>
      </div>
    </PageContainer>
    </>
  )
}
