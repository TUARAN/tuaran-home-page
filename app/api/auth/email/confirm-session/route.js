import { completeSupabaseEmailSessionFromAccessToken } from '../../../../../lib/auth/supabaseEmailSession'
import {
  cleanupRateLimits,
  enforceRateLimits,
  getClientIp,
  rateLimitResponse,
} from '../../../../../lib/auth/abuseControls'
import { getD1 } from '../../../../../lib/db/d1'
import { getIntegrationEnv } from '../../../../../lib/site/integrationKeys'
import { isSupabaseEmailAuthEnabled } from '../../../../../lib/supabase/emailAuth'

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

    const accessToken = String(body?.accessToken || '').trim()
    if (!accessToken) {
      return Response.json({ error: 'INVALID_CONFIRMATION_TOKEN' }, { status: 401 })
    }

    const db = getD1()
    const ip = getClientIp(req)
    const limit = await enforceRateLimits(db, [
      { scope: 'auth:email-confirm:ip:5m', subject: ip, limit: 20, windowMs: FIVE_MINUTES_MS },
      { scope: 'auth:email-confirm:ip:day', subject: ip, limit: 120, windowMs: DAY_MS },
    ])
    if (!limit.ok) return rateLimitResponse(limit)

    const result = await completeSupabaseEmailSessionFromAccessToken(req, db, env, accessToken)
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status || 401 })
    }

    await cleanupRateLimits(db).catch(() => {})
    return Response.json(
      {
        ok: true,
        loggedIn: true,
        user: result.user,
        emailVerificationPending: result.emailVerificationPending,
      },
      { headers: result.headers }
    )
  } catch (error) {
    console.error('email confirm session failed', error)
    return Response.json({ error: 'LOGIN_FAILED' }, { status: 500 })
  }
}