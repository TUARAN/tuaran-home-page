'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { IconPlayerPlayFilled, IconX } from '@tabler/icons-react'

import { pick } from '../../../lib/site/i18n'
import { T, useLocale } from './LocaleProvider'
import styles from './HomeFilm.module.css'

const FILM = '/videos/2aran-orbit.mp4'

function OrbitDiagram() {
  return (
    <svg className={styles.orbit} viewBox="0 0 360 320" fill="none" stroke="currentColor" aria-hidden="true">
      <g transform="translate(182 158)">
        <circle r="132" strokeDasharray="1 6.46" strokeWidth="6" opacity=".45" />
        <path d="M-160 0H154M0-148V148" strokeDasharray="2 5" opacity=".6" />
        <circle r="114" opacity=".5" />
        <g transform="rotate(22)">
          <circle r="90" fill="var(--site-panel-strong)" />
          <g opacity=".7">
            {[24, 46, 65, 79, 87].map((r) => <ellipse key={r} rx={r} ry="90" />)}
            <path d="M0-90V90M-90 0H90M-86-26H86M-86 26H86M-75-50H75M-75 50H75M-56-70H56M-56 70H56" />
          </g>
        </g>
        <g transform="rotate(-32)" stroke="var(--orbit-accent)">
          <path d="M-87-21C-175-17-206 16-127 28S166 36 166 0Q166-18 87-25" opacity=".35" />
          <path d="M-83-35C-207-17-192 40 0 40S207-17 83-35" strokeWidth="2" />
          <circle cx="-72" cy="36" r="5" fill="var(--orbit-accent)" />
          <circle cx="124" cy="-26" r="8" fill="var(--orbit-accent)" />
        </g>
        <path d="M-123-76h14m-7-7v14M108 78h14m-7-7v14" />
      </g>
    </svg>
  )
}

export default function HomeFilm() {
  const { locale } = useLocale()
  const dialog = useRef(null)
  const video = useRef(null)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)

  function playFilm() {
    // Mount on demand while keeping play() inside the user gesture on mobile Safari.
    flushSync(() => setOpen(true))
    dialog.current.showModal()
    const player = video.current
    player.play().catch(() => {
      if (player.error && player === video.current) setFailed(true)
    })
  }

  function stopFilm() {
    const player = video.current
    player.pause()
    player.removeAttribute('src')
    player.load()
    setOpen(false)
    setFailed(false)
  }

  return (
    <>
      <button type="button" className={styles.cover} onClick={playFilm} aria-haspopup="dialog">
        <OrbitDiagram />
        <span className={styles.wordmark} aria-hidden="true">2aran</span>
        <span className={styles.caption}><T zh="涂阿燃的网络日志" en="TUARAN’s Weblog" /></span>
        <span className={styles.play}>
          <IconPlayerPlayFilled size={15} aria-hidden="true" />
          <T zh="播放短片" en="Play film" />
          <span className={styles.duration}>0:15</span>
        </span>
      </button>
      {open && (
        <dialog ref={dialog} onClose={stopFilm} className={styles.dialog}
          onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}
          aria-label={pick(locale, '涂阿燃的网络日志，15 秒短片', 'TUARAN’s Weblog, 15-second film')}>
          <button type="button" className={styles.close} onClick={() => dialog.current.close()}
            aria-label={pick(locale, '关闭短片', 'Close film')}><IconX size={22} /></button>
          <video ref={video} src={FILM} playsInline controls preload="none"
            aria-label={pick(locale, '站点短片，配乐无旁白', 'Site introduction, music only')}
            onError={() => setFailed(true)} />
          {failed && <a className={styles.fallback} href={FILM}><T zh="打开视频文件" en="Open video file" /></a>}
        </dialog>
      )}
    </>
  )
}
