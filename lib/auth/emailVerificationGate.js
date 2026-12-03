/** 邮箱未确认时的权益说明（注册/登录页与帮助文案共用）。 */

export const EMAIL_VERIFICATION_GRACE_DAYS = 7

export const EMAIL_AUTH_FRIENDLY_COPY = {
  registerSuccessLoggedIn:
    '欢迎加入！公开内容可以先看。打开收件箱里的确认邮件（也可能在垃圾箱）并点链接后，才会发放注册燃币并开放签到。',
  registerSuccessMailOnly:
    '账号已创建，确认信已发到收件箱（可能在垃圾箱）。确认前可以先浏览；点邮件链接后登录，才会发放注册燃币并开放签到。',
  loginPendingActivationButton: '我稍后再去激活，先浏览',
  loginEmailConfirmedBanner: '邮箱已确认，感谢完成验证。',
  loginEmailConfirming: '邮箱已确认，正在为你登录…',
  loginEmailConfirmedManual:
    '邮箱已确认。若未自动跳转，用注册时的密码点「继续」即可（一般不必再等）。',
  pendingCheckinHint: () =>
    '邮箱尚未确认时不能签到；点确认邮件后再打开签到页领取。',
}

/** 站内 session 用户是否属于「邮箱未验证降权」状态。 */
export function isPendingEmailVerification(user) {
  if (!user) return false
  const provider = String(user.provider || '').toLowerCase()
  if (provider !== 'email' && provider !== 'supabase') return false
  if (user.status === 'pending') return true
  if (user.emailVerified === false) return true
  return false
}

/** 注册燃币和签到要等邮箱确认；GitHub / Google 等 OAuth 不受影响。 */
export function canClaimVerificationGatedRewards(user) {
  return !isPendingEmailVerification(user)
}