import { completeSupabaseEmailSession, completeSupabaseEmailSessionFromAccessToken } from './supabaseEmailSession.js'
import { signUpSupabaseEmail } from '../supabase/emailAuth.js'

/**
 * 单入口：先按密码登录；仅当上游返回「凭证不对」时再尝试注册新账号并签发 session。
 * 若邮箱已存在但密码错误，注册会得到 EMAIL_ALREADY_REGISTERED，仍返回 INVALID_CREDENTIALS。
 */
export async function completeSupabaseEmailLoginOrRegister(req, db, env, { email, password, captchaToken }) {
  const login = await completeSupabaseEmailSession(req, db, env, { email, password, captchaToken })
  if (login.ok) {
    return { ...login, outcome: 'login' }
  }
  if (login.error !== 'INVALID_CREDENTIALS') {
    return login
  }

  const signUp = await signUpSupabaseEmail(env, { email, password, captchaToken })
  if (!signUp.ok) {
    if (signUp.error === 'EMAIL_ALREADY_REGISTERED') {
      return { ok: false, error: 'INVALID_CREDENTIALS', status: 401 }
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