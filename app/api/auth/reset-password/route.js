import { issueSiteSessionForSupabaseLogin } from '../../../../lib/auth/supabaseEmailSession'
import {
  cleanupRateLimits,
  enforceRateLimits,
  getClientIp,
  rateLimitResponse,
} from '../../../../lib/auth/abuseControls'
import { getIntegrationEnv } from '../../../../lib/site/integrationKeys'
import { getD1 } from '../../../../lib/db/d1'
import { isSupabaseEmailAuthEnabled, updateSupabaseUserPassword } from '../../../../lib/supabase/emailAuth'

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
    const db = getD1()
    const limit = await enforceRateLimits(db, [
      { scope: 'auth:reset:ip:5m', subject: ip, limit: 10, windowMs: FIVE_MINUTES_MS },
      { scope: 'auth:reset:ip:day', subject: ip, limit: 40, windowMs: DAY_MS },
    ])
    if (!limit.ok) return rateLimitResponse(limit)

    const result = await updateSupabaseUserPassword(env, body?.accessToken, body?.password)
    if (!result.ok) {
      return Response.json({ error: result.error }, { status: result.status || 400 })
    }

    const session = await issueSiteSessionForSupabaseLogin(req, db, result)
    if (!session.ok) {
      return Response.json({ error: session.error }, { status: session.status || 500 })
    }
    await cleanupRateLimits(db).catch(() => {})
    return Response.json({ ok: true, user: session.user }, { headers: session.headers })
  } catch (error) {
    console.error('password reset failed', error)
    return Response.json({ error: 'PASSWORD_RESET_FAILED' }, { status: 500 })
  }
}