/**
 * Supabase Auth 发信模板（确认注册、找回密码、换绑邮箱）。
 * 通过 `npm run supabase:auth-email-templates:sync` 推到 hosted 项目配置。
 */

const WRAP_OPEN =
  '<div style="font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif;color:#1a1a1a;line-height:1.7;max-width:36em;margin:0 auto">'
const WRAP_CLOSE = '</div>'

const MUTED = 'style="color:#666;font-size:14px;margin-top:1.5em"'

function actionBlock(buttonLabel) {
  return `<p style="margin:1.5em 0"><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 22px;background:#111;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">${buttonLabel}</a></p>`
}

/**
 * @type {Record<string, string>}
 */
export const SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH = {
  mailer_subjects_confirmation: '点链接，确认你的邮箱',
  mailer_templates_confirmation_content: `${WRAP_OPEN}
  <p>你好，</p>
  <p>你刚在 2aran 注册账号。请点下面链接，确认这个邮箱是你本人在用、也能正常收信（换设备、找回密码会用到）。</p>
  ${actionBlock('确认邮箱')}
  <p ${MUTED}>没注册过 2aran？忽略这封即可。</p>
${WRAP_CLOSE}`,

  mailer_subjects_recovery: '点链接，重置你的密码',
  mailer_templates_recovery_content: `${WRAP_OPEN}
  <p>你好，</p>
  <p>有人为 2aran 账号申请了重置密码。请点下面链接设置新密码；链接只用一次，过期就再申请一封。</p>
  ${actionBlock('重置密码')}
  <p ${MUTED}>不是你本人操作？忽略这封即可。</p>
${WRAP_CLOSE}`,

  mailer_subjects_email_change: '点链接，确认新邮箱',
  mailer_templates_email_change_content: `${WRAP_OPEN}
  <p>你好，</p>
  <p>你刚在 2aran 把登录邮箱改成这个地址。请点下面链接确认，避免填错以后收不到信。</p>
  ${actionBlock('确认新邮箱')}
  <p ${MUTED}>不是你本人操作？忽略这封即可；在确认前，原邮箱仍可登录。</p>
${WRAP_CLOSE}`,
}

export const SUPABASE_AUTH_EMAIL_TEMPLATE_KEYS = Object.keys(SUPABASE_AUTH_EMAIL_TEMPLATE_PATCH)