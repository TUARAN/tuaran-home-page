'use client'

import { useEffect } from 'react'

export default function DocsHashNavigation() {
  useEffect(() => {
    let cancel = () => {}

    function revealTarget() {
      cancel()
      const task = new URLSearchParams(window.location.search).get('task')
      let id
      try {
        id = decodeURIComponent(window.location.hash.slice(1)) || task
      } catch {
        return
      }
      if (!id) return

      let frame, observer, highlight
      const controller = new AbortController()
      const stop = () => {
        controller.abort()
        observer?.disconnect()
        window.cancelAnimationFrame(frame)
      }
      const timeout = window.setTimeout(stop, 4000)
      cancel = () => {
        stop()
        window.clearTimeout(timeout)
        highlight?.cancel()
      }
      // Never pull the reader back after they start scrolling.
      for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
        window.addEventListener(event, stop, { passive: true, signal: controller.signal })
      }

      function locate() {
        const target = document.getElementById(id)
        if (!target) return false
        observer?.disconnect()
        for (let parent = target.parentElement; parent; parent = parent.parentElement) {
          if (parent instanceof HTMLDetailsElement) parent.open = true
        }
        if (target instanceof HTMLDetailsElement) target.open = true
        const align = () => {
          if (controller.signal.aborted) return
          window.cancelAnimationFrame(frame)
          frame = window.requestAnimationFrame(() => {
            target.scrollIntoView({ block: 'start', behavior: 'instant' })
            if (task === id && !highlight) {
              highlight = target.animate?.(
                [{ outline: '2px solid #3788e0', outlineOffset: '4px' }, { outline: '2px solid transparent', outlineOffset: '4px' }],
                { duration: 2600, easing: 'ease-in' },
              )
            }
          })
        }
        align()
        document.fonts?.ready.then(align)
        if (document.readyState !== 'complete') window.addEventListener('load', align, { once: true, signal: controller.signal })
        if (task === id && typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(align)
          observer.observe(document.body)
        }
        return true
      }
      if (!locate()) {
        observer = new MutationObserver(locate)
        observer.observe(document.body, { childList: true, subtree: true })
      }
    }

    revealTarget()
    window.addEventListener('hashchange', revealTarget)
    window.addEventListener('pageshow', revealTarget)
    return () => {
      cancel()
      window.removeEventListener('hashchange', revealTarget)
      window.removeEventListener('pageshow', revealTarget)
    }
  }, [])

  return null
}
