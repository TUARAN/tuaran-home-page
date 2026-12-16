import {
  cookieNames,
  cookieBaseOptions,
  getUserFromRequest,
  serializeCookie,
} from '../../../../lib/auth/edgeSession'
import {
  accountDeactivationConfirmPhrase,
  deactivateSiteUserAccount,
} from '../../../../lib/auth/accountDeactivation'
import { isOwnerUser } from '../../../../lib/auth/ownerAuth'
import { getD1 } from '../../../../lib/db/d1'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function expiredSessionHeaders(req) {
  const { secure, requestHost } = cookieBaseOptions(req)
  const options = { maxAge: 0, expires: new Date(0), secure, requestHost }
  const headers = new Headers()
  headers.append('Set-Cookie', serializeCookie(cookieNames.session, '', options))
  return headers
}

export async function POST(req) {
  const user = await getUserFromRequest(req)
  if (!user?.id) {
    return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401 })
  }
  if (isOwnerUser(user)) {
    return Response.json({ error: 'OWNER_CANNOT_DEACTIVATE' }, { status: 403 })
  }

  let body
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'INVALID_JSON' }, { status: 400 })
  }
  if (String(body?.confirm || '').trim() !== accountDeactivationConfirmPhrase()) {
    return Response.json({ error: 'CONFIRM_PHRASE_MISMATCH' }, { status: 400 })
  }

  const db = getD1()
  const result = await deactivateSiteUserAccount(db, user.id)
  if (!result.ok) {
    return Response.json({ error: result.error, emailReusableAt: result.emailReusableAt }, { status: result.status || 400 })
  }

  const headers = expiredSessionHeaders(req)
  return Response.json(
    {
      ok: true,
      deactivatedAt: result.deactivatedAt,
      emailReusableAt: result.emailReusableAt,
    },
    { headers }
  )
}