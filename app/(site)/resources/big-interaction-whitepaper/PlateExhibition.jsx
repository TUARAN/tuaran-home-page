'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

import styles from './whitepaper.module.css'

export default function PlateExhibition({ plates }) {
  const imageRef = useRef(null)
  const touchStart = useRef(null)
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [visible, setVisible] = useState(false)
  const [hovered, setHovered] = useState(false)
  const plate = plates[active]
  const count = plates.length
  const rotating = playing && visible && !hovered

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    setPlaying(!motion.matches)
    const stop = () => setPlaying(false)
    motion.addEventListener('change', stop)
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.intersectionRatio >= 0.5)
    }, { threshold: 0.5 })
    observer.observe(imageRef.current)
    return () => {
      motion.removeEventListener('change', stop)
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!rotating) return
    const timer = setInterval(() => {
      if (!document.hidden) setActive(current => (current + 1) % count)
    }, 10000)
    return () => clearInterval(timer)
  }, [rotating, count])

  function move(direction) {
    setPlaying(false)
    setActive(current => (current + direction + count) % count)
  }

  function finishSwipe(event) {
    const start = touchStart.current
    touchStart.current = null
    if (!start || event.touches.length) return
    const end = event.changedTouches[0]
    const dx = end.clientX - start.clientX
    const dy = end.clientY - start.clientY
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1)
  }

  return (
    <section
      id="plates"
      className={styles.exhibition}
      aria-label="大互动图版展览"
      aria-roledescription="轮播"
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          move(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <div className={styles.exhibitionHeader}>
        <div>
          <p className={styles.sectionIndex}>THE EXHIBITION / 01—{String(plates.length).padStart(2, '0')}</p>
          <h2>从日常出发，走向互动</h2>
          <p>从七种社交互动方式，看日常习惯、行动反馈与持续练习。</p>
        </div>
        <div className={styles.exhibitionControls} aria-label="图版切换">
          <span aria-live={rotating ? 'off' : 'polite'} aria-atomic="true">
            {String(active + 1).padStart(2, '0')} <i>/</i> {String(count).padStart(2, '0')}
            <span className="sr-only">{plate.title}</span>
          </span>
          <button type="button" onClick={() => setPlaying(value => !value)} aria-label={playing ? '暂停轮播' : '播放轮播'}>{playing ? 'Ⅱ' : '▶'}</button>
          <button type="button" onClick={() => move(-1)} aria-label="上一张图版">←</button>
          <button type="button" onClick={() => move(1)} aria-label="下一张图版">→</button>
        </div>
      </div>
      <figure
        className={styles.exhibit}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true) }}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setPlaying(false)}
        onTouchStart={event => { touchStart.current = event.touches.length === 1 ? event.touches[0] : null }}
        onTouchEnd={finishSwipe}
        onTouchCancel={() => { touchStart.current = null }}
      >
        <div className={styles.exhibitImage} ref={imageRef}>
          <a href={plate.src} target="_blank" rel="noopener noreferrer" aria-label={`查看${plate.title}原图`}>
            <Image src={plate.src} width={plate.width} height={plate.height} alt={`${plate.title}：${plate.caption}`} sizes="(max-width: 700px) 92vw, 650px" priority={active === 0} />
          </a>
        </div>
        <figcaption>
          <span>观点 {String(active + 1).padStart(2, '0')} / {plate.title}</span>
          <strong>{plate.viewpoint}</strong>
          <p>{plate.caption}</p>
        </figcaption>
      </figure>
      <div className={styles.exhibitionProgress} aria-hidden="true"><span style={{ transform: `translateX(${active * 100}%)`, width: `${100 / count}%` }} /></div>
    </section>
  )
}
