import { peekRateLimit } from '../auth/abuseControls.js'
import { isTurnstileConfigured } from '../auth/turnstile.js'
import {
  CHECKIN_IP_CHALLENGE_AFTER,
  CHECKIN_RATE_LIMITS,
  CHECKIN_USER_CHALLENGE_AFTER,
  checkinChallengeDecision,
} from './checkinChallengePolicy.js'

export {
  CHECKIN_IP_CHALLENGE_AFTER,
  CHECKIN_RATE_LIMITS,
  CHECKIN_USER_CHALLENGE_AFTER,
  checkinChallengeDecision,
}

/** 读取已有签到计数。不递增，避免「先弹出验证」本身把用户打进硬限制。 */
export async function assessCheckinChallenge(db, { userId, ip, now = Date.now() } = {}) {
  if (!isTurnstileConfigured()) return { challenge: false, skipped: true }

  const [ipRow, userRow] = await Promise.all([
    peekRateLimit(db, {
      scope: CHECKIN_RATE_LIMITS.ipFiveMinutes.scope,
      subject: ip,
      windowMs: CHECKIN_RATE_LIMITS.ipFiveMinutes.windowMs,
      now,
    }),
    peekRateLimit(db, {
      scope: CHECKIN_RATE_LIMITS.userDay.scope,
      subject: userId,
      windowMs: CHECKIN_RATE_LIMITS.userDay.windowMs,
      now,
    }),
  ])

  return checkinChallengeDecision({
    configured: true,
    verified: false,
    ipAttempts: ipRow.count,
    userAttempts: userRow.count,
  })
}
