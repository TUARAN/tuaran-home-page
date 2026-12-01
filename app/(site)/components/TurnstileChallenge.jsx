'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'

const RENDER_POLL_MS = 80
const RENDER_DEADLINE_MS = 20_000

/**
 * 隐式执行 Turnstile：脚本就绪后挂载 widget，token 通过 onToken 回传。
 * 须等 turnstile.ready / render 可用后再挂载，避免 Next Script onReady 早于 API 就绪导致首屏必失败。
 */
export default function TurnstileChallenge({
  siteKey,
  action,
  onToken,
  onError,
  onRetry,
  className = '',
  /** 为 true 时不向访客展示脚本加载失败等提示（邮箱注册/登录降级场景） */
  silent = false,
}) {
  const containerRef = useRef(null)
  const widgetIdRef = useRef(null)
  const onTokenRef = useRef(onToken)
  const onErrorRef = useRef(onError)
  const [scriptReady, setScriptReady] = useState(() => typeof window !== 'undefined' && typeof window.turnstile?.render === 'function')
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    onTokenRef.current = onToken
    onErrorRef.current = onError
  }, [onToken, onError])

  useEffect(() => {
    return () => {
      const id = widgetIdRef.current
      widgetIdRef.current = null
      if (id != null && typeof window.turnstile?.remove === 'function') {
        try {
          window.turnstile.remove(id)
        } catch {}
      }
    }
  }, [])

  useEffect(() => {
    if (!siteKey || !scriptReady || loadFailed) return undefined

    let cancelled = false
    const startedAt = Date.now()

    function renderNow() {
      if (cancelled || widgetIdRef.current != null || !containerRef.current) return false
      if (typeof window.turnstile?.render !== 'function') return false

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action: action || 'submit',
        ...(silent ? { size: 'invisible' } : {}),
        callback: (token) => {
          if (token) onTokenRef.current?.(token)
        },
        'error-callback': () => {
          onErrorRef.current?.('TURNSTILE_WIDGET_ERROR')
        },
        'expired-callback': () => {
          if (widgetIdRef.current != null && typeof window.turnstile?.reset === 'function') {
            window.turnstile.reset(widgetIdRef.current)
          }
        },
      })
      return widgetIdRef.current != null
    }

    function scheduleMount() {
      if (cancelled) return
      if (renderNow()) return

      if (Date.now() - startedAt >= RENDER_DEADLINE_MS) {
        setLoadFailed(true)
        onErrorRef.current?.('TURNSTILE_SCRIPT_TIMEOUT')
        return
      }

      if (typeof window.turnstile?.ready === 'function') {
        window.turnstile.ready(() => {
          if (cancelled) return
          if (renderNow()) return
          window.setTimeout(scheduleMount, RENDER_POLL_MS)
        })
        return
      }

      window.setTimeout(scheduleMount, RENDER_POLL_MS)
    }

    scheduleMount()

    return () => {
      cancelled = true
    }
  }, [action, loadFailed, scriptReady, silent, siteKey])

  if (!siteKey) return null

  return (
    <>
      <Script
        id="cloudflare-turnstile-api"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
        onLoad={() => setScriptReady(true)}
        onError={() => {
          if (typeof window.turnstile?.render === 'function') {
            setScriptReady(true)
            return
          }
          setLoadFailed(true)
          onErrorRef.current?.('TURNSTILE_SCRIPT_ERROR')
        }}
      />
      {loadFailed && !silent ? (
        <div className="space-y-3" role="alert">
          <p className="text-sm text-[#a34f47] dark:text-[#e9a99e]">
            人机验证暂时没挂上。可先点下方重试；若仍失败，再关闭广告拦截或允许 challenges.cloudflare.com。
          </p>
          {typeof onRetry === 'function' ? (
            <button
              type="button"
              onClick={() => onRetry()}
              className="rounded-full bg-[#7a5b1e] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#634a18] dark:bg-amber-700 dark:hover:bg-amber-600"
            >
              重新加载验证
            </button>
          ) : null}
        </div>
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