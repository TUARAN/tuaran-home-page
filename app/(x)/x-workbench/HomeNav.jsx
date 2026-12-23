'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { pickBookSection } from '../../(site)/components/book-reader/navigation.mjs'
import { WORKBENCH_PLATFORMS } from '../../../lib/x/workbench/platforms.mjs'
import { homeSections } from './homeSections.mjs'
import s from './homeNav.module.css'

const ACTIVATION_LINE = 164

/** 首页侧边目录：桌面吸附在左侧，窄屏变成顶栏下方可横滑的一行。 */
export default function HomeNav({ platform, onPlatformChange }) {
  const sections = useMemo(() => homeSections(platform), [platform])
  const [activeId, setActiveId] = useState(sections[0].id)
  const listRef = useRef(null)

  useEffect(() => {
    let frame = 0
    const sync = () => {
      frame = 0
      const page = document.documentElement
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= page.scrollHeight - 4
      const active = atEnd ? sections[sections.length - 1].id : pickBookSection(sections.map(({ id }) => ({
        id,
        top: document.getElementById(id)?.getBoundingClientRect().top ?? NaN,
      })), ACTIVATION_LINE)
      if (active) setActiveId(active)
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(sync)
    }
    sync()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [sections])

  // 窄屏横滑时让当前栏目留在可视范围；只动目录自身，不动页面。
  useEffect(() => {
    const list = listRef.current
    const link = list?.querySelector(`[data-section="${activeId}"]`)
    if (!link || list.scrollWidth <= list.clientWidth) return
    list.scrollLeft = link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2
  }, [activeId])

  return (
    <nav className={s.nav} aria-label="本页目录">
      <p className={s.title}>目录</p>
      <ul ref={listRef} className={s.list}>
        {sections.map((section) => (
          <li key={section.id}>
            <a
              className={s.item}
              href={`#${section.id}`}
              data-section={section.id}
              aria-current={section.id === activeId ? 'location' : undefined}
            >
              {section.label}
            </a>
            {section.id === 'platforms' ? (
              <div className={s.platforms} role="group" aria-label="切换平台">
                {WORKBENCH_PLATFORMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={s.platform}
                    aria-pressed={item.id === platform}
                    onClick={() => onPlatformChange(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </nav>
  )
}
