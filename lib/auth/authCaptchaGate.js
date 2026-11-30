import { isTurnstileConfigured, verifyTurnstileToken } from './turnstile.js'

const DEGRADED_ERRORS = new Set(['TURNSTILE_REQUIRED', 'TURNSTILE_UPSTREAM'])

/**
 * 邮箱注册/登录用人机验证：有 token 且校验通过则转发 Supabase；
 * 无 token 或仅因网络/脚本不可用失败时降级放行（不带 captcha_token），依赖 Edge 限流。
 * 显式提交但校验不通过的 token 仍拒绝，避免伪造绕过。
 */
export async function resolveEmailAuthCaptcha({ captchaToken, remoteIp, expectedAction }) {
  const token = String(captchaToken || '').trim()
  if (!isTurnstileConfigured()) {
    return { ok: true, captchaTokenForSupabase: '', degraded: true, reason: 'turnstile_off' }
  }
  if (!token) {
    return { ok: true, captchaTokenForSupabase: '', degraded: true, reason: 'turnstile_missing' }
  }
  const turnstile = await verifyTurnstileToken({ token, remoteIp, expectedAction })
  if (turnstile.ok) {
    return { ok: true, captchaTokenForSupabase: token, degraded: false }
  }
  if (DEGRADED_ERRORS.has(turnstile.error)) {
    return { ok: true, captchaTokenForSupabase: '', degraded: true, reason: turnstile.error }
  }
  return { ok: false, error: turnstile.error || 'TURNSTILE_FAILED' }
}