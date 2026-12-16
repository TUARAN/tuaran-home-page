const FIVE_MINUTES_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** 签到硬限制。人机验证的触发次数用同一套 scope 和窗口，只是次数更低。 */
export const CHECKIN_RATE_LIMITS = {
  userDay: { scope: 'points:checkin:user:day', limit: 5, windowMs: DAY_MS },
  ipFiveMinutes: { scope: 'points:checkin:ip:5m', limit: 20, windowMs: FIVE_MINUTES_MS },
}

/**
 * 同一 IP 在 5 分钟窗口里已经有这么多次签到尝试后，下一次发币前要过人机验证。
 * 硬上限仍是 CHECKIN_RATE_LIMITS.ipFiveMinutes.limit。
 */
export const CHECKIN_IP_CHALLENGE_AFTER = 3

/**
 * 同一账号在 24 小时计数窗口里已经有这么多次签到尝试后，下一次发币前要过人机验证。
 * 硬上限仍是 CHECKIN_RATE_LIMITS.userDay.limit。
 */
export const CHECKIN_USER_CHALLENGE_AFTER = 2

export function checkinChallengeDecision({ configured, verified, ipAttempts = 0, userAttempts = 0 }) {
  if (!configured || verified) return { challenge: false }
  if (ipAttempts >= CHECKIN_IP_CHALLENGE_AFTER) return { challenge: true, reason: 'ip' }
  if (userAttempts >= CHECKIN_USER_CHALLENGE_AFTER) return { challenge: true, reason: 'user' }
  return { challenge: false }
}
