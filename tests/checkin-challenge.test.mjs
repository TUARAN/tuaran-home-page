import test from 'node:test'
import assert from 'node:assert/strict'

import { peekRateLimit } from '../lib/auth/abuseControls.js'
import { assessCheckinChallenge } from '../lib/ledger/checkinChallenge.js'
import {
  CHECKIN_IP_CHALLENGE_AFTER,
  CHECKIN_RATE_LIMITS,
  CHECKIN_USER_CHALLENGE_AFTER,
  checkinChallengeDecision,
} from '../lib/ledger/checkinChallengePolicy.js'

function fakeDb(countsByScope) {
  return {
    prepare(sql) {
      return {
        bind(scope) {
          return {
            async first() {
              if (!String(sql).includes('SELECT count')) return null
              const count = countsByScope[scope] || 0
              return count ? { count } : null
            },
          }
        },
      }
    },
  }
}

test('ordinary check-in does not require a human challenge', () => {
  assert.equal(
    checkinChallengeDecision({ configured: true, verified: false, ipAttempts: 0, userAttempts: 0 }).challenge,
    false
  )
  assert.equal(
    checkinChallengeDecision({
      configured: true,
      verified: false,
      ipAttempts: CHECKIN_IP_CHALLENGE_AFTER - 1,
      userAttempts: CHECKIN_USER_CHALLENGE_AFTER - 1,
    }).challenge,
    false
  )
})

test('repeated ip or user attempts require a challenge until a token is accepted', () => {
  assert.equal(
    checkinChallengeDecision({
      configured: true,
      verified: false,
      ipAttempts: CHECKIN_IP_CHALLENGE_AFTER,
      userAttempts: 0,
    }).reason,
    'ip'
  )
  assert.equal(
    checkinChallengeDecision({
      configured: true,
      verified: false,
      ipAttempts: 0,
      userAttempts: CHECKIN_USER_CHALLENGE_AFTER,
    }).reason,
    'user'
  )
  assert.equal(
    checkinChallengeDecision({
      configured: true,
      verified: true,
      ipAttempts: 99,
      userAttempts: 99,
    }).challenge,
    false
  )
  assert.equal(
    checkinChallengeDecision({ configured: false, verified: false, ipAttempts: 99, userAttempts: 99 }).challenge,
    false
  )
})

test('challenge thresholds stay below the hard check-in limits and share their windows', () => {
  assert.ok(CHECKIN_IP_CHALLENGE_AFTER < CHECKIN_RATE_LIMITS.ipFiveMinutes.limit)
  assert.ok(CHECKIN_USER_CHALLENGE_AFTER < CHECKIN_RATE_LIMITS.userDay.limit)
  assert.equal(CHECKIN_RATE_LIMITS.ipFiveMinutes.scope, 'points:checkin:ip:5m')
  assert.equal(CHECKIN_RATE_LIMITS.userDay.scope, 'points:checkin:user:day')
})

test('assess reads existing counters without treating a quiet visitor as abuse', async () => {
  const previousPublic = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  const previousSecret = process.env.TURNSTILE_SECRET_KEY
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'site'
  process.env.TURNSTILE_SECRET_KEY = 'secret'
  try {
    const quiet = await assessCheckinChallenge(fakeDb({}), { userId: 'user-1', ip: '203.0.113.8' })
    assert.equal(quiet.challenge, false)

    const farming = await assessCheckinChallenge(
      fakeDb({ [CHECKIN_RATE_LIMITS.ipFiveMinutes.scope]: CHECKIN_IP_CHALLENGE_AFTER }),
      { userId: 'user-1', ip: '203.0.113.8' }
    )
    assert.equal(farming.challenge, true)
    assert.equal(farming.reason, 'ip')
  } finally {
    if (previousPublic === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
    else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = previousPublic
    if (previousSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY
    else process.env.TURNSTILE_SECRET_KEY = previousSecret
  }
})

test('peekRateLimit does not invent a count when the window is empty', async () => {
  const row = await peekRateLimit(fakeDb({}), {
    scope: 'points:checkin:ip:5m',
    subject: '203.0.113.8',
    windowMs: CHECKIN_RATE_LIMITS.ipFiveMinutes.windowMs,
  })
  assert.deepEqual(row, { count: 0, skipped: false })
})
