// 从环境变量读取站长 user_id，供公开人格读取；不依赖 @cloudflare/next-on-pages。

function splitEnv(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
}

const OWNER_ID_ENV_KEYS = Object.freeze([
  'SITE_OWNER_IDS',
  'SITE_OWNER_GITHUB_IDS',
  'PRIVATE_VAULT_OWNER_IDS',
  'VOICE_TASK_OWNER_IDS',
])

export function poolPersonaOwnerUserIds(env = process.env) {
  const ids = new Set()
  for (const key of OWNER_ID_ENV_KEYS) {
    for (const id of splitEnv(env?.[key])) ids.add(id)
  }
  return [...ids]
}