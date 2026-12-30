import { useEffect, useRef, useState } from 'react'

export function useHomeRotation(count, stopped, mobile = false) {
  const [index, setIndex] = useState(0)
  const active = index % count
  const fillRef = useRef(null)
  const animation = useRef(null)

  // 让进度条本身驱动换页，暂停、切屏后沿用原来的播放位置。
  useEffect(() => {
    if (count < 2 || !fillRef.current?.animate) return
    const progress = fillRef.current.animate(
      [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration: 4000, fill: 'both' },
    )
    animation.current = progress
    progress.onfinish = () => setIndex((active + 1) % count)
    return () => {
      progress.onfinish = null
      progress.cancel()
      animation.current = null
    }
  }, [active, count])

  useEffect(() => {
    const viewport = window.matchMedia('(max-width: 767px)')
    function syncRotation() {
      const progress = animation.current
      if (!progress || progress.playState === 'finished') return
      if (stopped || viewport.matches !== mobile || document.hidden) progress.pause()
      else progress.play()
    }
    syncRotation()
    viewport.addEventListener('change', syncRotation)
    document.addEventListener('visibilitychange', syncRotation)
    return () => {
      viewport.removeEventListener('change', syncRotation)
      document.removeEventListener('visibilitychange', syncRotation)
    }
  }, [active, count, stopped, mobile])

  return [active, setIndex, fillRef]
}
