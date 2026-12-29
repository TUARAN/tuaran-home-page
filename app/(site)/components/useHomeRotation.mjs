import { useEffect, useState } from 'react'

export function useHomeRotation(count, stopped, mobile = false) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (stopped || count < 2) return
    const viewport = window.matchMedia('(max-width: 767px)')
    let timer
    function syncRotation() {
      window.clearInterval(timer)
      if (viewport.matches === mobile && !document.hidden) {
        timer = window.setInterval(() => setIndex(current => (current + 1) % count), 4000)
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
  }, [count, stopped, mobile])

  return [index % count, setIndex]
}
