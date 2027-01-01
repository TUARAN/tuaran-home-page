import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

// 方向取自切换动作，不能由索引大小推断（首尾循环和两张卡片时会反向）。
export function slideCards(outgoing, incoming, step) {
  const options = { duration: 420, easing: 'cubic-bezier(.22, .7, .24, 1)' }
  const frame = x => ({ transform: `translateX(${x}%)`, visibility: 'visible' })
  const exit = outgoing.animate([frame(0), frame(-100 * step)], options)
  const enter = incoming.animate([frame(100 * step), frame(0)], options)
  return [exit, enter]
}

export function useHomeRotation(count, stopped, mobile = false) {
  const [index, setIndex] = useState(0)
  const stackRef = useRef(null)
  const direction = useRef(0)
  const motion = useRef(null)
  const move = useCallback(step => {
    if (motion.current?.playState === 'running') return
    direction.current = step
    setIndex(current => (current + step + count) % count)
  }, [count])

  useLayoutEffect(() => {
    const step = direction.current
    direction.current = 0
    if (!step || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const cards = stackRef.current?.querySelectorAll(':scope > [aria-hidden]')
    if (cards?.length !== count || !cards[index]?.animate) return
    const previous = (index - step + count) % count
    const [exit, enter] = slideCards(cards[previous], cards[index], step)
    motion.current = enter
    return () => {
      exit.cancel()
      enter.cancel()
      motion.current = null
    }
  }, [count, index])

  useEffect(() => {
    if (stopped || count < 2) return
    const viewport = window.matchMedia('(max-width: 767px)')
    let timer
    function syncRotation() {
      window.clearInterval(timer)
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (viewport.matches === mobile && !document.hidden) {
        timer = window.setInterval(() => move(1), 4000)
      }
    }
    syncRotation()
    viewport.addEventListener('change', syncRotation)
    document.addEventListener('visibilitychange', syncRotation)
    return () => {
      window.clearInterval(timer)
      viewport.removeEventListener('change', syncRotation)
      document.removeEventListener('visibilitychange', syncRotation)
    }
  }, [count, stopped, mobile, move])

  return [index % count, move, stackRef]
}
