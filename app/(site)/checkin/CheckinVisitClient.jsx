'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'

import { formatCheckinStatusNote } from '../../../lib/automation/checkinRewards'
import RanbiBalance from '../components/RanbiBalance'
import TurnstileChallenge from '../components/TurnstileChallenge'
import CheckinRewardOutlook from './CheckinRewardOutlook'
import CheckinMonthCalendar from './CheckinMonthCalendar'

function statusCopy(result) {
  switch (result?.phase) {
    case 'verifying':
      return {
        title: '完成验证后即可签到',
        body: '请在下方的 Cloudflare 人机验证中勾选或完成挑战；验证通过会自动领取今日燃币。',
      }
    case 'awarded':
      return {
        title: '今日签到成功',
        body: `已领取 ${result.gained} 燃币${result.bonus ? `（含连续签到奖励 +${result.bonus}）` : ''}。${formatCheckinStatusNote(result)}`,
      }
    case 'already':
      return {
        title: '今日已签到',
        body: `今天已经记过到。${formatCheckinStatusNote(result)}`,
      }
    case 'rate_limited':
      return {
        title: '请求过于频繁',
        body: '请稍后再试；同一天内每人最多领取一次签到奖励。',
      }
    case 'email_pending':
      return {
        title: '请先激活邮箱',
        body: `未激活邮箱的账号最多可先签到 ${result.pendingCheckinLimit} 次，请完成邮箱验证后再继续。`,
      }
    case 'turnstile_required':
    case 'turnstile_failed':
      return {
        title: '人机验证未通过',
        body: '签到前须先通过 Cloudflare 验证。若脚本被拦截，请关闭广告插件、放行 challenges.cloudflare.com，再点「重新验证并签到」。',
      }
    case 'error':
      return {
        title: '签到失败',
        body: '请稍后刷新本页重试。',
      }
    default:
      return {
        title: '正在签到',
        body: '打开本页即可完成今日签到，每天一次。',
      }
  }
}

async function safeJson(res) {
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export default function CheckinVisitClient({ siteKey, turnstileAction = 'checkin', initialStatus }) {
  const [result, setResult] = useState({ phase: siteKey ? 'verifying' : 'loading' })
  const [week, setWeek] = useState(initialStatus?.week || [])
  const [month, setMonth] = useState(initialStatus?.month || null)
  const [streak, setStreak] = useState(initialStatus?.streak ?? 0)
  const [nextMilestone, setNextMilestone] = useState(initialStatus?.nextMilestone ?? null)
  const [dailyBase, setDailyBase] = useState(initialStatus?.dailyReward ?? 5)
  const [turnstileMountKey, setTurnstileMountKey] = useState(0)
  const startedRef = useRef(false)

  const retryTurnstileCheckin = useCallback(() => {
    startedRef.current = false
    setTurnstileMountKey((key) => key + 1)
    setResult({ phase: 'verifying' })
  }, [])

  const submitCheckin = useCallback(async (turnstileToken) => {
    if (startedRef.current) return
    startedRef.current = true
    setResult({ phase: 'verifying' })
    try {
      const res = await fetch('/api/points/checkin', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnstileToken: turnstileToken || '' }),
      })
      const data = await safeJson(res)
      if (res.status === 403 && data?.error === 'EMAIL_ACTIVATION_REQUIRED') {
        startedRef.current = false
        setResult({
          phase: 'email_pending',
          pendingCheckinLimit: data.pendingCheckinLimit,
        })
        return
      }
      if (res.status === 403 && String(data?.error || '').startsWith('TURNSTILE')) {
        startedRef.current = false
        setResult({ phase: data.error === 'TURNSTILE_REQUIRED' ? 'turnstile_required' : 'turnstile_failed' })
        return
      }
      if (res.status === 429) {
        startedRef.current = false
        setResult({ phase: 'rate_limited' })
        return
      }
      if (!res.ok || !data?.ok) {
        startedRef.current = false
        setResult({ phase: 'error' })
        return
      }
      setResult({
        phase: data.alreadyCheckedIn ? 'already' : 'awarded',
        gained: data.gained,
        bonus: data.bonus,
        streak: data.streak,
        totalDays: data.totalDays,
      })
      if (data.week?.length) setWeek(data.week)
      if (data.month?.days?.length) setMonth(data.month)
      if (Number.isFinite(data.streak)) setStreak(data.streak)
      if (data.nextMilestone) setNextMilestone(data.nextMilestone)
      if (Number.isFinite(data.dailyReward)) setDailyBase(data.dailyReward)
    } catch {
      startedRef.current = false
      setResult({ phase: 'error' })
    }
  }, [])

  useEffect(() => {
    if (!siteKey && !startedRef.current) {
      void submitCheckin('')
    }
  }, [siteKey, submitCheckin])

  const copy = statusCopy(result)
  const calendarMonth = month?.days?.length ? month : initialStatus?.month

  return (
    <>
      <header className="mb-8 border-b border-[var(--site-line)] pb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#fbf3df] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#7a5b1e] dark:bg-amber-950/30 dark:text-amber-200">
          🔥 每日签到
        </div>
        <h1 className="font-serif text-[32px] leading-tight tracking-wide text-[var(--site-ink)] md:text-[38px]">
          {copy.title}
        </h1>
        <p className="mt-3 text-[14px] leading-7 text-[var(--site-muted)]">{copy.body}</p>
        <div className="mt-5">
          <RanbiBalance />
        </div>
        {calendarMonth?.days?.length ? <CheckinMonthCalendar month={calendarMonth} /> : null}
        {['awarded', 'already'].includes(result.phase) ? (
          <CheckinRewardOutlook
            streak={streak}
            week={week}
            checkedInToday
            dailyBase={dailyBase}
            nextMilestone={nextMilestone}
          />
        ) : initialStatus?.week?.length ? (
          <CheckinRewardOutlook
            streak={initialStatus.streak ?? 0}
            week={initialStatus.week}
            checkedInToday={false}
            dailyBase={initialStatus.dailyReward ?? dailyBase}
            nextMilestone={initialStatus.nextMilestone}
          />
        ) : null}
        {siteKey && ['verifying', 'loading', 'turnstile_failed', 'turnstile_required', 'error'].includes(result.phase) ? (
          <div className="mt-6 space-y-3">
            <TurnstileChallenge
              key={turnstileMountKey}
              siteKey={siteKey}
              action={turnstileAction}
              onToken={(token) => submitCheckin(token)}
              onError={() => {
                startedRef.current = false
                setResult({ phase: 'turnstile_failed' })
              }}
              onRetry={retryTurnstileCheckin}
            />
            {['turnstile_failed', 'turnstile_required', 'error'].includes(result.phase) ? (
              <button
                type="button"
                onClick={retryTurnstileCheckin}
                className="rounded-full border border-[#7a5b1e] bg-[#fbf3df] px-4 py-2 text-[13px] font-semibold text-[#7a5b1e] transition hover:bg-[#f3e6c8] dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/60"
              >
                重新验证并签到
              </button>
            ) : null}
          </div>
        ) : null}
      </header>

      <section className="space-y-4 text-[14px] leading-7 text-[var(--site-muted)]">
        <p>
          <Link href="/ranbi" className="text-[#7a5b1e] underline underline-offset-2 dark:text-amber-200">
            燃币说明
          </Link>
          {' · '}
          <Link href="/ranbi/ledger" className="text-[#7a5b1e] underline underline-offset-2 dark:text-amber-200">
            燃币账本
          </Link>
        </p>
      </section>
    </>
  )
}