/** 注销后同一邮箱 / 第三方身份可再次注册前的冷却期。 */
export const ACCOUNT_DEACTIVATION_GRACE_MS = 7 * 24 * 60 * 60 * 1000

export const ACCOUNT_DEACTIVATION_CONFIRM_PHRASE = '注销'

export function deactivationLoginDecision(now, deactivatedAt, emailReusableAt) {
  const deactivated = Number(deactivatedAt || 0)
  if (!deactivated) return 'allow'
  const reusableAt = Number(emailReusableAt || 0)
  if (!reusableAt || now < reusableAt) return 'blocked'
  return 'release'
}