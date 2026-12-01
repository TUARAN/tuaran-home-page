import { isPendingEmailVerification } from '../auth/emailVerificationGate'
import { getUserRole } from '../auth/userDirectory'
import {
  cleanupRateLimits,
  enforceRateLimits,
  getClientIp,
} from '../auth/abuseControls'
import {
  awardCheckin,
  countCheckins,
  getBalance,
  getCheckinStatus,
  getPointRules,
  hasCheckedInToday,
} from './points'

const FIVE_MINUTES_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

function headersLike(req) {
  if (!req) return { get: () => '' }
  if (typeof req.headers?.get === 'function') return req.headers
  return { get: (key) => req.headers?.[key] ?? '' }
}

/**
 * 回访签到页时触发：今日已签则只读状态，不记限流；首次尝试发币才走 IP/用户限流与幂等账本。
 */
export async function runVisitCheckin({ db, user, req, now = Date.now() }) {
  if (!user?.id) {
    return { ok: true, phase: 'guest' }
  }

  const userId = String(user.id)
  if (!db) {
    return { ok: false, phase: 'unavailable', error: 'DB_UNAVAILABLE' }
  }

  if ((await getUserRole(userId)) === 'blocked') {
    return { ok: false, phase: 'blocked', error: 'USER_BLOCKED' }
  }

  const rules = await getPointRules(db)
  const balance = await getBalance(db, userId)
  const status = await getCheckinStatus(db, userId, now)

  if (await hasCheckedInToday(db, userId, now)) {
    return {
      ok: true,
      phase: 'already',
      balance,
      gained: 0,
      bonus: 0,
      dailyReward: rules.checkin,
      ...status,
    }
  }

  const headerStore = headersLike(req)
  const requestLike = { headers: headerStore }
  const ip = getClientIp(requestLike)
  const limit = await enforceRateLimits(db, [
    { scope: 'points:checkin:user:day', subject: userId, limit: 5, windowMs: DAY_MS },
    { scope: 'points:checkin:ip:5m', subject: ip, limit: 20, windowMs: FIVE_MINUTES_MS },
  ])
  if (!limit.ok) {
    return {
      ok: false,
      phase: 'rate_limited',
      error: 'RATE_LIMITED',
      balance,
      dailyReward: rules.checkin,
      ...status,
    }
  }

  if (isPendingEmailVerification(user)) {
    const checkins = await countCheckins(db, userId)
    if (checkins >= rules.pendingCheckinLimit) {
      return {
        ok: false,
        phase: 'email_pending',
        error: 'EMAIL_ACTIVATION_REQUIRED',
        pendingCheckinLimit: rules.pendingCheckinLimit,
        balance,
        dailyReward: rules.checkin,
        ...status,
      }
    }
  }

  const result = await awardCheckin(db, userId, now)
  await cleanupRateLimits(db).catch(() => {})

  if (result.error) {
    return {
      ok: false,
      phase: 'error',
      error: result.error,
      status: result.status || 409,
      balance: result.balance ?? balance,
      dailyReward: rules.checkin,
      ...status,
    }
  }

  return {
    ok: true,
    phase: result.awarded ? 'awarded' : 'already',
    balance: result.balance ?? balance,
    gained: result.gained ?? 0,
    bonus: result.bonus ?? 0,
    dailyReward: rules.checkin,
    streak: result.streak ?? status.streak,
    week: result.week ?? status.week,
    nextMilestone: result.nextMilestone ?? status.nextMilestone,
    today: status.today,
  }
}