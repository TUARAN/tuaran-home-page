'use client'

import { useEffect, useRef, useState } from 'react'

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const SCRIPT_ID = 'cloudflare-turnstile-api'
const RENDER_POLL_MS = 80
const RENDER_DEADLINE_MS = 20_000
const SCRIPT_ERROR_GRACE_MS = 1_200

/**
 * 显式挂载 Turnstile。api.js 会 302 到带版本号的地址，浏览器有时先发出 error 再完成加载。
 * 这次 error 不能立刻换成失败文案，否则验证位被拆掉，脚本随后就绪也无法签到，只能手动重载。
 * 须等 turnstile.ready / render 可用后再挂载。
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
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    onTokenRef.current = onToken
    onErrorRef.current = onError
  }, [onToken, onError])

  useEffect(() => {
    if (!siteKey || loadFailed) return undefined

    let cancelled = false
    let widgetErrors = 0
    let readyArmed = false
    const startedAt = Date.now()

    function giveUp(reason) {
      if (cancelled) return
      setLoadFailed(true)
      onErrorRef.current?.(reason)
    }

    function mountWidget() {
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
          widgetErrors += 1
          if (widgetErrors < 3) return
          giveUp('TURNSTILE_WIDGET_ERROR')
        },
        'expired-callback': () => {
          const id = widgetIdRef.current
          if (id != null && typeof window.turnstile?.reset === 'function') {
            window.turnstile.reset(id)
          }
        },
      })
      return widgetIdRef.current != null
    }

    function ensureScript() {
      if (typeof window.turnstile?.render === 'function' || typeof window.turnstile?.ready === 'function') return

      const existing = document.getElementById(SCRIPT_ID)
      if (existing?.dataset.state === 'error') {
        const erroredAt = Number(existing.dataset.erroredAt || 0)
        if (Date.now() - erroredAt < SCRIPT_ERROR_GRACE_MS) return
        existing.remove()
      } else if (existing) {
        return
      }

      const script = document.createElement('script')
      script.id = SCRIPT_ID
      script.src = SCRIPT_SRC
      script.async = true
      script.dataset.state = 'loading'
      script.addEventListener('load', () => {
        script.dataset.state = 'loaded'
      })
      script.addEventListener('error', () => {
        script.dataset.state = 'error'
        script.dataset.erroredAt = String(Date.now())
      })
      document.head.appendChild(script)
    }

    function tick() {
      if (cancelled) return
      if (mountWidget()) return
      if (Date.now() - startedAt >= RENDER_DEADLINE_MS) {
        giveUp('TURNSTILE_SCRIPT_TIMEOUT')
        return
      }

      ensureScript()
      if (!readyArmed && typeof window.turnstile?.ready === 'function') {
        readyArmed = true
        let resumed = false
        const resume = () => {
          if (resumed || cancelled) return
          resumed = true
          if (mountWidget()) return
          window.setTimeout(tick, RENDER_POLL_MS)
        }
        window.turnstile.ready(resume)
        window.setTimeout(resume, 1_000)
        return
      }

      window.setTimeout(tick, RENDER_POLL_MS)
    }

    tick()

    return () => {
      cancelled = true
      const id = widgetIdRef.current
      widgetIdRef.current = null
      if (id != null && typeof window.turnstile?.remove === 'function') {
        try {
          window.turnstile.remove(id)
        } catch {}
      }
    }
  }, [action, loadFailed, silent, siteKey])

  if (!siteKey) return null

  if (loadFailed && !silent) {
    return (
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
    )
  }

  if (loadFailed) return null

  return (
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
  )
}
