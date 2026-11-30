'use client'

import Script from 'next/script'
import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * 隐式执行 Turnstile：加载后自动挑战，token 通过 onToken 回传（无需单独按钮）。
 */
export default function TurnstileChallenge({
  siteKey,
  action,
  onToken,
  onError,
  className = '',
  /** 为 true 时不向访客展示脚本加载失败等提示（邮箱注册/登录降级场景） */
  silent = false,
}) {
  const containerRef = useRef(null)
  const widgetIdRef = useRef(null)
  const [scriptReady, setScriptReady] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)

  const renderWidget = useCallback(() => {
    if (!siteKey || !containerRef.current || widgetIdRef.current != null) return
    if (typeof window.turnstile?.render !== 'function') return
    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      action: action || 'submit',
      ...(silent ? { size: 'invisible' } : {}),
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
  }, [action, onError, onToken, silent, siteKey])

  useEffect(() => {
    if (!scriptReady || loadFailed) return
    renderWidget()
    const timer = window.setTimeout(() => {
      if (widgetIdRef.current == null) {
        setLoadFailed(true)
        onError?.('TURNSTILE_SCRIPT_TIMEOUT')
      }
    }, 15_000)
    return () => window.clearTimeout(timer)
  }, [loadFailed, onError, renderWidget, scriptReady])

  if (!siteKey) return null

  return (
  <>
    <Script
      src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      strategy="afterInteractive"
      onReady={() => setScriptReady(true)}
      onError={() => {
        setLoadFailed(true)
        onError?.('TURNSTILE_SCRIPT_ERROR')
      }}
    />
    {loadFailed && !silent ? (
      <p className="text-sm text-[#a34f47] dark:text-[#e9a99e]" role="alert">
        人机验证脚本未加载。请关闭广告拦截、允许 challenges.cloudflare.com，或换网络后刷新本页。
      </p>
    ) : loadFailed ? null : (
      <div
        ref={containerRef}
        className={
          silent
            ? 'pointer-events-none fixed left-0 top-0 h-px w-px overflow-hidden opacity-0'
            : `min-h-[65px] w-full ${className}`
        }
        role={silent ? undefined : 'region'}
        aria-label={silent ? undefined : '人机验证'}
        aria-hidden={silent ? true : undefined}
      />
    )}
  </>
  )
}