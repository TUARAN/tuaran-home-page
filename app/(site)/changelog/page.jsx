import Link from 'next/link'
import review from '../../../docs/context/annual-review-2026.md?raw'
import { renderMarkdown } from '../../../lib/research/markdown'

import PageContainer from '../components/PageContainer'
import ChangelogTimelineClient from './ChangelogTimelineClient'
import { listSiteHonorsSorted } from '../../../lib/site/siteHonors'
import {
  CHANGELOG as changelog,
  CHANGELOG_TOTAL_COMMITS as totalCommits,
  EARLIEST_CHANGELOG as earliest,
  LATEST_CHANGELOG as latest,
} from '../../../lib/automation/changelogData'

export const dynamic = 'force-static'

export const metadata = {
  title: '站点更新记录',
  description: '从 git 提交历史归纳而来的 2aran.com 站点更新记录，可按周、月、季度和年度查看功能演进与内容建设。',
  alternates: { canonical: '/changelog' },
  robots: { index: false, follow: true },
}


export default function ChangelogPage() {
  const activeWeeks = new Set(changelog.map((entry) => entry.week)).size
  const honors = listSiteHonorsSorted()
  const latestHonor = honors[0]

  return (
    <PageContainer className="py-8 md:py-10">
      <header className="border-b border-[#dee0db] pb-6 dark:border-gray-800">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#767869] dark:text-[#8e9ab0]">
          Site Changelog · 站点更新记录
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold tracking-wide text-[#15140f] dark:text-gray-100 md:text-3xl">
          功能与内容更新记录
        </h1>
        <p className="mt-3 max-w-3xl text-[14px] leading-7 text-[#51514a] dark:text-gray-300">
          按自然周查看已完成的功能与内容更新，也可以切换到月度、季度和年度。部分历史记录还列有后续计划。
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['起点', earliest.range.split(' 至 ')[0]],
            ['最近', latest.range.split(' 至 ').at(-1)],
            ['活跃周', `${activeWeeks} 周`],
            ['归纳提交', `${totalCommits} 次`],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-[#dfe0d8] bg-white/[0.72] px-3 py-2 dark:border-[#232c36] dark:bg-[#121821]/[0.72]"
            >
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#858876] dark:text-[#8e9ab0]">
                {label}
              </dt>
              <dd className="mt-1 text-[15px] font-semibold text-[#15140f] dark:text-gray-100">{value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <section
        aria-label="荣誉墙入口"
        className="mb-8 rounded-2xl border border-[#dfe0d8] bg-[linear-gradient(135deg,#fff9e6_0%,#ffffff_55%)] px-4 py-4 dark:border-[#232c36] dark:bg-[linear-gradient(135deg,#2a2414_0%,#121821_55%)] sm:px-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#858876] dark:text-[#8e9ab0]">
              Site Honors · 站点荣誉墙
            </p>
            <p className="mt-1 text-[14px] leading-6 text-[#51514a] dark:text-gray-300">
              更新记录按月周归纳代码与内容交付；荣誉墙收录平台推送给站长的里程碑卡片与外部认可，附原始截图。
              {latestHonor ? (
                <span className="block text-[13px] text-[#666] dark:text-gray-400">
                  最近：{latestHonor.title}（{latestHonor.dateLabel}）
                </span>
              ) : null}
            </p>
          </div>
          <Link
            href="/honors"
            className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#f4b400] bg-white px-4 py-2.5 text-sm font-semibold text-[#1a73e8] no-underline transition hover:border-[#e37400] hover:bg-[#fffdf6] dark:border-[#b8860b] dark:bg-[#1e242c] dark:text-[#8ab4f8] dark:hover:bg-[#252d38]"
          >
            打开荣誉墙
            {honors.length ? (
              <span className="ml-2 font-mono text-[11px] font-normal text-[#858876] dark:text-[#8e9ab0]">
                {honors.length} 条
              </span>
            ) : null}
          </Link>
        </div>
      </section>

      <details id="annual-review-2026" className="group mb-8 rounded-2xl border border-[var(--site-line)] bg-[var(--site-panel)] px-4 sm:px-5">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 [&::-webkit-details-marker]:hidden">
          <span>
            <strong className="block text-base">2026 智能体年终述职</strong>
            <span className="mt-1 block text-sm text-[var(--site-muted)]">工程、内容、读者与收入 · 数据截至 2026-12-11</span>
          </span>
          <span className="shrink-0 text-sm group-open:hidden">展开全文 ↓</span>
          <span className="hidden shrink-0 text-sm group-open:inline">收起 ↑</span>
        </summary>
        <article
          className="prose prose-sm max-w-none border-t border-[var(--site-line)] py-5 [overflow-wrap:anywhere] dark:prose-invert [&_.table-scroll]:overflow-x-auto [&_table]:min-w-[32rem]"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(review.replace(/^(#{1,3}) /gm, '#$1 ')) }}
        />
      </details>

      <ChangelogTimelineClient entries={changelog} />
    </PageContainer>
  )
}
