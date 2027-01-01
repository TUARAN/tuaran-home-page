'use client'

import Link from 'next/link'
import { Children, Fragment, useEffect, useState } from 'react'
import { IconChartBar } from '@tabler/icons-react'

import { pick } from '../../../lib/site/i18n'
import { useLocale } from './LocaleProvider'
import { useSitePresence } from './SitePresenceProvider'

function formatCount(value, locale) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return '—'
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
    notation: n >= 10_000 ? 'compact' : 'standard',
    maximumFractionDigits: n >= 10_000 ? 1 : 0,
  }).format(n)
}

function readPageResponseMs() {
  if (typeof performance === 'undefined') return null
  const [nav] = performance.getEntriesByType('navigation')
  if (!nav) return null
  const ms = nav.responseStart - nav.startTime
  if (!Number.isFinite(ms) || ms < 0) return null
  return Math.round(ms)
}

function formatResponseMs(ms) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—'
  return `${Math.round(ms)}ms`
}

function StatPair({ value, label, hint }) {
  return (
    <span className="inline-flex items-baseline gap-1.5" title={hint || undefined}>
      <span className="text-[12px] text-[var(--site-faint)]">{label}</span>
      <span className="tabular-nums text-[13px] font-medium text-[var(--site-ink)]">{value}</span>
    </span>
  )
}

const sectionRuleClass =
  'border-b border-[color-mix(in_srgb,var(--site-line)_48%,transparent)] pb-2'

function StatVRule() {
  return (
    <span
      className="mx-2.5 inline-block h-[0.85em] w-px shrink-0 translate-y-[0.06em] bg-[color-mix(in_srgb,var(--site-line)_62%,transparent)]"
      aria-hidden="true"
    />
  )
}

function StatMetrics({ children }) {
  const items = Children.toArray(children).filter(Boolean)
  return (
    <span className="inline-flex flex-wrap items-baseline gap-y-1">
      {items.map((item, index) => (
        <Fragment key={index}>
          {index > 0 ? <StatVRule /> : null}
          {item}
        </Fragment>
      ))}
    </span>
  )
}

function StatRow({ title, children, className = '' }) {
  return (
    <div className={['flex min-w-0 flex-wrap items-baseline gap-y-1', className].join(' ')}>
      {title ? (
        <>
          <span className="shrink-0 text-[11px] font-medium text-[var(--site-muted)]">{title}</span>
          <StatVRule />
        </>
      ) : null}
      <StatMetrics>{children}</StatMetrics>
    </div>
  )
}

function metricHints(source, locale) {
  if (source === 'internal') {
    return {
      totalPv: pick(locale, '站内 D1 · 白名单内容页可见 ≥8 秒后累计', 'Site D1 · content pages visible ≥8s'),
      weekPv: pick(locale, '近 7 天有效阅读次数', 'Qualified reads in the last 7 days'),
      weekUv: pick(locale, '近 7 天去重读者（账号或访客指纹）', 'Distinct readers in the last 7 days'),
      totalVisitors: pick(locale, '历史去重读者（账号或访客指纹）', 'Distinct readers all time'),
    }
  }
  return {
    totalPv: pick(locale, 'Umami · 历史累计 PV', 'Umami · all-time pageviews'),
    weekPv: pick(locale, '近 7 天页面浏览', 'Pageviews in the last 7 days'),
    weekUv: pick(locale, '近 7 天访客', 'Visitors in the last 7 days'),
    totalVisitors: pick(locale, 'Umami · 历史累计访客', 'Umami · all-time visitors'),
  }
}

export default function SiteFooterTrafficStats({ className = '' }) {
  const { locale } = useLocale()
  const onlineCount = useSitePresence()
  const [stats, setStats] = useState(null)
  const [responseMs, setResponseMs] = useState(null)

  useEffect(() => {
    setResponseMs(readPageResponseMs())
  }, [])

  useEffect(() => {
    let active = true
    fetch('/api/site-traffic-stats?v=2', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (active && payload?.status === 'ok') setStats(payload)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const source = stats?.source === 'internal' ? 'internal' : 'umami'
  const hints = metricHints(source, locale)
  const detailPath = stats?.detailPath || '/traffic'
  const totalPvValue = formatCount(stats?.totalPv, locale)
  const weekPvValue = formatCount(stats?.weekPv, locale)
  const weekUvValue = formatCount(stats?.weekUv, locale)
  const totalVisitorsValue = formatCount(stats?.totalVisitors, locale)
  const onlineValue = onlineCount == null ? '—' : formatCount(onlineCount, locale)
  const usingFallback = Boolean(stats?.fallback)
  const currentLatencyValue = formatResponseMs(responseMs)
  const avgLatencyMs = stats?.avgLatencyMs ?? stats?.lastProbeLatencyMs
  const avgLatencyValue = formatResponseMs(avgLatencyMs)
  const currentLatencyHint = pick(
    locale,
    '本页 HTML 首字节时间（TTFB），来自当前浏览器 Navigation Timing',
    'Time to first byte for this page (Navigation Timing in your browser)',
  )
  const avgLatencyHint = pick(
    locale,
    '近 24 小时站点可用性探测成功样本的平均响应耗时',
    'Mean response time from successful availability probes in the last 24 hours',
  )
  const onlineHint = pick(locale, '过去 25 分钟内活跃的浏览器数量', 'Browsers active in the past 25 minutes')

  const labels = {
    totalPv: pick(locale, '总浏览量', 'Total views'),
    weekPv: pick(locale, '7 日 PV', '7d PV'),
    weekUv: pick(locale, '7 日 UV', '7d UV'),
    currentLatency: pick(locale, '现在延时', 'Now'),
    avgLatency: pick(locale, '平均延时', 'Avg'),
    totalVisitors: pick(locale, '累计访问人数', 'Total visitors'),
    online: pick(locale, '当前在线人数', 'Online now'),
    siteLatency: pick(locale, '网站延时', 'Site latency'),
    visitors: pick(locale, '访问人数', 'Visitors'),
  }

  return (
    <div
      className={[
        'site-footer-traffic-stats w-full text-[13px] leading-snug',
        !stats ? 'opacity-80' : '',
        className,
      ].join(' ')}
      aria-label={pick(locale, '本站访问数据', 'Site visit stats')}
      aria-busy={!stats}
    >
      <div className={sectionRuleClass}>
        <Link
          href={detailPath}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--site-ink)] underline decoration-[color-mix(in_srgb,var(--site-line)_75%,transparent)] underline-offset-[3px] transition-colors hover:decoration-[var(--site-muted)]"
          title={pick(locale, '打开 Umami 访问统计', 'Open the Umami traffic dashboard')}
        >
          <IconChartBar size={14} stroke={1.8} aria-hidden="true" />
          {pick(locale, '访问统计', 'Traffic')}
        </Link>
      </div>

      <div className="mt-3 flex flex-col gap-2.5 lg:flex-row lg:items-baseline lg:justify-between lg:gap-10">
        <StatRow>
          <StatPair value={totalPvValue} label={labels.totalPv} hint={hints.totalPv} />
          <StatPair value={weekPvValue} label={labels.weekPv} hint={hints.weekPv} />
          <StatPair value={weekUvValue} label={labels.weekUv} hint={hints.weekUv} />
        </StatRow>

        <StatRow title={labels.siteLatency}>
          <StatPair value={currentLatencyValue} label={labels.currentLatency} hint={currentLatencyHint} />
          <StatPair value={avgLatencyValue} label={labels.avgLatency} hint={avgLatencyHint} />
        </StatRow>

        <StatRow title={labels.visitors}>
          <StatPair value={totalVisitorsValue} label={labels.totalVisitors} hint={hints.totalVisitors} />
          {onlineValue !== '—' ? (
            <span className="inline-flex items-baseline gap-1.5" title={onlineHint}>
              <span className="text-[12px] text-[var(--site-faint)]">{labels.online}</span>
              <span className="mb-[2px] h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="tabular-nums text-[13px] font-medium text-[var(--site-ink)]">{onlineValue}</span>
            </span>
          ) : null}
        </StatRow>
      </div>

      {usingFallback ? (
        <p className="mt-2 text-[11px] leading-relaxed text-[var(--site-faint)]">
          <Link
            href="/traffic#qualified-reads"
            className="text-[var(--site-muted)] underline decoration-[var(--site-line)] underline-offset-2 hover:text-[var(--site-ink)]"
          >
            {pick(
              locale,
              '站内 D1 统计暂不可用，当前暂用 Umami（仅保留近 6 个月）',
              'On-site D1 stats unavailable; showing Umami (6-month retention)',
            )}
          </Link>
        </p>
      ) : null}
    </div>
  )
}
