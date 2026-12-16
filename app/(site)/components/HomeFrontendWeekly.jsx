'use client'

import { IconNews } from '@tabler/icons-react'
import { useEffect, useState } from 'react'

import {
  FRONTEND_WEEKLY_PATH,
  homeFrontendWeeklyKicker,
  selectHomeFrontendWeeklyPreview,
} from '../../../lib/home/homeFrontendWeekly.mjs'
import HomeSectionCouplet from './HomeSectionCouplet'
import { HomeSectionIconGlyph, HomeSectionIconLink } from './HomeSectionIconAction'
import { T } from './LocaleProvider'

function hasItems(preview) {
  return Array.isArray(preview?.items) && preview.items.length > 0
}

export default function HomeFrontendWeekly({ initial }) {
  const [preview, setPreview] = useState(() => (hasItems(initial) ? initial : selectHomeFrontendWeeklyPreview(null)))

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch('/api/frontend-weekly?view=home', { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) return
        const data = await response.json()
        const next = data?.preview
        const items = Array.isArray(next?.items)
          ? next.items.filter((item) => item?.title && item?.href).slice(0, 5)
          : []
        if (!data?.ok || !items.length) return
        setPreview({
          issueId: next.issueId ?? null,
          issueTitle: String(next.issueTitle || ''),
          items,
        })
      } catch (error) {
        if (error?.name !== 'AbortError') return
      }
    }
    load()
    return () => controller.abort()
  }, [])

  if (!hasItems(preview)) return null

  const kicker = homeFrontendWeeklyKicker(preview)

  return (
    <div className="home-masonry-item">
      <section className="home-work-stack home-frontend-weekly" aria-labelledby="home-frontend-weekly-title">
        <div className="home-work-heading">
          <div>
            <p className="home-kicker">
              <T zh={kicker.zh} en={kicker.en} />
            </p>
            <h2 id="home-frontend-weekly-title" className="home-section-title">
              <T zh="前端周刊" en="Frontend Weekly" />
            </h2>
            <HomeSectionCouplet section="frontendWeekly" />
          </div>
          <HomeSectionIconLink
            href={FRONTEND_WEEKLY_PATH}
            tone="frontendWeekly"
            aria-label="查看全部前端周刊"
            title="查看全部"
            data-analytics-event="entry_click"
            data-analytics-surface="home_frontend_weekly"
            data-analytics-destination-kind="page"
            data-analytics-destination-id={FRONTEND_WEEKLY_PATH}
          >
            <HomeSectionIconGlyph icon={IconNews} />
          </HomeSectionIconLink>
        </div>
        <ol className="home-frontend-weekly-list">
          {preview.items.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="home-frontend-weekly-item no-external-arrow"
                data-analytics-event="entry_click"
                data-analytics-surface="home_frontend_weekly"
                data-analytics-destination-kind="external"
                data-analytics-destination-id={item.href}
              >
                <span className="home-frontend-weekly-name">{item.title}</span>
                {item.section ? <span className="home-frontend-weekly-section">{item.section}</span> : null}
                {item.summary ? <span className="home-frontend-weekly-blurb">{item.summary}</span> : null}
              </a>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
