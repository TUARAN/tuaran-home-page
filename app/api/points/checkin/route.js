import { getD1 } from '../../../../lib/db/d1'
import { getUserFromRequest } from '../../../../lib/auth/edgeSession'
import { getClientIp, rateLimitResponse } from '../../../../lib/auth/abuseControls'
import { isTurnstileConfigured, verifyTurnstileToken } from '../../../../lib/auth/turnstile'
import { assessCheckinChallenge } from '../../../../lib/ledger/checkinChallenge'
import { runVisitCheckin } from '../../../../lib/ledger/checkinVisit'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

/** 每日签到（自然日内幂等）。子站与旧客户端仍可调 POST；主站推荐直接打开 /checkin。 */
export async function POST(req) {
  try {
    const user = await getUserFromRequest(req)
    if (!user) return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 })

    let turnstileToken = ''
    try {
      const contentType = String(req.headers.get('content-type') || '')
      if (contentType.includes('application/json')) {
        const body = await req.json()
        turnstileToken = String(body?.turnstileToken || body?.token || '').trim()
      }
    } catch {}

    if (turnstileToken) {
      const turnstile = await verifyTurnstileToken({
        token: turnstileToken,
        remoteIp: getClientIp(req),
        expectedAction: 'checkin',
      })
      if (!turnstile.ok) {
        return Response.json({ error: turnstile.error || 'TURNSTILE_FAILED' }, { status: 403 })
      }
    }

    const db = getD1()
    if (!turnstileToken && isTurnstileConfigured()) {
      const decision = await assessCheckinChallenge(db, {
        userId: user.id,
        ip: getClientIp(req),
      })
      if (decision.challenge) {
        return Response.json({ error: 'TURNSTILE_REQUIRED', reason: decision.reason }, { status: 403 })
      }
    }

    const result = await runVisitCheckin({ db, user, req })

    if (result.phase === 'rate_limited') {
      return rateLimitResponse({ ok: false, scope: 'points:checkin', retryAfter: 60 })
    }
    if (result.phase === 'blocked') {
      return Response.json({ error: 'USER_BLOCKED' }, { status: 403 })
    }
    if (result.phase === 'email_pending') {
      return Response.json(
        {
          error: 'EMAIL_ACTIVATION_REQUIRED',
          pendingCheckinLimit: result.pendingCheckinLimit,
          balance: result.balance,
        },
        { status: 403 }
      )
    }
    if (result.phase === 'error') {
      return Response.json(
        { ok: false, error: result.error, balance: result.balance },
        { status: result.status || 409 }
      )
    }

    const alreadyCheckedIn = result.phase === 'already'

    return Response.json({
      ok: true,
      awarded: result.phase === 'awarded',
      gained: result.gained ?? (result.phase === 'awarded' ? result.dailyReward : 0),
      bonus: result.bonus || 0,
      balance: result.balance,
      alreadyCheckedIn,
      streak: result.streak || 0,
      totalDays: result.totalDays || 0,
      week: result.week || [],
      month: result.month || null,
      nextMilestone: result.nextMilestone || null,
      dailyReward: result.dailyReward ?? null,
    })
  } catch {
    return Response.json({ error: 'INTERNAL_SERVER_ERROR' }, { status: 500 })
  }
}