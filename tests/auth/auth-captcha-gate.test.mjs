import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveEmailAuthCaptcha } from '../../lib/auth/authCaptchaGate.js'

const previousPublic = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const previousSecret = process.env.TURNSTILE_SECRET_KEY

test('邮箱认证无 Turnstile 配置时直接降级', async () => {
  delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  delete process.env.TURNSTILE_SECRET_KEY
  const result = await resolveEmailAuthCaptcha({
    captchaToken: '',
    remoteIp: '1.2.3.4',
    expectedAction: 'register',
  })
  assert.equal(result.ok, true)
  assert.equal(result.captchaTokenForSupabase, '')
  assert.equal(result.degraded, true)
})

test('邮箱认证无 token 时降级且不带 Supabase captcha', async () => {
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'site'
  process.env.TURNSTILE_SECRET_KEY = 'secret'
  const result = await resolveEmailAuthCaptcha({
    captchaToken: '',
    remoteIp: '1.2.3.4',
    expectedAction: 'login',
  })
  assert.equal(result.ok, true)
  assert.equal(result.captchaTokenForSupabase, '')
  assert.equal(result.reason, 'turnstile_missing')
  if (previousPublic === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = previousPublic
  if (previousSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY
  else process.env.TURNSTILE_SECRET_KEY = previousSecret
})