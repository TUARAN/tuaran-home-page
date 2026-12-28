'use client'

import Link from 'next/link'
import { IconArrowUpRight, IconCalendarEvent } from '@tabler/icons-react'
import { useEffect, useState } from 'react'

import HomeSectionCouplet from './HomeSectionCouplet'
import styles from './HomeRechargeCard.module.css'
import { T } from './LocaleProvider'
import {
  CODEX_RESET_PATH,
  FALLBACK_SNAPSHOT,
  homeCardModel,
  homeStripHeadline,
  homeStripSubline,
  todayBeijing,
} from '../../../lib/ai/codexResets'

export default function HomeCodexResetCard() {
  const [model, setModel] = useState(() => homeCardModel(FALLBACK_SNAPSHOT, todayBeijing()))
  const [live, setLive] = useState(false)

  useEffect(() => {
    let active = true
    let controller
    async function refresh() {
      controller?.abort()
      controller = new AbortController()
      try {
        const response = await fetch('/api/codex-resets', {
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
  // 常驻卡片：未拿到实时快照时不报「暂无预告」，避免接口失败被读成没有重置
  const headline = hasFeatured || live ? homeStripHeadline(model) : '更新中'
  const kicker = hasFeatured || live ? model.kicker : '同步中'
  const subline = homeStripSubline(model)
  const summary = subline ? `${headline} · ${subline}` : headline

  return (
    <section className={styles.promo} aria-label="Codex 重置日历">
      <Link
        href={CODEX_RESET_PATH}
        className={styles.card}
        aria-label={`Codex 重置日历，${kicker}，${summary}`}
        data-analytics-event="entry_click"
        data-analytics-surface="home_codex_reset"
        data-analytics-destination-kind="tool"
        data-analytics-destination-id="codex-reset"
      >
        <div className={styles.heading}>
          <h2 className="font-serif">
            <T zh="Codex 重置日历" en="Codex reset calendar" />
          </h2>
          <span className={styles.tag}>{kicker}</span>
        </div>
        <div className={styles.copy}>
          <HomeSectionCouplet section="resetCalendar" />
        </div>
        <svg className={styles.orbit} aria-hidden="true" viewBox="0 0 144 108" fill="none" stroke="currentColor">
          <circle cx="72" cy="54" r="49" strokeDasharray="1 5.41" strokeWidth="3" />
          <circle cx="72" cy="54" r="40" fill="var(--sem-warn-bg)" />
          <IconCalendarEvent x="45" y="27" size={54} stroke={1.45} />
          <path d="M119 8q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10Z" fill="currentColor" />
        </svg>
        <span className={styles.action}>
          <span>{summary}</span>
          <span className="inline-flex shrink-0 items-center gap-1">
            <T zh="查看日历" en="Calendar" />
            <IconArrowUpRight size={16} aria-hidden="true" />
          </span>
        </span>
      </Link>
    </section>
  )
}
