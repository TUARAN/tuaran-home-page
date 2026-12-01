import {
  cleanupRateLimits,
  enforceRateLimits,
  getClientIp,
  rateLimitResponse,
} from '../../../../lib/auth/abuseControls'
import { resolveEmailAuthCaptcha } from '../../../../lib/auth/authCaptchaGate'
import { completeSupabaseEmailSession } from '../../../../lib/auth/supabaseEmailSession'
import { normalizeReturnTo } from '../../../../lib/site/returnTo'
import { getIntegrationEnv } from '../../../../lib/site/integrationKeys'
import { getD1 } from '../../../../lib/db/d1'
import { isSupabaseEmailAuthEnabled, signUpSupabaseEmail } from '../../../../lib/supabase/emailAuth'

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
      { scope: 'auth:register:ip:5m', subject: ip, limit: 8, windowMs: FIVE_MINUTES_MS },
      { scope: 'auth:register:ip:day', subject: ip, limit: 40, windowMs: DAY_MS },
      { scope: 'auth:register:email:day', subject: emailSubject, limit: 4, windowMs: DAY_MS },
    ])
    if (!limit.ok) return rateLimitResponse(limit)

    const captchaInput = String(body?.captchaToken || body?.turnstileToken || '').trim()
    const captcha = await resolveEmailAuthCaptcha({
      captchaToken: captchaInput,
      remoteIp: ip,
      expectedAction: 'register',
    })
    if (!captcha.ok) {
      return Response.json({ error: captcha.error || 'TURNSTILE_FAILED' }, { status: 403 })
    }

    const result = await signUpSupabaseEmail(env, {
      email: body?.email,
      password: body?.password,
      name: body?.name,
      captchaToken: captcha.captchaTokenForSupabase,
    })
    if (!result.ok) {
      if (result.error === 'CAPTCHA_FAILED' && captcha.degraded) {
        return Response.json({ error: 'CAPTCHA_UNAVAILABLE' }, { status: 503 })
      }
      return Response.json({ error: result.error }, { status: result.status || 400 })
    }

    const returnTo = normalizeReturnTo(body?.returnTo || '/')
    const session = await completeSupabaseEmailSession(req, db, env, {
      email: body?.email,
      password: body?.password,
      captchaToken: captcha.captchaTokenForSupabase,
    })

    await cleanupRateLimits(db).catch(() => {})

    if (session.ok) {
      return Response.json(
        {
          ok: true,
          loggedIn: true,
          returnTo,
          user: session.user,
          emailVerificationPending: session.emailVerificationPending,
          confirmationEmailSent: result.pendingConfirmation,
        },
        { headers: session.headers }
      )
    }

    return Response.json({
      ok: true,
      loggedIn: false,
      pendingConfirmation: true,
      confirmationEmailSent: true,
      loginBlockedReason: session.error === 'EMAIL_NOT_CONFIRMED' ? 'EMAIL_NOT_CONFIRMED' : session.error || null,
      returnTo,
    })
  } catch (error) {
    console.error('email registration failed', error)
    return Response.json({ error: 'REGISTER_FAILED' }, { status: 500 })
  }
}