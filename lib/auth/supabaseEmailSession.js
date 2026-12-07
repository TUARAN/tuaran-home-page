import {
  cookieNames,
  cookieBaseOptions,
  getSecrets,
  serializeLastLoginMethodCookie,
  serializeCookie,
  signSession,
} from './edgeSession'
import { awardRegisterOnLogin } from '../ledger/points'
import { clearGuestCookie, mergeGuestFromRequest } from './guestSession'
import { recordUserLogin } from './userDirectory'
import { ensureIdentityForUser, resolveIdentityForLogin } from './accountIdentities'
import { funDisplayNameForAccount } from './userDisplayName'
import { getSupabaseUserWithAccessToken, signInSupabaseEmail } from '../supabase/emailAuth'

const SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60

async function issueSiteSessionForSupabaseLogin(req, db, { providerAccountId, profile, emailVerified }) {
  const { sessionSecret } = getSecrets()
  if (!sessionSecret) {
    return { ok: false, error: 'MISSING_AUTH_CONFIG', status: 500 }
  }

  const fallbackUser = { id: `supabase:${providerAccountId}`, ...profile }
  let resolved = await resolveIdentityForLogin({
    provider: 'supabase',
    providerAccountId,
    profile,
    fallbackUser,
  })
  if (!resolved.ok) {
    return { ok: false, error: resolved.error, status: resolved.status || 500 }
  }

  let user = resolved.user
  if (resolved.isNewAccount) {
    profile.name = funDisplayNameForAccount(user.id)
    user = { ...user, name: profile.name, emailVerified, status: profile.status }
    const ensured = await ensureIdentityForUser({
      provider: 'supabase',
      providerAccountId,
      userId: user.id,
      profile,
    })
    if (!ensured.ok && ensured.error === 'IDENTITY_ALREADY_BOUND') {
      resolved = await resolveIdentityForLogin({
        provider: 'supabase',
        providerAccountId,
        profile,
        fallbackUser,
      })
      if (!resolved.ok || resolved.isNewAccount) {
        return { ok: false, error: 'IDENTITY_RESOLUTION_FAILED', status: 409 }
      }
      user = { ...resolved.user, emailVerified, status: profile.status }
    } else if (!ensured.ok) {
      return { ok: false, error: ensured.error, status: ensured.status || 500 }
    }
  } else {
    user = {
      ...user,
      emailVerified,
      status: profile.status,
    }
  }

  await recordUserLogin(user)
  await awardRegisterOnLogin(user)
  const mergedGid = await mergeGuestFromRequest(req, user)

  const nowSeconds = Math.floor(Date.now() / 1000)
  const token = await signSession(
    { user, iat: nowSeconds, exp: nowSeconds + SESSION_MAX_AGE_SEC },
    sessionSecret
  )
  const { secure, requestHost } = cookieBaseOptions(req)
  const headers = new Headers()
  headers.append(
    'Set-Cookie',
    serializeCookie(cookieNames.session, token, { maxAge: SESSION_MAX_AGE_SEC, secure, requestHost })
  )
  headers.append('Set-Cookie', serializeLastLoginMethodCookie('email', { secure }))
  if (mergedGid) headers.append('Set-Cookie', clearGuestCookie(req))

  return {
    ok: true,
    user,
    emailVerificationPending: !emailVerified,
    headers,
  }
}

/**
 * Supabase 邮箱密码登录 → 站内 platform 用户 + session cookie。
 * 未确认邮箱在 Supabase 允许发证时同样签发 session，并标记 pending。
 */
export async function completeSupabaseEmailSession(req, db, env, { email, password, captchaToken }) {
  const result = await signInSupabaseEmail(env, email, password, { captchaToken })
  if (!result.ok) {
    return result
  }
  return issueSiteSessionForSupabaseLogin(req, db, result)
}

/** 邮件确认、部分注册响应等场景：用 Supabase access token 直接换站内 session。 */
export async function completeSupabaseEmailSessionFromAccessToken(req, db, env, accessToken) {
  const result = await getSupabaseUserWithAccessToken(env, accessToken)
  if (!result.ok) {
    return result
  }
  return issueSiteSessionForSupabaseLogin(req, db, result)
}

export { issueSiteSessionForSupabaseLogin }