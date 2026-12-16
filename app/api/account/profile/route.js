import {
  cookieNames,
  cookieBaseOptions,
  getSecrets,
  getUserFromRequest,
  serializeCookie,
  signSession,
} from '../../../../lib/auth/edgeSession'
import { getD1 } from '../../../../lib/db/d1'
import { updateSiteUserDisplayName } from '../../../../lib/auth/userDirectory'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function PATCH(req) {
  const user = await getUserFromRequest(req)
  if (!user?.id) {
    return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401 })
  }

  let body
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'INVALID_JSON' }, { status: 400 })
  }

  const db = getD1()
  const result = await updateSiteUserDisplayName(db, user.id, body?.name)
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status || 400 })
  }

  const { sessionSecret } = getSecrets()
  if (!sessionSecret) {
    return Response.json({ ok: true, user: { ...user, name: result.name } })
  }

  const nextUser = { ...user, name: result.name }
  const nowSeconds = Math.floor(Date.now() / 1000)
  const token = await signSession(
    { user: nextUser, iat: nowSeconds, exp: nowSeconds + 7 * 24 * 60 * 60 },
    sessionSecret
  )
  const { secure, requestHost } = cookieBaseOptions(req)
  const headers = new Headers({ 'content-type': 'application/json' })
  headers.append(
    'Set-Cookie',
    serializeCookie(cookieNames.session, token, { maxAge: 7 * 24 * 60 * 60, secure, requestHost })
  )
  return Response.json({ ok: true, user: nextUser }, { headers })
}