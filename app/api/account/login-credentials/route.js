import { getUserFromRequest } from '../../../../lib/auth/edgeSession'
import { getD1 } from '../../../../lib/db/d1'
import { cleanupRateLimits, enforceRateLimits, getClientIp, rateLimitResponse } from '../../../../lib/auth/abuseControls'
import {
  createLoginCredentialForUser,
  disableLoginCredentialForUser,
  listLoginCredentialsForUser,
} from '../../../../lib/auth/loginCredentials'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const DAY_MS = 24 * 60 * 60 * 1000

export async function GET(req) {
  const user = await getUserFromRequest(req)
  if (!user?.id) return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401 })
  const credentials = await listLoginCredentialsForUser(user.id)
  return Response.json({ credentials })
}

export async function POST(req) {
  const user = await getUserFromRequest(req)
  if (!user?.id) return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401 })

  let body
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'INVALID_JSON' }, { status: 400 })
  }

  const db = getD1()
  const ip = getClientIp(req)
  const limit = await enforceRateLimits(db, [
    { scope: 'account:credential-create:user:day', subject: user.id, limit: 10, windowMs: DAY_MS },
    { scope: 'account:credential-create:ip:day', subject: ip, limit: 40, windowMs: DAY_MS },
  ])
  if (!limit.ok) return rateLimitResponse(limit)

  const result = await createLoginCredentialForUser(user, {
    label: body?.label,
    expiresDays: body?.expiresDays,
  })
  await cleanupRateLimits(db).catch(() => {})

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status || 400 })
  }
  return Response.json({ ok: true, token: result.token, credential: result.credential })
}

export async function DELETE(req) {
  const user = await getUserFromRequest(req)
  if (!user?.id) return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401 })
  const id = new URL(req.url).searchParams.get('id') || ''
  const result = await disableLoginCredentialForUser(user.id, id)
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status || 400 })
  return Response.json({ ok: true })
}