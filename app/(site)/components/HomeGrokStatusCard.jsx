'use client'

import Link from 'next/link'
import { IconHeartRateMonitor } from '@tabler/icons-react'
import { useEffect, useState } from 'react'

import HomeSectionCouplet from './HomeSectionCouplet'
import { HomeSectionIconGlyph, HomeSectionIconLink } from './HomeSectionIconAction'
import { T } from './LocaleProvider'
import {
  FALLBACK_SNAPSHOT,
  GROK_STATUS_PATH,
  homeCardModel,
  homeStripHeadline,
  homeStripSubline,
  todayBeijing,
} from '../../../lib/ai/grokStatus'

export default function HomeGrokStatusCard() {
  const [model, setModel] = useState(() => homeCardModel(FALLBACK_SNAPSHOT, todayBeijing()))
  const [live, setLive] = useState(false)

  useEffect(() => {
    let active = true
    let controller
    async function refresh() {
      controller?.abort()
      controller = new AbortController()
      try {
        const response = await fetch('/api/grok-status', {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const payload = await response.json()
        if (!payload?.snapshot?.events) throw new Error('invalid snapshot')
        if (active) {
          setModel(homeCardModel(payload.snapshot))
          setLive(true)
        }
      } catch (error) {
        if (active && error.name !== 'AbortError') {
          /* keep fallback model */
        }
      }
    }
    refresh()
    const timer = setInterval(refresh, 5 * 60 * 1000)
    return () => {
      active = false
      controller?.abort()
      clearInterval(timer)
    }
  }, [])

  const hasFeatured = Boolean(model.featured)
  const headline = hasFeatured || live ? homeStripHeadline(model) : model.overall?.label || '更新中'
  const kicker = hasFeatured || live ? model.kicker : (live ? model.overall?.label : '同步中')
  const subline = homeStripSubline(model)
  const summary = subline ? `${headline} · ${subline}` : headline

  return (
    <section className="home-section home-grok-status-panel" aria-label="Grok status">
      <div className="home-grok-status-panel-head home-heading-with-couplet">
        <div>
          <p className="home-kicker">Grok Status</p>
          <h2 className="home-section-title">
            <T zh="Grok 状态" en="Grok status" />
          </h2>
        </div>
        <HomeSectionCouplet section="grokStatus" />
        <HomeSectionIconLink href={GROK_STATUS_PATH} tone="grokStatus" aria-label="查看 Grok 状态日历详情" title="详情">
          <HomeSectionIconGlyph icon={IconHeartRateMonitor} />
        </HomeSectionIconLink>
      </div>

      <Link
        href={GROK_STATUS_PATH}
        className="home-grok-status-strip group no-underline"
        aria-label={hasFeatured ? `Grok 状态：${kicker} ${summary}` : `Grok 状态：${summary}`}
        data-analytics-event="entry_click"
        data-analytics-surface="home_grok_status"
        data-analytics-destination-kind="tool"
        data-analytics-destination-id="grok-status"
      >
        <span className="home-grok-status-strip-main">
          <span className="home-grok-status-strip-date">{headline}</span>
          {subline ? <span className="home-grok-status-strip-window">{subline}</span> : null}
        </span>
        <span className={`home-grok-status-strip-badge is-${model.kind}`}>{kicker}</span>
      </Link>
    </section>
  )
}