import { funDisplayNameForAccount } from '../auth/userDisplayName.js'

// 仅补充后台展示名。保留访问时的键和类型，避免改变 UV、阅读明细及权益归属。
export async function withReaderNames(db, visitors, isOwner) {
  const keys = [...new Set(visitors.filter(v => v.type === 'user' || v.type === 'guest').map(v => v.key).filter(Boolean))]
  if (!keys.length) return visitors
  const names = new Map()
  for (let i = 0; i < keys.length; i += 80) {
    const batch = keys.slice(i, i + 80)
    const { results } = await db.prepare(`
      WITH readers(k) AS (VALUES ${batch.map(() => '(?)').join(',')})
      SELECT r.k, u.id, u.platform_id, u.login, u.name, u.email
      FROM readers r
      LEFT JOIN guest_bindings g ON r.k LIKE 'guest:%' AND g.gid = substr(r.k, 7)
      JOIN site_users u ON u.platform_id = coalesce(g.user_id, r.k) OR u.id = coalesce(g.user_id, r.k)
      WHERE u.deactivated_at IS NULL
    `).bind(...batch).all().catch(() => {
      console.warn('Reader account names unavailable')
      return { results: [] }
    })
    for (const row of results) {
      const id = row.platform_id || row.id
      const login = row.login?.trim()
      const name = row.name?.trim() === row.email?.trim() ? '' : row.name?.trim()
      const generated = name === funDisplayNameForAccount(id) || name === funDisplayNameForAccount(row.id)
      const label = isOwner({ ...row, id }) || isOwner(row) ? '站长'
        : (!generated && name) || (login && !login.includes('@') && login) || name
      if (label) names.set(row.k, label)
    }
  }
  return visitors.map(v => names.has(v.key) && v.type !== 'anonymous'
    ? { ...v, name: names.get(v.key), accountName: names.get(v.key) }
    : v)
}

export async function activityNames(db, rows, isOwner) {
  const users = rows.map(({ userId: key }) => ({
    key, type: key?.startsWith('visitor:') ? 'anonymous' : key?.startsWith('guest:') ? 'guest' : 'user',
  }))
  return withReaderNames(db, users, isOwner)
}
