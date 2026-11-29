import Link from 'next/link'

import {
  formatShanghaiDateTime,
  formatStarCount,
  GITHUB_TRENDING_PATH,
  GITHUB_TRENDING_REPO,
  isTrendingMonthKey,
  loadGithubTrending,
  shiftTrendingMonth,
  trendingMonthMatrix,
} from '../../../../lib/page-data/githubTrending'

export const runtime = 'edge'
export const revalidate = 3600

const PAGE_URL = `https://2aran.com${GITHUB_TRENDING_PATH}`
const TITLE = 'GitHub 每日热门仓库'
const DESCRIPTION = '按北京时间查看当日与近期 GitHub 热门仓库：全名、简介、语言、星标和入选原因。清单只供查阅，不含自动点 star 或自动关注。'

const LANGUAGE_DOT = Object.freeze({
  Python: '#3572A5',
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Go: '#00ADD8',
  Rust: '#dea584',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  Ruby: '#701516',
  PHP: '#4F5D95',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Shell: '#89e051',
  Dart: '#00B4AB',
  Vue: '#41b883',
  HTML: '#e34c26',
  CSS: '#563d7c',
})

const CALENDAR_WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: ['GitHub 热门仓库', 'GitHub Trending', '开源项目', '每日热门', '2aran'],
  alternates: { canonical: '/tools/github-trending' },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: '/tools/github-trending',
    type: 'website',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: TITLE,
  description: DESCRIPTION,
  url: PAGE_URL,
  inLanguage: 'zh-CN',
  isAccessibleForFree: true,
}

function monthTitle(yearMonth) {
  const [year, month] = yearMonth.split('-')
  return `${Number(year)}年${Number(month)}月`
}

function splitRepoFullName(fullName) {
  const slash = String(fullName || '').indexOf('/')
  if (slash < 0) return { owner: fullName, name: '' }
  return { owner: fullName.slice(0, slash), name: fullName.slice(slash + 1) }
}

function languageDotColor(language) {
  return LANGUAGE_DOT[language] || 'var(--site-accent)'
}

function rankTone(rank) {
  if (rank === 1) return 'is-gold'
  if (rank === 2) return 'is-silver'
  if (rank === 3) return 'is-bronze'
  return ''
}

export default async function GitHubTrendingPage({ searchParams }) {
  const params = await searchParams
  const requestedDate = typeof params?.date === 'string' ? params.date : ''
  const snapshot = await loadGithubTrending({ date: requestedDate })
  const defaultDate = snapshot.dates.includes(snapshot.today) ? snapshot.today : snapshot.latest
  const generatedLabel = formatShanghaiDateTime(snapshot.daily?.generatedAt)

  const availableDates = new Set(snapshot.dates)
  const anchorDate = snapshot.selectedDate || snapshot.today
  const requestedMonth = typeof params?.month === 'string' ? params.month : ''
  const visibleMonth = isTrendingMonthKey(requestedMonth)
    ? requestedMonth
    : anchorDate.slice(0, 7)
  const calendarCells = snapshot.dates.length > 0 ? trendingMonthMatrix(visibleMonth) : []
  const prevMonth = shiftTrendingMonth(visibleMonth, -1)
  const nextMonth = shiftTrendingMonth(visibleMonth, 1)
  const earliestMonth = snapshot.dates.at(-1)?.slice(0, 7) || ''
  const currentMonth = snapshot.today.slice(0, 7)
  const hasPrevMonth = Boolean(prevMonth) && (!earliestMonth || prevMonth >= earliestMonth)
  const hasNextMonth = Boolean(nextMonth) && nextMonth <= currentMonth
  const keepDateQuery = snapshot.selectedDate && snapshot.selectedDate !== defaultDate
    ? `&date=${snapshot.selectedDate}`
    : ''
  const monthHref = (month) => `${GITHUB_TRENDING_PATH}?month=${month}${keepDateQuery}`

  return (
    <main className="github-trending-page mx-auto min-h-screen w-full max-w-6xl px-4 py-8 sm:py-10 text-[var(--site-ink)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="github-trending-hero">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--site-muted)]">
          <Link href="/tools" className="hover:text-[var(--site-ink)]">工具库</Link>
          <span aria-hidden="true">／</span>
          <Link href="/tools#analysis" className="hover:text-[var(--site-ink)]">分析</Link>
        </div>
        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="github-trending-kicker">GitHub Trending · 只读查阅</p>
            <h1 className="github-trending-title">{TITLE}</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--site-muted)]">{DESCRIPTION}</p>
          </div>
          <a
            href={`https://github.com/${GITHUB_TRENDING_REPO}`}
            target="_blank"
            rel="noreferrer"
            className="github-trending-source-link"
          >
            数据源 {GITHUB_TRENDING_REPO} ↗
          </a>
        </div>
        <p className="mt-3 text-xs text-[var(--site-faint)]">时区 Asia/Shanghai，按北京时间归档每日清单。</p>
      </header>

      <div className="github-trending-layout">
        {calendarCells.length > 0 ? (
          <aside className="github-trending-aside">
            <nav aria-label="按月历选日期" className="github-trending-calendar">
              <div className="github-trending-calendar-head">
                {hasPrevMonth ? (
                  <Link href={monthHref(prevMonth)} aria-label={`查看${monthTitle(prevMonth)}`} className="github-trending-calendar-nav">←</Link>
                ) : (
                  <span aria-disabled="true" className="github-trending-calendar-nav is-disabled">←</span>
                )}
                <strong className="tabular-nums">{monthTitle(visibleMonth)}</strong>
                {hasNextMonth ? (
                  <Link href={monthHref(nextMonth)} aria-label={`查看${monthTitle(nextMonth)}`} className="github-trending-calendar-nav">→</Link>
                ) : (
                  <span aria-disabled="true" className="github-trending-calendar-nav is-disabled">→</span>
                )}
              </div>
              <div className="github-trending-calendar-weekdays" aria-hidden="true">
                {CALENDAR_WEEKDAYS.map((label) => <span key={label}>{label}</span>)}
              </div>
              <div className="github-trending-calendar-grid">
                {calendarCells.map((date, index) => {
                  if (!date) return <span key={`empty-${index}`} className="github-trending-calendar-pad" />
                  const available = availableDates.has(date)
                  const selected = date === snapshot.selectedDate
                  const isToday = date === snapshot.today
                  if (!available) {
                    return (
                      <span
                        key={date}
                        aria-label={`${date}，暂无数据`}
                        className={[
                          'github-trending-calendar-day is-muted',
                          isToday ? 'is-today' : '',
                        ].join(' ')}
                      >
                        {Number(date.slice(8))}
                      </span>
                    )
                  }
                  const href = date === defaultDate ? GITHUB_TRENDING_PATH : `${GITHUB_TRENDING_PATH}?date=${date}`
                  return (
                    <Link
                      key={date}
                      href={href}
                      aria-current={selected ? 'date' : undefined}
                      aria-label={isToday ? `${date}，今天` : date}
                      className={[
                        'github-trending-calendar-day',
                        selected ? 'is-selected' : '',
                        isToday && !selected ? 'is-today' : '',
                      ].join(' ')}
                    >
                      {Number(date.slice(8))}
                    </Link>
                  )
                })}
              </div>
            </nav>
          </aside>
        ) : null}

        <section className="github-trending-main" aria-live="polite">
          {snapshot.status === 'ok' ? (
            <>
              <div className="github-trending-meta">
                <div className="github-trending-meta-primary">
                  <span className="github-trending-meta-date">{snapshot.selectedDate}</span>
                  <span className="github-trending-meta-chip">{snapshot.daily.items.length} 个仓库</span>
                </div>
                {generatedLabel ? (
                  <p className="github-trending-meta-sub">
                    生成于 {generatedLabel}（{snapshot.daily.timezone}）
                  </p>
                ) : null}
              </div>

              <ol className="github-trending-list">
                {snapshot.daily.items.map((item, index) => {
                  const rank = index + 1
                  const { owner, name } = splitRepoFullName(item.fullName)
                  return (
                    <li key={item.url} className="github-trending-card">
                      <div className="github-trending-card-top">
                        <span className={`github-trending-rank ${rankTone(rank)}`} aria-hidden="true">{rank}</span>
                        <div className="github-trending-card-heading">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="github-trending-repo-link"
                          >
                            <span className="github-trending-repo-owner">{owner}</span>
                            {name ? (
                              <>
                                <span className="github-trending-repo-slash" aria-hidden="true">/</span>
                                <span className="github-trending-repo-name">{name}</span>
                              </>
                            ) : null}
                          </a>
                          <div className="github-trending-card-meta">
                            {item.language ? (
                              <span className="github-trending-lang">
                                <span
                                  className="github-trending-lang-dot"
                                  style={{ background: languageDotColor(item.language) }}
                                  aria-hidden="true"
                                />
                                {item.language}
                              </span>
                            ) : null}
                            <span className="github-trending-stars">
                              <span className="github-trending-stars-icon" aria-hidden="true">★</span>
                              {formatStarCount(item.stars)} 星标
                            </span>
                          </div>
                        </div>
                      </div>

                      {item.descriptionZh || item.description ? (
                        <p className="github-trending-desc">
                          {item.descriptionZh || item.description}
                        </p>
                      ) : null}
                      {item.descriptionZh && item.description ? (
                        <p className="github-trending-desc-en">{item.description}</p>
                      ) : null}
                      {item.reason ? (
                        <p className="github-trending-reason">
                          <span className="github-trending-reason-label">入选原因</span>
                          {item.reason}
                        </p>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            </>
          ) : (
            <div className="github-trending-empty">
              {snapshot.status === 'index-unavailable'
                ? '清单暂时无法读取，请稍后再试。'
                : snapshot.selectedDate
                  ? `${snapshot.selectedDate} 还没有可展示的清单，换一个日期看看。`
                  : '暂时没有可展示的热门仓库清单。'}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}