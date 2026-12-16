import { cookieBaseOptions, cookieNames, serializeCookie } from '../../../../lib/auth/edgeSession'
import { normalizeReturnTo } from '../../../../lib/site/returnTo'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function appendExpiredSessionCookies(headers, { secure, requestHost }) {
  const options = { maxAge: 0, expires: new Date(0), secure, requestHost }
  const scopedCookie = serializeCookie(cookieNames.session, '', options)
  const hostOnlyCookie = serializeCookie(cookieNames.session, '', { ...options, domain: undefined })

  headers.append('Set-Cookie', scopedCookie)
  if (hostOnlyCookie !== scopedCookie) headers.append('Set-Cookie', hostOnlyCookie)
}

export async function GET(req) {
  const url = new URL(req.url)
  const returnTo = normalizeReturnTo(url.searchParams.get('returnTo'))
  const cookieOpts = cookieBaseOptions(req)

  const headers = new Headers()
  appendExpiredSessionCookies(headers, cookieOpts)
  headers.set('Location', returnTo)
  return new Response(null, { status: 302, headers })
}
