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

export default function HomeCodexResetCard({ mobile = false }) {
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
    const viewport = window.matchMedia('(max-width: 767px)')
    let timer
    function syncViewport() {
      clearInterval(timer)
      controller?.abort()
      active = viewport.matches === mobile
      if (!active) return
      refresh()
      timer = setInterval(refresh, 5 * 60 * 1000)
    }
    syncViewport()
    viewport.addEventListener('change', syncViewport)
    return () => {
      viewport.removeEventListener('change', syncViewport)
      active = false
      controller?.abort()
      clearInterval(timer)
    }
  }, [mobile])

  const hasFeatured = Boolean(model.featured)
  // 常驻卡片：未拿到实时快照时不报「暂无预告」，避免接口失败被读成没有重置
  const headline = hasFeatured || live ? homeStripHeadline(model) : '更新中'
  const kicker = hasFeatured || live ? model.kicker : '同步中'
  const subline = homeStripSubline(model)
  const summary = subline ? `${headline} · ${subline}` : headline

  return (
    <section className={mobile ? "flex flex-1" : `${styles.promo} ${styles.calendar}`} aria-label="Codex 重置日历">
      <Link
        href={CODEX_RESET_PATH}
        className={mobile ? "flex min-w-0 flex-1 flex-col gap-2 no-underline" : styles.card}
        aria-label={`Codex 重置日历，${kicker}，${summary}`}
        data-analytics-event="entry_click"
        data-analytics-surface="home_codex_reset"
        data-analytics-destination-kind="tool"
        data-analytics-destination-id="codex-reset"
      >
        <div className={mobile ? "home-alliance-h5-head" : styles.heading}>
          <h2 className={mobile ? "home-alliance-h5-name" : "font-serif"}>
            <T zh="Codex 重置日历" en="Codex reset calendar" />
          </h2>
          <span className={mobile ? "home-alliance-h5-kicker" : styles.tag}>{kicker}</span>
        </div>
        <div className={mobile ? "home-alliance-h5-desc" : styles.copy}>
          <HomeSectionCouplet section="resetCalendar" />
        </div>
        <svg className={styles.orbit} aria-hidden="true" viewBox="0 0 144 108" fill="none" stroke="currentColor">
          <circle cx="72" cy="54" r="49" strokeDasharray="1 5.41" strokeWidth="3" />
          <circle cx="72" cy="54" r="40" fill="var(--sem-warn-bg)" />
          <IconCalendarEvent x="45" y="27" size={54} stroke={1.45} />
          <path d="M119 8q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10Z" fill="currentColor" />
        </svg>
        <span className={mobile ? "mt-auto flex flex-col gap-2" : styles.action}>
          <span className={mobile ? "home-alliance-h5-desc break-words" : undefined}>{summary}</span>
          <span className={mobile ? "home-alliance-h5-cta" : "inline-flex shrink-0 items-center gap-1"}>
            <T zh="查看日历" en="Calendar" />
            <IconArrowUpRight size={16} aria-hidden="true" />
          </span>
        </span>
      </Link>
    </section>
  )
}
