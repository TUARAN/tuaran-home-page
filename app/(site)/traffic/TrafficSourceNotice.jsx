'use client'

import { useEffect, useState } from 'react'

import { pick } from '../../../lib/site/i18n'
import { useLocale } from '../components/LocaleProvider'

export default function TrafficSourceNotice() {
  const { locale } = useLocale()
  const [stats, setStats] = useState(null)

  useEffect(() => {
    let active = true
    fetch('/api/site-traffic-stats', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (active) setStats(payload)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  if (!stats) return null

  const umamiFallback = Boolean(stats.fallback) && stats.source === 'umami'
  const internalPrimary = stats.source === 'internal' && !stats.fallback

  if (internalPrimary) {
    return (
      <div
        className="mb-6 rounded-xl border border-sky-200/80 bg-sky-50/80 px-4 py-3 text-sm leading-6 text-sky-950 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-100"
        role="status"
      >
        <p className="font-medium">
          {pick(locale, '页脚累计使用站内自建数据（D1 有效阅读口径）', 'Footer totals use on-site D1 qualified reads')}
        </p>
        <p className="mt-1 text-[13px] opacity-90">
          {pick(
            locale,
            'Umami Cloud Hobby 只保留最近 6 个月，累计数会随时间下降，因此不再用作页脚总浏览量；下方 Umami 面板仅作趋势参考。',
            'Umami Cloud Hobby retains only the last 6 months, so its cumulative total shrinks over time and is no longer used for footer totals. The Umami panel below is for trend reference only.',
          )}
        </p>
      </div>
    )
  }

  if (umamiFallback) {
    return (
      <div
        className="mb-6 rounded-xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
        role="status"
      >
        <p className="font-medium">
          {pick(locale, '站内 D1 统计暂不可用，当前暂用 Umami 展示', 'On-site D1 stats are unavailable; showing Umami for now')}
        </p>
        <p className="mt-1 text-[13px] opacity-90">
          {pick(
            locale,
            'Umami Cloud Hobby 只保留最近 6 个月，累计数会随时间下降；D1 恢复后页脚会自动切回站内自建口径。',
            'Umami Cloud Hobby retains only the last 6 months, so its cumulative total shrinks over time. The footer will switch back to on-site D1 counts when available.',
          )}
        </p>
      </div>
    )
  }

  if (stats.status === 'unavailable') {
    return (
      <div
        className="mb-6 rounded-xl border border-amber-200/80 bg-amber-50/90 px-4 py-3 text-sm leading-6 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100"
        role="status"
      >
        <p className="font-medium">
          {pick(locale, '访问统计暂不可用', 'Traffic stats are temporarily unavailable')}
        </p>
        <p className="mt-1 text-[13px] opacity-90">
          {pick(locale, '站内 D1 与 Umami 都暂时无法读取，请稍后再试。', 'Neither on-site D1 nor Umami can be read right now. Please try again later.')}
        </p>
      </div>
    )
  }

  return null
}