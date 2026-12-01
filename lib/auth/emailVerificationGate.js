/** 邮箱未确认时的权益说明（注册/登录页与帮助文案共用）。 */

export const EMAIL_VERIFICATION_GRACE_DAYS = 7

export const EMAIL_AUTH_FRIENDLY_COPY = {
  unifiedLead:
    '有账号就登录，没有会自动帮你创建。填好邮箱和密码点「继续」即可，不必先点确认信；我们会把验证邮件发到收件箱，方便换设备和找回密码。',
  registerSuccessLoggedIn:
    '欢迎加入！你已经可以浏览和互动了。记得抽空打开收件箱里的确认邮件（也可在垃圾箱里找一下），点链接完成验证。',
  registerSuccessMailOnly:
    '账号已创建，确认信也已发出。若暂时还不能进入，请点一下邮件里的链接，或一两分钟后再点一次「继续」。',
  loginLead:
    '邮箱和密码正确就能登录，不要求先点确认信。若还没验证邮箱，签到等有 gentle 上限；确认后恢复完整权益。',
  registerLead:
    '有账号就登录，没有会自动帮你创建。填好邮箱和密码点「继续」即可，不必先点确认信；我们会把验证邮件发到收件箱，方便换设备和找回密码。',
  loginEmailConfirmedBanner: '邮箱已确认，感谢完成验证。',
  pendingReminder:
    `建议在 ${EMAIL_VERIFICATION_GRACE_DAYS} 天内点确认信完成验证；未确认期间账号不会删除，只会限制部分长期权益（例如满额签到、找回密码）。`,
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