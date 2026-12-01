import {
  cleanupRateLimits,
  enforceRateLimits,
  getClientIp,
  rateLimitResponse,
} from '../../../../lib/auth/abuseControls'
import { resolveEmailAuthCaptcha } from '../../../../lib/auth/authCaptchaGate'
import { getIntegrationEnv } from '../../../../lib/site/integrationKeys'
import { getD1 } from '../../../../lib/db/d1'
import { isSupabaseEmailAuthEnabled, requestSupabasePasswordReset } from '../../../../lib/supabase/emailAuth'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const FIVE_MINUTES_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export async function POST(req) {
  try {
    const env = getIntegrationEnv()
    if (!isSupabaseEmailAuthEnabled(env)) {
      return Response.json({ error: 'SUPABASE_AUTH_UNAVAILABLE' }, { status: 503 })
    }
    let body
    try {
      body = await req.json()
    } catch {
      return Response.json({ error: 'INVALID_JSON' }, { status: 400 })
    }
    const ip = getClientIp(req)
    const emailSubject = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const db = getD1()
    const limit = await enforceRateLimits(db, [
      { scope: 'auth:forgot:ip:5m', subject: ip, limit: 6, windowMs: FIVE_MINUTES_MS },
      { scope: 'auth:forgot:ip:day', subject: ip, limit: 30, windowMs: DAY_MS },
      { scope: 'auth:forgot:email:day', subject: emailSubject, limit: 4, windowMs: DAY_MS },
    ])
    if (!limit.ok) return rateLimitResponse(limit)

    const captchaInput = String(body?.captchaToken || body?.turnstileToken || '').trim()
    const captcha = await resolveEmailAuthCaptcha({
      captchaToken: captchaInput,
      remoteIp: ip,
      expectedAction: 'forgot_password',
    })
    if (!captcha.ok) {
      return Response.json({ error: captcha.error || 'TURNSTILE_FAILED' }, { status: 403 })
    }

    const result = await requestSupabasePasswordReset(env, body?.email, {
      captchaToken: captcha.captchaTokenForSupabase,
    })
    if (result.ok) {
      await cleanupRateLimits(db).catch(() => {})
      return Response.json({ ok: true, sent: true })
    }
    if (result.error === 'INVALID_EMAIL') {
      return Response.json({ error: result.error }, { status: result.status || 400 })
    }
    if (result.error === 'CAPTCHA_FAILED' && captcha.degraded) {
      return Response.json({ error: 'CAPTCHA_UNAVAILABLE' }, { status: 503 })
    }
    if (result.error === 'RATE_LIMITED') {
      return Response.json({ error: result.error }, { status: 429 })
    }
    if (result.error === 'CAPTCHA_FAILED') {
      return Response.json({ error: result.error }, { status: 403 })
    }
    await cleanupRateLimits(db).catch(() => {})
    return Response.json({ ok: true, sent: true })
  } catch (error) {
    console.error('password reset request failed', error)
    return Response.json({ error: 'RESET_REQUEST_FAILED' }, { status: 500 })
  }
}