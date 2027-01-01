'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { IconPlayerPlayFilled, IconX } from '@tabler/icons-react'
import { PROMO_FILMS } from './promoFilms.mjs'
import s from './promoFilms.module.css'

const root = '/resources/big-interaction-promo/'

export default function PromoFilms() {
  const dialog = useRef(null)
  const player = useRef(null)
  const [film, setFilm] = useState(null)
  const [failed, setFailed] = useState(false)

  function play(item) {
    player.current?.pause()
    // 保留用户点击手势，移动端可直接播放。首页初次渲染不加载视频。
    flushSync(() => {
      setFailed(false)
      setFilm(item)
    })
    if (!dialog.current.open) dialog.current.showModal()
    const video = player.current
    video.play().catch(() => {
      if (video === player.current && video.error) setFailed(true)
    })
  }

  function stop() {
    player.current?.pause()
    setFilm(null)
  }

  return (
    <>
      <button type="button" className={s.trigger} aria-haspopup="dialog" onClick={() => play(PROMO_FILMS[0])}>
        <IconPlayerPlayFilled size={15} aria-hidden="true" /> 看视频
      </button>
      <dialog ref={dialog} className={s.dialog} aria-labelledby="interaction-film-title" onClose={stop}>
        <header className={s.header}>
          <h2 id="interaction-film-title">大互动智能体</h2>
          <button type="button" aria-label="关闭视频" className={s.close} onClick={() => dialog.current.close()}>
            <IconX size={20} aria-hidden="true" />
          </button>
        </header>
        {film && (
          <>
            <video ref={player} key={film.file} className={s.video} controls playsInline
              aria-label={film.title + '，' + film.description} poster={root + film.poster}
              src={root + film.file} onError={() => setFailed(true)} />
            {failed && <p role="alert">暂时无法播放，<a href={root + film.file}>直接打开视频</a></p>}
            <div className={s.info}>
              <strong>{film.title}</strong>
              <span>{film.description}</span>
            </div>
            <div className={s.versions} role="group" aria-label="视频版本">
              {PROMO_FILMS.map((item, i) => (
                <button type="button" key={item.file} aria-pressed={item === film} onClick={() => play(item)}>
                  <strong>{i === 0 ? '新版' : '历史版'} · {item.author} · {item.duration}</strong>
                  <span>{item.date} · 插件 v{item.version}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </dialog>
    </>
  )
}
