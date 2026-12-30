'use client'

import { useState } from 'react'
import HomeCarouselTimeline from './HomeCarouselTimeline'
import { findShopItem } from '../../../lib/shop/shopCatalog'
import HomeFilm from './HomeFilm'
import { useHomeRotation } from './useHomeRotation.mjs'
import styles from './HomeCardCarousel.module.css'

export default function HomeCardCarousel({ rechargeSite, recharge, calendar }) {
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [playing, setPlaying] = useState(false)
  const offer = rechargeSite && findShopItem(rechargeSite.id)
  const slides = offer?.status === 'available' && offer.href ? ['recharge', 'reset', 'film'] : ['reset', 'film']
  const cards = { recharge, reset: calendar, film: <HomeFilm onOpenChange={setPlaying} /> }
  const [active, select, fillRef] = useHomeRotation(slides.length, paused || hovered || focused || playing)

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
      <div className={styles.stack}>
        {slides.map((id, index) => (
          <div key={id} className={styles.slide} aria-hidden={index !== active} inert={index !== active}>
            {cards[id]}
          </div>
        ))}
      </div>
      <HomeCarouselTimeline slides={slides} active={active} select={select} fillRef={fillRef} paused={paused} setPaused={setPaused} />
    </section>
  )
}
