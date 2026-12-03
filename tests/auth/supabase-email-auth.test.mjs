import assert from 'node:assert/strict'
import test from 'node:test'

import { funDisplayNameForEmailSignup } from '../../lib/auth/userDisplayName.js'
import {
  getSupabaseUserWithAccessToken,
  isSupabaseEmailAuthEnabled,
  requestSupabasePasswordReset,
  signInSupabaseEmail,
  signUpSupabaseEmail,
  updateSupabaseUserPassword,
} from '../../lib/supabase/emailAuth.js'

const env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  SUPABASE_EMAIL_AUTH_ENABLED: 'true',
  NEXTAUTH_URL: 'https://2aran.com',
}

test('Supabase email registration reads nested session access tokens', async () => {
  const result = await signUpSupabaseEmail(env, {
    email: 'reader@example.com',
    password: 'a-valid-password',
    name: '读者',
  }, async () => ({
    ok: true,
    json: async () => ({
      user: { id: 'new-user', email: 'reader@example.com' },
      session: { access_token: 'nested-token' },
    }),
  }))
  assert.equal(result.ok, true)
  assert.equal(result.signupIssuedSession, true)
  assert.equal(result.accessToken, 'nested-token')
})

test('Supabase email registration requests confirmation on the 2aran login URL', async () => {
  const autoName = funDisplayNameForEmailSignup('reader@example.com')
  const result = await signUpSupabaseEmail(env, {
    email: 'Reader@Example.com', password: 'a-valid-password', name: '读者',
  }, async (url, options) => {
    assert.equal(url, 'https://example.supabase.co/auth/v1/signup?redirect_to=https%3A%2F%2F2aran.com%2Flogin%3FemailConfirmed%3D1')
    assert.equal(options.headers.apikey, env.SUPABASE_PUBLISHABLE_KEY)
    assert.deepEqual(JSON.parse(options.body), {
      email: 'reader@example.com', password: 'a-valid-password', data: { display_name: '读者' },
    })
    return { ok: true, json: async () => ({ id: 'new-user', email: 'reader@example.com' }) }
  })
  assert.equal(result.ok, true)
  assert.equal(result.pendingConfirmation, true)
  assert.equal(result.signupIssuedSession, false)
  assert.ok(autoName.includes('的'))
})

test('Supabase email registration allocates a fun display name when name is omitted', async () => {
  const autoName = funDisplayNameForEmailSignup('reader@example.com')
  await signUpSupabaseEmail(env, {
    email: 'reader@example.com', password: 'a-valid-password',
  }, async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body).data, { display_name: autoName })
    return { ok: true, json: async () => ({ id: 'new-user', email: 'reader@example.com' }) }
  })
})

test('Supabase email registration forwards captcha tokens for bot protection', async () => {
  await signUpSupabaseEmail(env, {
    email: 'reader@example.com',
    password: 'a-valid-password',
    name: '读者',
    captchaToken: 'turnstile-token',
  }, async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body).gotrue_meta_security, { captcha_token: 'turnstile-token' })
    return { ok: true, json: async () => ({ id: 'new-user', email: 'reader@example.com' }) }
  })
})

test('Supabase email registration surfaces captcha failures from Auth', async () => {
  const result = await signUpSupabaseEmail(env, {
    email: 'reader@example.com', password: 'a-valid-password', name: '读者',
  }, async () => ({
    ok: false,
    status: 400,
    json: async () => ({ code: 'captcha_failed', message: 'no captcha_token' }),
  }))
  assert.deepEqual(result, { ok: false, error: 'CAPTCHA_FAILED', status: 403 })
})

test('Supabase email sign-in allows an unconfirmed address when upstream issues a session', async () => {
  const fetcher = async () => ({
    ok: true,
    json: async () => ({
      access_token: 'token',
      user: { id: 'auth-user', email: 'reader@example.com', email_confirmed_at: null },
    }),
  })
  const pending = await signInSupabaseEmail(env, 'reader@example.com', 'password', fetcher)
  assert.equal(pending.ok, true)
  assert.equal(pending.emailVerified, false)
  assert.equal(pending.profile.status, 'pending')
  const result = await signInSupabaseEmail(env, 'reader@example.com', 'password', async () => ({
    ok: true,
    json: async () => ({
      access_token: 'token',
      user: { id: 'auth-user', email: 'reader@example.com', email_confirmed_at: '2026-10-14T00:00:00Z' },
    }),
  }))
  assert.equal(result.providerAccountId, 'auth-user')
  assert.equal(result.profile.email, 'reader@example.com')
  assert.equal(result.profile.status, 'active')
  assert.doesNotMatch(JSON.stringify(result), /access_token|password/)
})

test('Supabase email mode stays off until explicitly enabled and configured', () => {
  assert.equal(isSupabaseEmailAuthEnabled({ ...env, SUPABASE_EMAIL_AUTH_ENABLED: 'false' }), false)
  assert.equal(isSupabaseEmailAuthEnabled({ SUPABASE_EMAIL_AUTH_ENABLED: 'true' }), false)
  assert.equal(isSupabaseEmailAuthEnabled(env), true)
})

test('Supabase password reset email points to the site reset-password page', async () => {
  const result = await requestSupabasePasswordReset(env, 'reader@example.com', {}, async (url, options) => {
    assert.equal(
      url,
      'https://example.supabase.co/auth/v1/recover?redirect_to=https%3A%2F%2F2aran.com%2Freset-password'
    )
    assert.deepEqual(JSON.parse(options.body), { email: 'reader@example.com' })
    return { ok: true, json: async () => ({}) }
  })
  assert.deepEqual(result, { ok: true, sent: true })
})

test('Supabase password update uses the recovery access token and returns a login profile', async () => {
  const result = await updateSupabaseUserPassword(env, 'recovery-token', 'new-password-123', async (url, options) => {
    assert.equal(url, 'https://example.supabase.co/auth/v1/user')
    assert.equal(options.headers.authorization, 'Bearer recovery-token')
    assert.deepEqual(JSON.parse(options.body), { password: 'new-password-123' })
    return {
      ok: true,
      json: async () => ({
        id: 'auth-user',
        email: 'reader@example.com',
        user_metadata: { display_name: '读者' },
      }),
    }
  })
  assert.equal(result.providerAccountId, 'auth-user')
  assert.equal(result.profile.email, 'reader@example.com')
  assert.doesNotMatch(JSON.stringify(result), /recovery-token|new-password/)
})

test('Supabase email confirmation access token loads the Auth user profile', async () => {
  const result = await getSupabaseUserWithAccessToken(env, 'confirm-token', async (url, options) => {
    assert.equal(url, 'https://example.supabase.co/auth/v1/user')
    assert.equal(options.headers.authorization, 'Bearer confirm-token')
    return {
      ok: true,
      json: async () => ({
        id: 'auth-user',
        email: 'reader@example.com',
        email_confirmed_at: '2026-10-14T00:00:00Z',
        user_metadata: { display_name: '读者' },
      }),
    }
  })
  assert.equal(result.providerAccountId, 'auth-user')
  assert.equal(result.profile.status, 'active')
  assert.equal(result.emailVerified, true)
})

test('registration rejects a malformed upstream success response', async () => {
  const result = await signUpSupabaseEmail(env, {
    email: 'reader@example.com', password: 'a-valid-password', name: '读者',
  }, async () => ({ ok: true, json: async () => ({}) }))
  assert.deepEqual(result, { ok: false, error: 'SUPABASE_AUTH_INVALID_RESPONSE', status: 502 })
})
