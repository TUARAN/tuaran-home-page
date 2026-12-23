'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { pickBookSection } from '../../components/book-reader/navigation.mjs'
import { BOOK_GROUPS } from '../../../../lib/interaction/interactionBook.mjs'
import styles from './chapterNav.module.css'

const ACTIVATION_LINE = 164

function groupItems(part) {
  return part.groups ? part.groups.flatMap((group) => group.items || []) : (part.items || [])
}

export default function ChapterNav({ chapters = BOOK_GROUPS }) {
  const groups = chapters?.length ? chapters : BOOK_GROUPS
  const entries = useMemo(
    () => groups.flatMap((part) => [
      ...(part.id ? [{ id: part.id }] : []),
      ...(part.groups
        ? part.groups.flatMap((group) => [
            ...(group.id ? [{ id: group.id }] : []),
            ...(group.items || []),
          ])
        : (part.items || [])),
    ]).filter((item) => item.id),
    [groups],
  )
  const ids = useMemo(() => entries.map((item) => item.id), [entries])
  const chapterCount = useMemo(
    () => groups.flatMap(groupItems).filter((item) => /^第.+章/.test(item.label || '')).length,
    [groups],
  )
  const caption = useMemo(
    () => groups.filter((part) => part.title).map((part) => part.title).join(' · '),
    [groups],
  )
  const [activeId, setActiveId] = useState(() => ids[0] || '')
  const [progress, setProgress] = useState(0)
  const listRef = useRef(null)
  const manualUntil = useRef(0)

  useEffect(() => {
    let frame = 0
    const sync = () => {
      frame = 0
      const active = pickBookSection(ids.map((id) => {
        const node = document.getElementById(id)
        return { id, top: node ? node.getBoundingClientRect().top : NaN }
      }), ACTIVATION_LINE)
      if (!active) return
      setActiveId(active)
      const index = ids.indexOf(active)
      setProgress(ids.length > 1 ? Math.round((index / (ids.length - 1)) * 100) : 100)
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(sync)
    }
    const holdManual = () => { manualUntil.current = Date.now() + 1400 }
    sync()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    const list = listRef.current
    list?.addEventListener('wheel', holdManual, { passive: true })
    list?.addEventListener('touchmove', holdManual, { passive: true })
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      list?.removeEventListener('wheel', holdManual)
      list?.removeEventListener('touchmove', holdManual)
    }
  }, [ids])

  useEffect(() => {
    const list = listRef.current
    if (!list || Date.now() < manualUntil.current) return
    const link = list.querySelector(`[data-toc-id="${activeId}"]`)
    if (!link) return
    const top = link.offsetTop
    const bottom = top + link.offsetHeight
    if (top < list.scrollTop + 12) list.scrollTop = Math.max(0, top - 12)
    else if (bottom > list.scrollTop + list.clientHeight - 12) list.scrollTop = bottom - list.clientHeight + 12
  }, [activeId])

  return (
    <nav aria-label="章节目录" className={styles.nav}>
      <div className={styles.head}>
        <div className={styles.headTop}>
          <p className={styles.kicker}>Contents</p>
          <span className={styles.count}>{chapterCount} 章</span>
        </div>
        <p className={styles.title}>章节目录</p>
        <p className={styles.caption}>{caption}</p>
        <div className={styles.progressRow}>
          <span>阅读进度</span>
          <strong>{progress}%</strong>
        </div>
        <div className={styles.track} role="progressbar" aria-label="阅读进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div ref={listRef} className={styles.list}>
        {groups.map((group, index) => (
          <section key={group.id || group.heading || index} className={styles.group}>
            {group.id ? (
              <a href={`#${group.id}`} data-toc-id={group.id} className={styles.groupHead} aria-current={group.id === activeId ? 'location' : undefined}>
                <span className={styles.groupNo}>{group.badge || String(index + 1).padStart(2, '0')}</span>
                <span>{group.heading}</span>
              </a>
            ) : (
              <p className={styles.groupHead}>
                <span className={styles.groupNo}>{group.badge || String(index + 1).padStart(2, '0')}</span>
                <span>{group.heading}</span>
              </p>
            )}
            {group.groups ? group.groups.map((subgroup) => (
              <div key={subgroup.id || subgroup.heading} className={styles.subgroup}>
                {subgroup.id ? (
                  <a href={`#${subgroup.id}`} data-toc-id={subgroup.id} className={styles.subgroupHead} aria-current={subgroup.id === activeId ? 'location' : undefined}>{subgroup.heading}</a>
                ) : <p className={styles.subgroupHead}>{subgroup.heading}</p>}
                <ol className={styles.items}>
                  {(subgroup.items || []).map((chapter) => (
                    <li key={chapter.id || chapter.href}>
                      <a
                        href={chapter.href || `#${chapter.id}`}
                        data-toc-id={chapter.id || chapter.href}
                        aria-current={chapter.id === activeId ? 'true' : undefined}
                        className={`${styles.item} ${chapter.depth ? styles['depth' + Math.min(chapter.depth, 2)] : ''}`}
                      >
                        <span className={styles.dot} aria-hidden="true" />
                        <span>{chapter.label}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </div>
            )) : (
              <ol className={styles.items}>
                {(group.items || []).map((chapter) => (
                  <li key={chapter.id || chapter.href}>
                    <a
                      href={chapter.href || `#${chapter.id}`}
                      data-toc-id={chapter.id || chapter.href}
                      aria-current={chapter.id === activeId ? 'true' : undefined}
                      className={`${styles.item} ${chapter.depth ? styles['depth' + Math.min(chapter.depth, 2)] : ''}`}
                    >
                      <span className={styles.dot} aria-hidden="true" />
                      <span>{chapter.label}</span>
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>
    </nav>
  )
}
