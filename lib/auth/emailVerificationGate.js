/** 邮箱未确认时的权益说明（注册/登录页与帮助文案共用）。 */

export const EMAIL_VERIFICATION_GRACE_DAYS = 7

export const EMAIL_AUTH_FRIENDLY_COPY = {
  registerSuccessLoggedIn:
    '欢迎加入！你已经可以浏览和互动了。记得抽空打开收件箱里的确认邮件（也可在垃圾箱里找一下），点链接完成验证。',
  registerSuccessMailOnly:
    '账号已创建，确认信也已发出。若暂时还不能进入，请点一下邮件里的链接，或一两分钟后再点一次「继续」。',
  loginEmailConfirmedBanner: '邮箱已确认，感谢完成验证。',
  pendingCheckinHint: (limit) =>
    `邮箱尚未验证时，可先签到 ${limit} 次；验证后即可按日常规则继续领取。`,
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