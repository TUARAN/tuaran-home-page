import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { T } from './LocaleProvider'
import styles from './HomeCardCarousel.module.css'

export default function HomeCarouselArrows({ move }) {
  return (
    <div className={styles.controls}>
      <button type="button" onClick={() => move(-1)}>
        <IconChevronLeft size={18} stroke={1.6} aria-hidden="true" />
        <span className="sr-only"><T zh="上一张" en="Previous slide" /></span>
      </button>
      <button type="button" onClick={() => move(1)}>
        <IconChevronRight size={18} stroke={1.6} aria-hidden="true" />
        <span className="sr-only"><T zh="下一张" en="Next slide" /></span>
      </button>
    </div>
  )
}
