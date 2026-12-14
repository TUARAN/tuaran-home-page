'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { IconArrowDown, IconPlayerPauseFilled, IconPlayerPlayFilled, IconX } from '@tabler/icons-react'

import { pick } from '../../../lib/site/i18n'
import { T, useLocale } from './LocaleProvider'
import styles from './HomeFilm.module.css'

const FILM = '/videos/2aran-orbit.mp4'
const SKY = '/images/home/tuaran-orbit.webp'

// Project points at different depths. CSS hides this decorative layer for still modes.
function StarField({ paused }) {
  const ref = useRef(null)
  useEffect(() => {
    if (paused || !window.IntersectionObserver || !window.ResizeObserver) return
    const canvas = ref.current
    const hero = canvas.parentElement
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const stars = Array.from({ length: 340 }, () => ({
      x: Math.random() - 0.5, y: Math.random() - 0.5, z: Math.random(),
    }))
    let frame, last = 0, time = 0, dx = 0, dy = 0, tx = 0, ty = 0
    function move(event) {
      const rect = hero.getBoundingClientRect()
      tx = (event.clientX - rect.left) / rect.width - 0.5
      ty = (event.clientY - rect.top) / rect.height - 0.5
    }
    function reset() { tx = ty = 0 }
    function draw(now) {
      frame = requestAnimationFrame(draw)
      if (now - last < 1000 / 30) return
      time += Math.min(now - last, 60) / 1000
      last = now
      const { width, height } = canvas
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = '#dbeeff'
      dx += (tx - dx) * 0.08
      dy += (ty - dy) * 0.08
      for (const star of stars) {
        const z = (star.z + time * 0.028) % 1
        const depth = 1 / (1.2 - z)
        const x = width / 2 + (star.x * width - dx * 34) * depth
        const y = height / 2 + (star.y * height - dy * 22) * depth
        if (x < 0 || x > width || y < 0 || y > height * 0.83) continue
        ctx.globalAlpha = Math.min(z * 5, (1 - z) * 5, 0.8) * (0.7 + 0.3 * Math.sin(time * 2 + star.x * 83))
        const size = Math.min(3, 1.1 * depth)
        ctx.fillRect(x, y, size, size)
      }
    }
    const resize = new ResizeObserver(() => {
      const scale = Math.min(1.5, window.devicePixelRatio, 1920 / Math.max(1, canvas.clientWidth))
      canvas.width = Math.round(canvas.clientWidth * scale)
      canvas.height = Math.round(canvas.clientHeight * scale)
    })
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame)
      if (entry.isIntersecting) frame = requestAnimationFrame(draw)
    })
    resize.observe(canvas)
    visibility.observe(canvas)
    hero.addEventListener('pointermove', move)
    hero.addEventListener('pointerleave', reset)
    return () => {
      cancelAnimationFrame(frame)
      visibility.disconnect()
      resize.disconnect()
      hero.removeEventListener('pointermove', move)
      hero.removeEventListener('pointerleave', reset)
    }
  }, [paused])
  return <canvas className={styles.stars} ref={ref} aria-hidden="true" />
}

export default function HomeFilm() {
  const { locale } = useLocale()
  const dialog = useRef(null)
  const video = useRef(null)
  const [paused, setPaused] = useState(false)
  const [watching, setWatching] = useState(false)
  const [failed, setFailed] = useState(false)

  function playFilm() {
    const player = video.current
    setFailed(false)
    dialog.current.showModal()
    setWatching(true)
    // Attach only on demand and play in the click handler for mobile Safari.
    if (!player.hasAttribute('src')) player.src = FILM
    player.play().catch(() => {
      if (player.error) setFailed(true)
    })
  }

  function stopFilm() {
    const player = video.current
    setWatching(false)
    player.pause()
    player.removeAttribute('src')
    player.load()
  }

  return (
    <section className={styles.hero} aria-labelledby="home-film-heading" data-paused={paused}>
      <Image className={styles.sky} src={SKY} alt="" fill unoptimized priority />
      <StarField paused={paused || watching} />
      <div className={styles.trails} aria-hidden="true"><i /><i /><i /></div>
      <div className={styles.intro}>
        <h1 id="home-film-heading" className={styles.heading}>
          <span><T zh="涂阿燃的网络日志" en="TUARAN’s Weblog" /></span>
          <strong>2aran</strong>
        </h1>
        <p><T zh="探索 AI、前端工程与独立开发" en="AI, frontend engineering and independent projects" /></p>
        <div className={styles.actions}>
          <button type="button" onClick={playFilm} aria-haspopup="dialog">
            <IconPlayerPlayFilled size={16} aria-hidden="true" />
            <T zh="播放短片" en="Play film" />
            <span>0:15</span>
          </button>
          <a href="#home-content">
            <T zh="浏览内容" en="Explore" />
            <IconArrowDown size={17} aria-hidden="true" />
          </a>
        </div>
      </div>
      <button type="button" className={styles.toggle} onClick={() => setPaused(!paused)}
        aria-label={paused ? pick(locale, '继续背景动画', 'Resume animation') : pick(locale, '暂停背景动画', 'Pause animation')}>
        {paused ? <IconPlayerPlayFilled size={16} /> : <IconPlayerPauseFilled size={16} />}
      </button>
      <dialog ref={dialog} onClose={stopFilm} className={styles.dialog}
        onClick={(e) => { if (e.target === dialog.current) dialog.current.close() }}
        aria-label={pick(locale, '涂阿燃的网络日志，15 秒短片', 'TUARAN’s Weblog, 15-second film')}>
        <button type="button" className={styles.close} onClick={() => dialog.current.close()}
          aria-label={pick(locale, '关闭短片', 'Close film')}><IconX size={22} /></button>
        <video ref={video} playsInline controls preload="none" poster={SKY}
          aria-label={pick(locale, '站点短片，配乐无旁白', 'Site introduction, music only')}
          onError={(e) => { if (e.currentTarget.hasAttribute('src')) setFailed(true) }} />
        {failed && <a className={styles.fallback} href={FILM}><T zh="打开视频文件" en="Open video file" /></a>}
      </dialog>
    </section>
  )
}
