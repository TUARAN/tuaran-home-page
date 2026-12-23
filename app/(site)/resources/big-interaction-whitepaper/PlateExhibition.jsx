'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'

import styles from './whitepaper.module.css'

export default function PlateExhibition({ plates }) {
  const closeButtonRef = useRef(null)
  const openerRef = useRef(null)
  const [enlarged, setEnlarged] = useState(null)

  useEffect(() => {
    if (!enlarged) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closePlate()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [enlarged])

  function openPlate(plate, event) {
    openerRef.current = event.currentTarget
    setEnlarged(plate)
  }

  function closePlate() {
    setEnlarged(null)
    openerRef.current?.focus?.()
  }

  return (
    <section id="plates" className={styles.exhibition} aria-label="大互动图版展览">
      <div className={styles.exhibitionHeader}>
        <div>
          <p className={styles.sectionIndex}>THE EXHIBITION / 01—{String(plates.length).padStart(2, '0')}</p>
          <h2>从日常出发，走向互动</h2>
          <p>从七种社交互动方式，看日常习惯、行动反馈与持续练习。多张图版横向滚动展示，点击可放大查看。</p>
        </div>
        <p className={styles.exhibitionHint}><span aria-hidden="true">↔</span> 多张滚动 · 点击放大</p>
      </div>
      <div className={styles.exhibitionTrack}>
        <div className={styles.exhibitionRail}>
          {[0, 1].map((copy) => (
            <div key={copy} className={styles.exhibitionGroup} aria-hidden={copy === 1 ? 'true' : undefined}>
              {plates.map((plate, index) => (
                <button
                  key={`${copy}-${plate.src}`}
                  type="button"
                  className={styles.exhibitCard}
                  onClick={(event) => openPlate(plate, event)}
                  aria-label={`放大查看${plate.title}：${plate.viewpoint}`}
                  tabIndex={copy === 1 ? -1 : 0}
                >
                  <span className={styles.exhibitImage}>
                    <Image
                      src={plate.src}
                      width={plate.width}
                      height={plate.height}
                      alt={`${plate.title}：${plate.caption}`}
                      sizes="(max-width: 700px) 160px, 220px"
                      priority={copy === 0 && index === 0}
                    />
                  </span>
                  <span className={styles.exhibitCaption}>
                    <small>PLATE {String(index + 1).padStart(2, '0')} / {plate.title}</small>
                    <strong>{plate.viewpoint}</strong>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
      {enlarged ? (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label={`放大查看${enlarged.title}`}
          onClick={closePlate}
        >
          <figure className={styles.lightboxPanel} onClick={(event) => event.stopPropagation()}>
            <button
              ref={closeButtonRef}
              type="button"
              className={styles.lightboxClose}
              onClick={closePlate}
              aria-label="关闭放大图"
            >×</button>
            <Image
              src={enlarged.src}
              width={enlarged.width}
              height={enlarged.height}
              alt={`${enlarged.title}：${enlarged.caption}`}
              className={styles.lightboxImage}
              sizes="(max-width: 700px) 92vw, 880px"
            />
            <figcaption>
              <span>{enlarged.title}</span>
              <strong>{enlarged.viewpoint}</strong>
              <p>{enlarged.caption}</p>
            </figcaption>
          </figure>
        </div>
      ) : null}
    </section>
  )
}
