'use client'

import { useState } from 'react'
import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react'
import { findShopItem } from '../../../lib/shop/shopCatalog'
import { T } from './LocaleProvider'
import HomeFilm from './HomeFilm'
import { useHomeRotation } from './useHomeRotation.mjs'
import styles from './HomeCardCarousel.module.css'

export default function HomeCardCarousel({ rechargeSite, recharge, calendar }) {
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [playing, setPlaying] = useState(false)
  const offer = rechargeSite && findShopItem(rechargeSite.id)
  const slides = [
    offer?.status === 'available' && offer.href && { zh: '智充社', en: 'Top-up', card: recharge },
    { zh: '重置日历', en: 'Calendar', card: calendar },
    { zh: '短片', en: 'Film', card: <HomeFilm onOpenChange={setPlaying} /> },
  ].filter(Boolean)
  const [active, select] = useHomeRotation(slides.length, paused || hovered || focused || playing)
  const ToggleIcon = paused ? IconPlayerPlayFilled : IconPlayerPauseFilled

  return (
    <section
      className={styles.carousel}
      aria-label="智充社、重置日历与短片"
      aria-roledescription="轮播"
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true) }}
      onPointerLeave={() => setHovered(false)}
      onFocus={event => setFocused(event.target.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
    >
      <div className={styles.controls}>
        {slides.map(({ zh, en }, index) => (
          <button key={en} type="button" aria-pressed={active === index} onClick={() => select(index)}>
            <T zh={zh} en={en} />
          </button>
        ))}
        <button type="button" onClick={() => setPaused(value => !value)}>
          <ToggleIcon size={14} aria-hidden="true" />
          <span className="sr-only">{paused ? <T zh="继续轮播" en="Resume" /> : <T zh="暂停轮播" en="Pause" />}</span>
        </button>
      </div>
      <div className={styles.stack}>
        {slides.map(({ en, card }, index) => (
          <div key={en} className={styles.slide} aria-hidden={index !== active} inert={index !== active}>
            {card}
          </div>
        ))}
      </div>
    </section>
  )
}
