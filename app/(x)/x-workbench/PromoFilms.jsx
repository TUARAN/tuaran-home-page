'use client'

import { useState } from 'react'
import { PROMO_FILMS } from './promoFilms.mjs'
import s from './promoFilms.module.css'

const root = '/resources/big-interaction-promo/'

export default function PromoFilms() {
  const [index, setIndex] = useState(() => Math.max(0, PROMO_FILMS.findIndex(item => item.featured)))
  const [failed, setFailed] = useState(false)
  const film = PROMO_FILMS[index] || PROMO_FILMS[0]

  if (!film) return null

  function selectFilm(next) {
    setFailed(false)
    setIndex(Number(next) || 0)
  }

  return (
    <section className={s.film} aria-label="大互动智能体宣传视频">
      <div className={s.player}>
        <video
          key={film.file}
          className={s.video}
          controls
          playsInline
          preload="metadata"
          aria-label={film.title + '，' + film.description}
          poster={root + film.poster}
          src={root + film.file}
          onError={() => setFailed(true)}
        />
        {failed ? (
          <p className={s.fallback} role="alert">暂时无法播放，<a href={root + film.file}>直接打开视频</a></p>
        ) : null}
      </div>
      <div className={s.info}>
        <div className={s.copy}>
          <strong>{film.title}</strong>
          <span>{film.description}</span>
          <small>{film.date} · 插件 v{film.version}</small>
        </div>
        <label className={s.version}>
          <span>版本</span>
          <select value={index} onChange={(event) => selectFilm(event.target.value)} aria-label="切换视频版本">
            {PROMO_FILMS.map((item, i) => (
              <option key={item.file} value={i}>
                {item.featured ? '互动演示' : '历史演示'} · {item.author} · {item.duration}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  )
}
