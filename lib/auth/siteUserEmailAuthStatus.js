/** 后台展示：邮箱账号的确认状态（纯函数，可供 Client Component 使用） */
export function emailAuthStatusForUser(user) {
  const provider = String(user?.provider || '').toLowerCase()
  if (provider !== 'email' && provider !== 'supabase') return 'na'
  const ts = user?.emailVerifiedAt
  if (ts == null) return 'unknown'
  if (Number(ts) > 0) return 'verified'
  return 'pending'
}