import assert from 'node:assert/strict'
import test from 'node:test'

import {
  ACCOUNT_DEACTIVATION_GRACE_MS,
  deactivationLoginDecision,
} from '../../lib/auth/accountDeactivation.constants.js'

test('deactivation blocks login during the 7-day grace window', () => {
  const deactivatedAt = 1_000_000
  const reusableAt = deactivatedAt + ACCOUNT_DEACTIVATION_GRACE_MS
  assert.equal(deactivationLoginDecision(deactivatedAt + 1, deactivatedAt, reusableAt), 'blocked')
  assert.equal(deactivationLoginDecision(reusableAt, deactivatedAt, reusableAt), 'release')
  assert.equal(deactivationLoginDecision(reusableAt + 1, deactivatedAt, reusableAt), 'release')
})

test('active accounts are unaffected', () => {
  assert.equal(deactivationLoginDecision(Date.now(), 0, 0), 'allow')
  assert.equal(deactivationLoginDecision(Date.now(), null, null), 'allow')
})