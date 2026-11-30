'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'

import { balanceWithGuestTrial } from '../../../lib/ledger/guestTrial'
import PayUnlockPanel from './PayUnlockPanel'

async function safeJson(res) {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * 内容墙（软墙）。调研、资料/资源主题页共用。
 *
 * 现金与燃币互斥（由 D1 gated_resources.price_fen 决定，改价走后台内容定价）：
 *  - 配了现金价（price_fen > 0）→ 只显示现金购买面板，不提供燃币旁路，避免注册送的燃币绕过定价。
 *  - 没配现金价 → 只走燃币：余额够自动解锁，不足则截断正文 + 「燃币不足」挂卡。
 *
 * 其它行为：
 *  - 已解锁（含历史用燃币或现金付过）→ 直接看，不再扣、不提示。
 *  - 资源未配置 / 无 D1 / 任何异常 → 直接放行（fail-open），绝不因付费系统故障挡内容。
 *  - 使用幂等：unlockResource 以 resource_unlocks 兜底，重复打开不会重复使用燃币。
 *
 * @param {string} resourceKey 资源标识（文字内容默认 5；工具包可显式设为 10）
 * @param {string} unitLabel   文案里的内容名词，如「调研」「资料」（默认「内容」）
 */
export default function RanbiPaywall({ resourceKey, children, unitLabel = '内容' }) {
  // phase: loading | free | content | wall
  const [phase, setPhase] = useState('loading')
  const [info, setInfo] = useState({})
  const [charged, setCharged] = useState(false)
  const settledRef = useRef(false)
  const toastTimerRef = useRef(null)

  const announceCharge = useCallback((isGuest) => {
    setCharged(true)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    // 游客提示带注册引导，停留久一点；登录用户只是轻提示
    toastTimerRef.current = setTimeout(() => setCharged(false), isGuest ? 9000 : 4200)
  }, [])

  const autoUnlock = useCallback(
    async (status) => {
      try {
        const res = await fetch('/api/points/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ resourceKey }),
        })
        const data = await safeJson(res)
        if (res.ok && data?.ok !== false) {
          const merged = { ...status, ...data }
          setInfo((prev) => ({ ...prev, ...merged }))
          setPhase('content')
          // 真正发生燃币使用才提示；已解锁（幂等命中）不打扰
          if (!data?.alreadyUnlocked) {
            announceCharge(!merged.authed)
          }
          return
        }
        if (data?.error === 'INSUFFICIENT_BALANCE') {
          setInfo((prev) => ({ ...prev, ...status, ...data }))
          setPhase('wall')
          return
        }
        // 其它错误（含 401 等）→ fail-open
        setPhase('content')
      } catch {
        setPhase('content')
      }
    },
    [resourceKey, announceCharge]
  )

  const settle = useCallback(async () => {
    if (!resourceKey) return setPhase('free')
    try {
      const res = await fetch(`/api/points/unlock?resourceKey=${encodeURIComponent(resourceKey)}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      })
      const data = await safeJson(res)
      if (!res.ok || !data || data.exists === false) return setPhase('free')
      setInfo(data)
      if (data.unlocked) return setPhase('content')

      // 配了现金价的内容不自动扣燃币：只亮现金购买，不给燃币旁路
      if (Number(data.priceFen || 0) > 0) {
        setPhase('wall')
        return
      }

      const cost = Number(data.cost || 0)
      if (balanceWithGuestTrial(data) >= cost) {
        // 内容页只有这一个受控入口；服务端以 resource_unlocks 幂等，重复进入不重复扣款。
        await autoUnlock(data)
        return
      }
      setPhase('wall') // 余额不足时才显示补充燃币入口
    } catch {
      setPhase('free') // fail-open
    }
  }, [resourceKey, autoUnlock])

  useEffect(() => {
    if (settledRef.current) return
    settledRef.current = true
    settle()
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [settle])

  function goToLogin() {
    const returnTo = `${window.location.pathname}${window.location.search || ''}`
    window.location.href = `/login?returnTo=${encodeURIComponent(returnTo)}`
  }

  const wall = phase === 'wall'
  const cost = Number(info.cost || 0)
  const balance = Number(info.balance || 0)
  const isGuest = !info.authed
  const need = Number(info.need ?? Math.max(0, cost - balance))
  const priceFen = Number(info.priceFen || 0)

  return (
    <div>
      <div className={wall ? 'relative max-h-[60vh] overflow-hidden' : ''}>
        {children}
        {wall ? (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-b from-transparent to-[var(--site-bg)]"
            aria-hidden="true"
          />
        ) : null}
      </div>

      {wall ? (
        <div className="mx-auto mt-6 max-w-2xl">
          {/* 现金与燃币互斥：配了现金价就只走现金购买，不给燃币旁路绕过定价 */}
          {priceFen > 0 ? (
            <PayUnlockPanel
              resourceKey={resourceKey}
              priceFen={priceFen}
              unitLabel={unitLabel}
              onUnlocked={() => setPhase('content')}
            />
          ) : (
            <div className="mx-auto rounded-xl border border-[#e2d9c4] bg-[#fbf7ee] p-6 text-center dark:border-amber-900/40 dark:bg-amber-950/20">
            <p className="text-base font-semibold text-[#7a5b1e] dark:text-amber-200">
              🔥 燃币不足，还差 {need} 枚
            </p>
            <p className="mt-1.5 text-sm text-[#8a7a55] dark:text-amber-300/80">
              自动解锁此{unitLabel}需 {cost} 燃币 · 当前余额 <span className="font-semibold">{balance}</span> 燃币 · 解锁后永久有效
            </p>
            <div className="mt-4 flex flex-col items-center gap-2">
              {isGuest ? (
                <>
                  <button
                    type="button"
                    onClick={goToLogin}
                    className="rounded-full border border-[#caa86a] bg-[#7a5b1e] px-6 py-2 text-sm font-medium text-white hover:bg-[#6a4f19] dark:border-amber-700 dark:bg-amber-700 dark:hover:bg-amber-600"
                  >
                    注册 / 登录，立得 100 燃币
                  </button>
                  <span className="text-xs text-[#8a7a55] dark:text-amber-300/70">
                    绑定后之前解锁过的内容仍免费可读
                  </span>
                </>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  <a
                    href="#comments"
                    className="rounded-full border border-[#caa86a] bg-white px-5 py-2 text-sm font-medium text-[#7a5b1e] hover:bg-[#fffdf7] dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    发表评论补燃币
                  </a>
                  <Link
                    href="/ranbi#earn"
                    className="rounded-full border border-[#caa86a] bg-[#7a5b1e] px-5 py-2 text-sm font-medium text-white hover:bg-[#6a4f19] dark:border-amber-700 dark:bg-amber-700 dark:hover:bg-amber-600"
                  >
                    免费获取 / 联系站长补充
                  </Link>
                </div>
              )}
            </div>
            <p className="mt-3 text-xs text-[#8a7a55] dark:text-amber-300/80">
              燃币不支持充值，可通过评论、签到或活动获得，
              <Link href="/ranbi#earn" className="underline underline-offset-2">
                详情见说明
              </Link>
              。
            </p>
            </div>
          )}
        </div>
      ) : null}

      {/* 自动使用后的反馈：底部居中，几秒后自动消失；游客带注册引导 */}
      {charged ? (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
          role="status"
          aria-live="polite"
        >
          <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-[#e2d9c4] bg-[#fbf7ee]/95 py-2 pl-4 pr-2 text-sm font-medium text-[#7a5b1e] shadow-lg backdrop-blur dark:border-amber-900/50 dark:bg-amber-950/85 dark:text-amber-100">
            <span>
              🔥 已使用 {cost} 燃币 · 余额 {balance}
              {isGuest ? (
                <span className="hidden sm:inline">
                  ，游客燃币仅够再开约 {Math.max(0, Math.floor(balance / (cost || 1)))} 个
                </span>
              ) : null}
            </span>
            {isGuest ? (
              <button
                type="button"
                onClick={goToLogin}
                className="shrink-0 rounded-full border border-[#caa86a] bg-[#7a5b1e] px-3 py-1 text-xs font-semibold text-white hover:bg-[#6a4f19] dark:border-amber-700 dark:bg-amber-700 dark:hover:bg-amber-600"
              >
                注册得 100 →
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setCharged(false)}
              aria-label="关闭提示"
              className="shrink-0 rounded-full px-1.5 text-base leading-none text-[#a8966f] hover:text-[#7a5b1e] dark:text-amber-300/60 dark:hover:text-amber-200"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
