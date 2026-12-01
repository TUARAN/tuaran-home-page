import {
  cookieNames,
  cookiesConfig,
  getSecrets,
  serializeLastLoginMethodCookie,
  serializeCookie,
  signSession,
} from '../../../../lib/auth/edgeSession'
import {
  cleanupRateLimits,
  enforceRateLimits,
  getClientIp,
  rateLimitResponse,
} from '../../../../lib/auth/abuseControls'
import { ensureIdentityForUser, resolveIdentityForLogin } from '../../../../lib/auth/accountIdentities'
import { funDisplayNameForAccount } from '../../../../lib/auth/userDisplayName'
import { recordUserLogin } from '../../../../lib/auth/userDirectory'
import { clearGuestCookie, mergeGuestFromRequest } from '../../../../lib/auth/guestSession'
import { awardRegisterOnLogin } from '../../../../lib/ledger/points'
import { getIntegrationEnv } from '../../../../lib/site/integrationKeys'
import { getD1 } from '../../../../lib/db/d1'
import { isSupabaseEmailAuthEnabled, updateSupabaseUserPassword } from '../../../../lib/supabase/emailAuth'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const FIVE_MINUTES_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export async function POST(req) {
  try {
    const { sessionSecret } = getSecrets()
    if (!sessionSecret) {
      return Response.json({ error: 'MISSING_AUTH_CONFIG', missing: ['NEXTAUTH_SECRET'] }, { status: 500 })
    }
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

    const { providerAccountId, profile } = result
    const fallbackUser = { id: `supabase:${providerAccountId}`, ...profile }
    let resolved = await resolveIdentityForLogin({ provider: 'supabase', providerAccountId, profile, fallbackUser })
    if (!resolved.ok) return Response.json({ error: resolved.error }, { status: resolved.status || 500 })
    let user = resolved.user
    if (resolved.isNewAccount) {
      profile.name = funDisplayNameForAccount(user.id)
      user = { ...user, name: profile.name }
      const ensured = await ensureIdentityForUser({ provider: 'supabase', providerAccountId, userId: user.id, profile })
      if (!ensured.ok && ensured.error === 'IDENTITY_ALREADY_BOUND') {
        resolved = await resolveIdentityForLogin({ provider: 'supabase', providerAccountId, profile, fallbackUser })
        if (!resolved.ok || resolved.isNewAccount) {
          return Response.json({ error: 'IDENTITY_RESOLUTION_FAILED' }, { status: 409 })
        }
        user = resolved.user
      } else if (!ensured.ok) {
        return Response.json({ error: ensured.error }, { status: ensured.status || 500 })
      }
    }
    await recordUserLogin(user)
    await awardRegisterOnLogin(user)
    const mergedGid = await mergeGuestFromRequest(req, user)
    await cleanupRateLimits(db).catch(() => {})

    const nowSeconds = Math.floor(Date.now() / 1000)
    const token = await signSession(
      { user, iat: nowSeconds, exp: nowSeconds + 7 * 24 * 60 * 60 },
      sessionSecret
    )
    const { secure } = cookiesConfig()
    const headers = new Headers()
    headers.append(
      'Set-Cookie',
      serializeCookie(cookieNames.session, token, { maxAge: 7 * 24 * 60 * 60, secure })
    )
    headers.append('Set-Cookie', serializeLastLoginMethodCookie('email', { secure }))
    if (mergedGid) headers.append('Set-Cookie', clearGuestCookie())
    return Response.json({ ok: true, user }, { headers })
  } catch (error) {
    console.error('password reset failed', error)
    return Response.json({ error: 'PASSWORD_RESET_FAILED' }, { status: 500 })
  }
}