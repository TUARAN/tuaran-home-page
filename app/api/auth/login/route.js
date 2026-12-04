import {
  cookieNames,
  cookiesConfig,
  createPkcePair,
  getSecrets,
  getUserFromRequest,
  parseCookies,
  randomState,
  serializeLastLoginMethodCookie,
  serializeCookie,
  signSession,
} from '../../../../lib/auth/edgeSession'
import { getD1 } from '../../../../lib/db/d1'
import {
  cleanupRateLimits,
  enforceRateLimits,
  getClientIp,
  rateLimitResponse,
} from '../../../../lib/auth/abuseControls'
import { normalizeReturnTo } from '../../../../lib/site/returnTo'
import { resolveEmailAuthCaptcha } from '../../../../lib/auth/authCaptchaGate'
import { completeSupabaseEmailLoginOrRegister } from '../../../../lib/auth/supabaseEmailEntry'
import { getIntegrationEnv } from '../../../../lib/site/integrationKeys'
import { isSupabaseEmailAuthEnabled } from '../../../../lib/supabase/emailAuth'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const FIVE_MINUTES_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export async function GET(req) {
  const { githubId, googleId, xClientId, wechatAppId, wechatAppSecret, wechatLoginEnabled, appUrl } = getSecrets()
  const url = new URL(req.url)
  const provider = url.searchParams.get('provider') || 'github'
  const isGoogle = provider === 'google'
  const isGithub = provider === 'github'
  const isWechat = provider === 'wechat'
  const isX = provider === 'x'
  const wantsBind = url.searchParams.get('intent') === 'bind'

  if (!isGithub && !isGoogle && !isWechat && !isX) {
    return Response.json({ error: 'UNSUPPORTED_AUTH_PROVIDER' }, { status: 400 })
  }

  if (wantsBind && !(await getUserFromRequest(req))?.id) {
    return Response.json({ error: 'LOGIN_REQUIRED_FOR_BINDING' }, { status: 401 })
  }

  if (isGithub && !githubId) {
    return Response.json(
      { error: 'MISSING_GITHUB_OAUTH_CONFIG', missing: ['GITHUB_ID'] },
      { status: 500 }
    )
  }
  if (isGoogle && !googleId) {
    return Response.json(
      { error: 'MISSING_GOOGLE_OAUTH_CONFIG', missing: ['GOOGLE_ID'] },
      { status: 500 }
    )
  }
  if (isX && !xClientId) {
    return Response.json({ error: 'MISSING_X_OAUTH_CONFIG', missing: ['X_CLIENT_ID'] }, { status: 500 })
  }
  if (isWechat && (!wechatLoginEnabled || !wechatAppId || !wechatAppSecret)) {
    return Response.json(
      { error: 'UNSUPPORTED_AUTH_PROVIDER' },
      { status: 503 }
    )
  }

  const returnTo = normalizeReturnTo(url.searchParams.get('returnTo'))
  const state = randomState()

  const origin = (appUrl || new URL(req.url).origin).replace(/\/$/, '')
  const redirectUri = `${origin}/api/auth/callback/${provider}`
  const authUrl = isGoogle
    ? new URL('https://accounts.google.com/o/oauth2/v2/auth')
    : isX
      ? new URL('https://x.com/i/oauth2/authorize')
    : isWechat
      ? new URL('https://open.weixin.qq.com/connect/qrconnect')
      : new URL('https://github.com/login/oauth/authorize')

  if (isWechat) authUrl.searchParams.set('appid', wechatAppId)
  else authUrl.searchParams.set('client_id', isGoogle ? googleId : isX ? xClientId : githubId)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('scope', isGoogle ? 'openid profile email' : isX ? 'users.read tweet.read' : isWechat ? 'snsapi_login' : 'read:user user:email')
  authUrl.searchParams.set('state', state)
  if (isGoogle) {
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('access_type', 'online')
    authUrl.searchParams.set('prompt', 'select_account')
  }

  const { secure } = cookiesConfig()
  const headers = new Headers()
  if (isX) {
    const { verifier, challenge } = await createPkcePair()
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('code_challenge', challenge)
    authUrl.searchParams.set('code_challenge_method', 'S256')
    headers.append(
      'Set-Cookie',
      serializeCookie(cookieNames.oauthVerifier, verifier, { maxAge: 10 * 60, secure })
    )
  }
  headers.append(
    'Set-Cookie',
    serializeCookie(cookieNames.oauthState, state, { maxAge: 10 * 60, secure })
  )
  headers.append(
    'Set-Cookie',
    serializeCookie(cookieNames.returnTo, returnTo, { maxAge: 10 * 60, secure, httpOnly: true })
  )
  headers.append(
    'Set-Cookie',
    serializeCookie(cookieNames.oauthIntent, wantsBind ? 'bind' : 'login', {
      maxAge: 10 * 60,
      secure,
      httpOnly: true,
    })
  )
  headers.set('Location', authUrl.toString())

  return new Response(null, { status: 302, headers })
}

export async function POST(req) {
  try {
    const { sessionSecret } = getSecrets()
    if (!sessionSecret) {
      return Response.json({ error: 'MISSING_AUTH_CONFIG', missing: ['NEXTAUTH_SECRET'] }, { status: 500 })
    }

    let body
    try {
      body = await req.json()
    } catch {
      return Response.json({ error: 'INVALID_JSON' }, { status: 400 })
    }

    const db = getD1()
    const ip = getClientIp(req)
    const emailSubject = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
    const limit = await enforceRateLimits(db, [
      { scope: 'auth:login:ip:5m', subject: ip, limit: 20, windowMs: FIVE_MINUTES_MS },
      { scope: 'auth:login:ip:day', subject: ip, limit: 200, windowMs: DAY_MS },
      { scope: 'auth:login:email:5m', subject: emailSubject, limit: 8, windowMs: FIVE_MINUTES_MS },
      { scope: 'auth:login:email:day', subject: emailSubject, limit: 80, windowMs: DAY_MS },
    ])
    if (!limit.ok) return rateLimitResponse(limit)

    const env = getIntegrationEnv()
    if (!isSupabaseEmailAuthEnabled(env)) {
      return Response.json({ error: 'SUPABASE_AUTH_UNAVAILABLE' }, { status: 503 })
    }
    const captchaInput = String(body?.captchaToken || body?.turnstileToken || '').trim()
    const captcha = await resolveEmailAuthCaptcha({
      captchaToken: captchaInput,
      remoteIp: ip,
      expectedAction: 'login',
    })
    if (!captcha.ok) {
      return Response.json({ error: captcha.error || 'TURNSTILE_FAILED' }, { status: 403 })
    }

    const registerIfMissing = body?.registerIfMissing !== false && body?.loginOnly !== true
    const result = await completeSupabaseEmailLoginOrRegister(req, db, env, {
      email: body?.email,
      password: body?.password,
      captchaToken: captcha.captchaTokenForSupabase,
      registerIfMissing,
    })
    if (!result.ok) {
      if (result.error === 'CAPTCHA_FAILED' && captcha.degraded) {
        return Response.json({ error: 'CAPTCHA_UNAVAILABLE' }, { status: 503 })
      }
      const pendingVerification =
        result.loginBlockedReason === 'EMAIL_NOT_CONFIRMED' || result.error === 'EMAIL_NOT_CONFIRMED'
      if (result.outcome === 'register' && result.confirmationEmailSent) {
        return Response.json({
          ok: true,
          loggedIn: false,
          outcome: 'register',
          confirmationEmailSent: true,
          loginBlockedReason: result.loginBlockedReason || result.error,
          emailVerificationPending: true,
        })
      }
      if (pendingVerification) {
        return Response.json({
          ok: true,
          loggedIn: false,
          outcome: result.outcome || 'login',
          confirmationEmailSent: Boolean(result.confirmationEmailSent),
          loginBlockedReason: 'EMAIL_NOT_CONFIRMED',
          emailVerificationPending: true,
        })
      }
      return Response.json(
        {
          error: result.error,
          ...(result.emailReusableAt ? { emailReusableAt: result.emailReusableAt } : {}),
        },
        { status: result.status || 401 }
      )
    }
    await cleanupRateLimits(db).catch(() => {})
    return Response.json(
      {
        ok: true,
        user: result.user,
        outcome: result.outcome || 'login',
        loggedIn: true,
        emailVerificationPending: result.emailVerificationPending,
        confirmationEmailSent: result.outcome === 'register' ? result.confirmationEmailSent : false,
      },
      { headers: result.headers }
    )
  } catch (error) {
    console.error('email login failed', error)
    return Response.json({ error: 'LOGIN_FAILED' }, { status: 500 })
  }
}
