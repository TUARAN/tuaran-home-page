import { completeSupabaseEmailSession, completeSupabaseEmailSessionFromAccessToken } from './supabaseEmailSession.js'
import { signUpSupabaseEmail } from '../supabase/emailAuth.js'

/**
 * 单入口：先按密码登录；仅当上游返回「凭证不对」时再尝试注册新账号并签发 session。
 * 若邮箱已存在但密码错误，注册会得到 EMAIL_ALREADY_REGISTERED，仍返回 INVALID_CREDENTIALS。
 */
export async function completeSupabaseEmailLoginOrRegister(
  req,
  db,
  env,
  { email, password, captchaToken, registerIfMissing = true }
) {
  const login = await completeSupabaseEmailSession(req, db, env, { email, password, captchaToken })
  if (login.ok) {
    return { ...login, outcome: 'login' }
  }
  if (!registerIfMissing) {
    return {
      ...login,
      outcome: 'login',
      loginBlockedReason: login.error === 'EMAIL_NOT_CONFIRMED' ? 'EMAIL_NOT_CONFIRMED' : null,
    }
  }
  if (login.error !== 'INVALID_CREDENTIALS') {
    return {
      ...login,
      loginBlockedReason: login.error === 'EMAIL_NOT_CONFIRMED' ? 'EMAIL_NOT_CONFIRMED' : null,
    }
  }

  const signUp = await signUpSupabaseEmail(env, { email, password, captchaToken })
  if (!signUp.ok) {
    if (signUp.error === 'EMAIL_ALREADY_REGISTERED') {
      const retry = await completeSupabaseEmailSession(req, db, env, { email, password, captchaToken })
      if (retry.ok) {
        return { ...retry, outcome: 'login' }
      }
      return {
        ok: false,
        error: retry.error === 'EMAIL_NOT_CONFIRMED' ? 'EMAIL_NOT_CONFIRMED' : 'INVALID_CREDENTIALS',
        status: retry.status || 401,
        outcome: 'login',
        existingAccount: true,
        loginBlockedReason: retry.error === 'EMAIL_NOT_CONFIRMED' ? 'EMAIL_NOT_CONFIRMED' : null,
      }
    }
    return signUp
  }

  if (signUp.accessToken) {
    const tokenSession = await completeSupabaseEmailSessionFromAccessToken(req, db, env, signUp.accessToken)
    if (tokenSession.ok) {
      return {
        ...tokenSession,
        outcome: 'register',
        confirmationEmailSent: signUp.pendingConfirmation !== false,
      }
    }
  }

  const session = await completeSupabaseEmailSession(req, db, env, { email, password, captchaToken })
  if (session.ok) {
    return {
      ...session,
      outcome: 'register',
      confirmationEmailSent: signUp.pendingConfirmation !== false,
    }
  }

  return {
    ok: false,
    error: session.error || 'REGISTER_PENDING_CONFIRMATION',
    status: session.status || 403,
    outcome: 'register',
    confirmationEmailSent: true,
    loginBlockedReason: session.error,
  }
}