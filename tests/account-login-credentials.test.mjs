import assert from 'node:assert/strict'
import test from 'node:test'

import { createCredentialToken, parseCredentialToken } from '../lib/auth/credentialAuth.js'

test('account-issued credential tokens match login parser shape', () => {
  const token = createCredentialToken()
  const parsed = parseCredentialToken(token)
  assert.ok(parsed)
  assert.equal(parsed.token, token)
})