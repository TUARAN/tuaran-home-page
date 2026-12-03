import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  canClaimVerificationGatedRewards,
  EMAIL_AUTH_FRIENDLY_COPY,
  isPendingEmailVerification,
} from '../../lib/auth/emailVerificationGate.js'

test('unconfirmed email and supabase accounts cannot claim register or check-in rewards', () => {
  assert.equal(isPendingEmailVerification({ provider: 'supabase', emailVerified: false }), true)
  assert.equal(isPendingEmailVerification({ provider: 'email', status: 'pending' }), true)
  assert.equal(canClaimVerificationGatedRewards({ provider: 'supabase', emailVerified: false }), false)
  assert.equal(canClaimVerificationGatedRewards({ provider: 'email', status: 'pending' }), false)
})

test('confirmed email and OAuth accounts can claim register and check-in rewards', () => {
  assert.equal(canClaimVerificationGatedRewards({ provider: 'supabase', emailVerified: true, status: 'active' }), true)
  assert.equal(canClaimVerificationGatedRewards({ provider: 'github', id: 'acct_1' }), true)
  assert.equal(canClaimVerificationGatedRewards({ provider: 'google', id: 'acct_2' }), true)
})

test('copy no longer promises coins or check-in before email confirmation', () => {
  assert.match(EMAIL_AUTH_FRIENDLY_COPY.registerSuccessMailOnly, /确认前可以先浏览/)
  assert.match(EMAIL_AUTH_FRIENDLY_COPY.registerSuccessMailOnly, /注册燃币/)
  assert.doesNotMatch(EMAIL_AUTH_FRIENDLY_COPY.registerSuccessLoggedIn, /已经可以浏览和互动/)
  assert.equal(EMAIL_AUTH_FRIENDLY_COPY.loginPendingActivationButton, '我稍后再去激活，先浏览')
  assert.match(EMAIL_AUTH_FRIENDLY_COPY.pendingCheckinHint(), /不能签到/)
})

test('register bonus and visit check-in skip pending email users', async () => {
  const [pointsSource, visitFlow, checkinClient, loginClient] = await Promise.all([
    readFile(new URL('../../lib/ledger/points.js', import.meta.url), 'utf8'),
    readFile(new URL('../../lib/ledger/checkinVisit.js', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/checkin/CheckinVisitClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/login/LoginClient.jsx', import.meta.url), 'utf8'),
  ])
  assert.match(pointsSource, /if \(!canClaimVerificationGatedRewards\(user\)\) return/)
  assert.doesNotMatch(pointsSource, /邮箱未激活也先给/)
  assert.match(visitFlow, /!canClaimVerificationGatedRewards\(user\)/)
  assert.doesNotMatch(visitFlow, /countCheckins/)
  assert.match(checkinClient, /邮箱尚未确认，确认前不能签到/)
  assert.doesNotMatch(checkinClient, /最多可先签到/)
  assert.match(loginClient, /loginPendingActivationButton/)
  assert.doesNotMatch(loginClient, /loginOnly: true/)
})
