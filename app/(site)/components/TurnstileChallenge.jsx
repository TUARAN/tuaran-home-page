'use client'

import Script from 'next/script'
import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * 隐式执行 Turnstile：加载后自动挑战，token 通过 onToken 回传（无需单独按钮）。
 */
export default function TurnstileChallenge({ siteKey, action, onToken, onError, className = '' }) {
  const containerRef = useRef(null)
  const widgetIdRef = useRef(null)
  const [scriptReady, setScriptReady] = useState(false)

  const renderWidget = useCallback(() => {
    if (!siteKey || !containerRef.current || widgetIdRef.current != null) return
    if (typeof window.turnstile?.render !== 'function') return
    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      action: action || 'submit',
      callback: (token) => {
        if (token) onToken?.(token)
      },
      'error-callback': () => {
        onError?.('TURNSTILE_WIDGET_ERROR')
      },
      'expired-callback': () => {
        if (widgetIdRef.current != null && typeof window.turnstile?.reset === 'function') {
          window.turnstile.reset(widgetIdRef.current)
        }
      },
    })
  }, [action, onError, onToken, siteKey])

  useEffect(() => {
    if (scriptReady) renderWidget()
  }, [renderWidget, scriptReady])

  if (!siteKey) return null

  return (
  <>
    <Script
      src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      strategy="afterInteractive"
      onReady={() => setScriptReady(true)}
    />
    <div ref={containerRef} className={className} aria-hidden={false} />
  </>
  )
}