import { funDisplayNameForEmailSignup } from '../auth/userDisplayName.js'
import { getSupabaseConfig } from './health.js'

export function isSupabaseEmailAuthEnabled(env) {
  if (env?.SUPABASE_EMAIL_AUTH_ENABLED !== 'true') return false
  try {
    return Boolean(getSupabaseConfig(env))
  } catch {
    return false
  }
}

function emailValue(value) {
  const email = String(value || '').trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : ''
}

function captchaPayload(captchaToken) {
  const token = String(captchaToken || '').trim()
  if (!token) return null
  return { captcha_token: token }
}

function siteAuthRedirectOrigin(env) {
  const siteOrigin = String(env?.NEXTAUTH_URL || '').replace(/\/$/, '')
  if (!siteOrigin.startsWith('https://') && !siteOrigin.startsWith('http://localhost:')) {
    return ''
  }
  return siteOrigin
}

function mapAuthError({ data, response, path }) {
  const code = String(data?.code || data?.error_code || '').toLowerCase()
  const basePath = String(path || '').split('?')[0]
  if (response.status === 429) return { error: 'RATE_LIMITED', status: 429 }
  if (code === 'email_not_confirmed') return { error: 'EMAIL_NOT_CONFIRMED', status: 403 }
  if (code === 'captcha_failed') return { error: 'CAPTCHA_FAILED', status: 403 }
  if (code === 'signup_disabled') return { error: 'REGISTER_DISABLED', status: 503 }
  if (code === 'user_already_exists' || code === 'email_exists') {
    return { error: 'EMAIL_ALREADY_REGISTERED', status: 409 }
  }
  if (basePath === 'recover') {
    return {
      error: 'RESET_REQUEST_FAILED',
      status: response.status === 503 ? 503 : 400,
    }
  }
  if (basePath === 'user') {
    return {
      error: code === 'same_password' ? 'SAME_PASSWORD' : 'PASSWORD_RESET_FAILED',
      status: response.status === 503 ? 503 : 400,
    }
  }
  const isSignup = basePath.startsWith('signup')
  return {
    error: isSignup ? 'REGISTER_FAILED' : 'INVALID_CREDENTIALS',
    status: response.status === 503 ? 503 : 401,
  }
}

async function authRequest(env, path, body, fetcher) {
  const config = getSupabaseConfig(env)
  if (!config) return { ok: false, error: 'SUPABASE_AUTH_UNAVAILABLE', status: 503 }
  let response
  try {
    response = await fetcher(`${config.url}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: config.publishableKey, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    })
  } catch {
    return { ok: false, error: 'SUPABASE_AUTH_UNAVAILABLE', status: 503 }
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    return { ok: false, ...mapAuthError({ data, response, path }) }
  }
  return { ok: true, data }
}

export function isSupabaseEmailVerified(authUser) {
  return Boolean(authUser?.email_confirmed_at || authUser?.confirmed_at)
}

export function profileFromSupabaseAuthUser(authUser) {
  const email = String(authUser?.email || '').trim().toLowerCase()
  const emailVerified = isSupabaseEmailVerified(authUser)
  return {
    provider: 'supabase',
    login: email,
    email,
    name: String(authUser?.user_metadata?.display_name || funDisplayNameForEmailSignup(email)).slice(0, 50),
    image: null,
    emailVerified,
    status: emailVerified ? 'active' : 'pending',
  }
}

export async function signUpSupabaseEmail(env, { email: rawEmail, password, name, captchaToken }, fetcher = fetch) {
  const email = emailValue(rawEmail)
  if (!email) return { ok: false, error: 'INVALID_EMAIL', status: 400 }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return { ok: false, error: 'INVALID_PASSWORD', status: 400 }
  }
  const displayName = String(name || '').trim().slice(0, 50) || funDisplayNameForEmailSignup(email)
  const siteOrigin = siteAuthRedirectOrigin(env)
  if (!siteOrigin) {
    return { ok: false, error: 'SUPABASE_REDIRECT_UNAVAILABLE', status: 503 }
  }
  const redirectTo = `${siteOrigin}/login?emailConfirmed=1`
  const payload = { email, password, data: { display_name: displayName } }
  const captcha = captchaPayload(captchaToken)
  if (captcha) payload.gotrue_meta_security = captcha
  const result = await authRequest(env, `signup?redirect_to=${encodeURIComponent(redirectTo)}`, payload, fetcher)
  if (!result.ok) return result
  const authUser = result.data?.user || (result.data?.id ? result.data : null)
  if (!authUser?.id) return { ok: false, error: 'SUPABASE_AUTH_INVALID_RESPONSE', status: 502 }
  const rawAccessToken = result.data?.access_token || result.data?.session?.access_token
  const signupAccessToken = rawAccessToken ? String(rawAccessToken) : ''
  const signupIssuedSession = Boolean(signupAccessToken && authUser?.id)
  return {
    ok: true,
    pendingConfirmation: true,
    signupIssuedSession,
    accessToken: signupIssuedSession ? signupAccessToken : '',
    email: emailValue(authUser.email) || email,
  }
}

export async function signInSupabaseEmail(env, rawEmail, password, optionsOrFetcher = {}, fetcher = fetch) {
  let options = optionsOrFetcher
  let resolvedFetcher = fetcher
  if (typeof optionsOrFetcher === 'function') {
    resolvedFetcher = optionsOrFetcher
    options = {}
  }
  const email = emailValue(rawEmail)
  if (!email || typeof password !== 'string' || !password) {
    return { ok: false, error: 'INVALID_CREDENTIALS', status: 401 }
  }
  const payload = { email, password }
  const captcha = captchaPayload(options?.captchaToken)
  if (captcha) payload.gotrue_meta_security = captcha
  const result = await authRequest(env, 'token?grant_type=password', payload, resolvedFetcher)
  if (!result.ok) return result
  const authUser = result.data?.user
  if (!result.data?.access_token || !authUser?.id || authUser.email?.toLowerCase() !== email) {
    return { ok: false, error: 'SUPABASE_AUTH_INVALID_RESPONSE', status: 502 }
  }
  const profile = profileFromSupabaseAuthUser(authUser)
  return {
    ok: true,
    providerAccountId: String(authUser.id),
    emailVerified: profile.emailVerified,
    profile,
  }
}

export async function requestSupabasePasswordReset(
  env,
  rawEmail,
  { captchaToken } = {},
  fetcher = fetch
) {
  const email = emailValue(rawEmail)
  if (!email) return { ok: false, error: 'INVALID_EMAIL', status: 400 }
  const siteOrigin = siteAuthRedirectOrigin(env)
  if (!siteOrigin) return { ok: false, error: 'SUPABASE_REDIRECT_UNAVAILABLE', status: 503 }
  const redirectTo = `${siteOrigin}/reset-password`
  const payload = { email }
  const captcha = captchaPayload(captchaToken)
  if (captcha) payload.gotrue_meta_security = captcha
  const result = await authRequest(
    env,
    `recover?redirect_to=${encodeURIComponent(redirectTo)}`,
    payload,
    fetcher
  )
  if (!result.ok) return result
  return { ok: true, sent: true }
}

export async function getSupabaseUserWithAccessToken(env, accessToken, fetcher = fetch) {
  const token = String(accessToken || '').trim()
  if (!token) return { ok: false, error: 'INVALID_CONFIRMATION_TOKEN', status: 401 }
  const config = getSupabaseConfig(env)
  if (!config) return { ok: false, error: 'SUPABASE_AUTH_UNAVAILABLE', status: 503 }
  let response
  try {
    response = await fetcher(`${config.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    })
  } catch {
    return { ok: false, error: 'SUPABASE_AUTH_UNAVAILABLE', status: 503 }
  }
  const authUser = await response.json().catch(() => null)
  if (!response.ok) {
    return { ok: false, ...mapAuthError({ data: authUser, response, path: 'user' }) }
  }
  const email = String(authUser?.email || '').toLowerCase()
  if (!authUser?.id || !email) {
    return { ok: false, error: 'SUPABASE_AUTH_INVALID_RESPONSE', status: 502 }
  }
  const profile = profileFromSupabaseAuthUser(authUser)
  return {
    ok: true,
    providerAccountId: String(authUser.id),
    emailVerified: profile.emailVerified,
    profile,
  }
}

export async function updateSupabaseUserPassword(env, accessToken, password, fetcher = fetch) {
  const token = String(accessToken || '').trim()
  if (!token) return { ok: false, error: 'INVALID_RECOVERY_TOKEN', status: 401 }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return { ok: false, error: 'INVALID_PASSWORD', status: 400 }
  }
  const config = getSupabaseConfig(env)
  if (!config) return { ok: false, error: 'SUPABASE_AUTH_UNAVAILABLE', status: 503 }
  let response
  try {
    response = await fetcher(`${config.url}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: config.publishableKey,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ password }),
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    })
  } catch {
    return { ok: false, error: 'SUPABASE_AUTH_UNAVAILABLE', status: 503 }
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    return { ok: false, ...mapAuthError({ data, response, path: 'user' }) }
  }
  const authUser = data
  const email = String(authUser?.email || '').toLowerCase()
  if (!authUser?.id || !email) {
    return { ok: false, error: 'SUPABASE_AUTH_INVALID_RESPONSE', status: 502 }
  }
  const profile = profileFromSupabaseAuthUser(authUser)
  return {
    ok: true,
    providerAccountId: String(authUser.id),
    emailVerified: profile.emailVerified,
    profile,
  }
}
