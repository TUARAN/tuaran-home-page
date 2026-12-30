import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react'
import { T } from './LocaleProvider'
import styles from './HomeCardCarousel.module.css'

const labels = {
  alliance: { zh: '博主联盟', en: 'Blogger Alliance' },
  recharge: { zh: '东尼智充社', en: 'Top-up' },
  reset: { zh: '重置日历', en: 'Calendar' },
  film: { zh: '短片', en: 'Film' },
}

export default function HomeCarouselTimeline({ slides, active, select, fillRef, paused, setPaused }) {
  const Toggle = paused ? IconPlayerPlayFilled : IconPlayerPauseFilled
  return (
    <div className={styles.controls} data-slide={slides[active]}>
      {slides.map((id, index) => (
        <button key={id} type="button" className={styles.segment} aria-current={active === index ? 'true' : undefined} onClick={() => select(index)}>
          <span className={styles.track} aria-hidden="true">
            {active === index && <span className={styles.fill} ref={fillRef} />}
          </span>
          <span className="sr-only"><T {...labels[id]} /></span>
        </button>
      ))}
      <button type="button" className={styles.toggle} onClick={() => setPaused(value => !value)}>
        <Toggle size={12} aria-hidden="true" />
        <span className="sr-only">{paused ? <T zh="继续轮播" en="Resume" /> : <T zh="暂停轮播" en="Pause" />}</span>
      </button>
    </div>
  )
}
