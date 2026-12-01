import { getD1 } from '../db/d1'
import { isValidUserRole } from './userRoles'

/**
 * 用户目录（site_users 表，迁移 0021；账号模块迁移 0047）
 *
 * 数据流：
 *  - 四个登录入口（github/google 回调、邮箱 login/register）在发 session cookie 前
 *    调 recordUserLogin() upsert 一行；失败静默，绝不阻断登录。
 *  - /admin/users 用户管理页通过 /api/admin/users 读写 role 和 note。
 *  - 写操作执行点（如 /api/comments POST）用 getUserRole() 查角色，
 *    blocked 一律拒绝。
 *
 * 角色边界：
 *  - member  默认角色。
 *  - trusted 预留：未来可用于免限流、提前看草稿等。
 *  - blocked 禁止评论等 UGC 写操作；不影响浏览。
 *  - owner 不在本表维护，仍由环境变量判定（lib/auth/ownerAuth.js）。
 *    把站长权限留在 env 是有意的：D1 被写穿不应成为提权面。
 */

export { VALID_USER_ROLES, USER_ROLE_LABELS, isValidUserRole } from './userRoles'

function dbOrNull() {
  try {
    return getD1()
  } catch {
    return null
  }
}

function emailVerifiedAtForDirectoryUser(user, now) {
  const provider = String(user?.provider || '').toLowerCase()
  if (provider !== 'email' && provider !== 'supabase') return null
  if (user?.emailVerified === true || user?.status === 'active') return now
  if (user?.status === 'pending' || user?.emailVerified === false) return 0
  return 0
}

/**
 * 登录成功后登记/刷新用户目录。best-effort：任何失败只打日志，不影响登录。
 * @param {{ id: string, provider?: string, login?: string, name?: string, email?: string, image?: string|null, status?: string, emailVerified?: boolean }} user
 */
export async function recordUserLogin(user) {
  const id = String(user?.id || '').trim()
  if (!id) return

  const db = dbOrNull()
  if (!db) return

  const now = Date.now()
  const emailVerifiedAt = emailVerifiedAtForDirectoryUser(user, now)
  try {
    await db
      .prepare(
        `INSERT INTO site_users
           (id, platform_id, provider, login, name, email, image, role, note, first_seen_at, last_seen_at, login_count, email_verified_at)
         VALUES (?1, ?1, ?2, ?3, ?4, ?5, ?6, 'member', '', ?7, ?7, 1, ?8)
         ON CONFLICT(platform_id) DO UPDATE SET
           provider = excluded.provider,
           login = excluded.login,
           name = excluded.name,
           email = CASE WHEN excluded.email != '' THEN excluded.email ELSE site_users.email END,
           image = COALESCE(excluded.image, site_users.image),
           last_seen_at = excluded.last_seen_at,
           login_count = site_users.login_count + 1,
           email_verified_at = CASE
             WHEN excluded.email_verified_at IS NOT NULL AND excluded.email_verified_at > 0 THEN excluded.email_verified_at
             WHEN excluded.email_verified_at = 0 THEN 0
             ELSE site_users.email_verified_at
           END`
      )
      .bind(
        id,
        String(user.provider || ''),
        String(user.login || ''),
        String(user.name || ''),
        String(user.email || ''),
        user.image ? String(user.image) : null,
        now,
        emailVerifiedAt
      )
      .run()
  } catch (error) {
    console.error('recordUserLogin failed', error)
  }
}

/**
 * 查用户角色；目录无记录或 D1 不可用时按 member 处理（开放优先，不误伤）。
 * @returns {Promise<'member' | 'trusted' | 'blocked'>}
 */
export async function getUserRole(userId) {
  const id = String(userId || '').trim()
  if (!id) return 'member'

  const db = dbOrNull()
  if (!db) return 'member'

  try {
    const row = await db
      .prepare('SELECT role FROM site_users WHERE platform_id = ?1 OR id = ?1 LIMIT 1')
      .bind(id)
      .first()
    return isValidUserRole(row?.role) ? row.role : 'member'
  } catch {
    return 'member'
  }
}

export async function listSiteUsers(db) {
  const result = await db
    .prepare('SELECT * FROM site_users ORDER BY last_seen_at DESC')
    .all()
  return (result?.results || []).map((row) => ({
    id: row.platform_id || row.id,
    platformId: row.platform_id || row.id,
    provider: row.provider,
    login: row.login,
    name: row.name,
    email: row.email,
    image: row.image,
    role: isValidUserRole(row.role) ? row.role : 'member',
    note: row.note || '',
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    loginCount: row.login_count,
    emailVerifiedAt: row.email_verified_at == null ? null : Number(row.email_verified_at),
  }))
}

/** 后台展示：邮箱账号的确认状态 */
export function emailAuthStatusForUser(user) {
  const provider = String(user?.provider || '').toLowerCase()
  if (provider !== 'email' && provider !== 'supabase') return 'na'
  const ts = user?.emailVerifiedAt
  if (ts == null) return 'unknown'
  if (Number(ts) > 0) return 'verified'
  return 'pending'
}

/**
 * 用户自改站内展示名（评论、账号中心等）。不写 Supabase metadata。
 * @returns {Promise<{ ok: true, name: string } | { ok: false, status: number, error: string }>}
 */
export async function updateSiteUserDisplayName(db, platformId, rawName) {
  const id = String(platformId || '').trim()
  if (!id) return { ok: false, status: 400, error: 'INVALID_USER' }
  const name = String(rawName || '').trim().slice(0, 50)
  if (!name) return { ok: false, status: 400, error: 'INVALID_NAME' }
  const result = await db
    .prepare('UPDATE site_users SET name = ?1 WHERE platform_id = ?2 OR id = ?2')
    .bind(name, id)
    .run()
  if (!result?.meta?.changes) return { ok: false, status: 404, error: 'NOT_FOUND' }
  await db
    .prepare('UPDATE account_identities SET provider_name = ?1, updated_at = ?2 WHERE user_id = ?3')
    .bind(name, Date.now(), id)
    .run()
  return { ok: true, name }
}

export async function updateSiteUser(db, id, { role, note }) {
  const sets = []
  const binds = []
  if (role != null) {
    if (!isValidUserRole(role)) return { ok: false, status: 400, error: 'INVALID_ROLE' }
    sets.push('role = ?')
    binds.push(role)
  }
  if (note != null) {
    if (typeof note !== 'string' || note.length > 500) {
      return { ok: false, status: 400, error: 'INVALID_NOTE' }
    }
    sets.push('note = ?')
    binds.push(note.trim())
  }
  if (!sets.length) return { ok: false, status: 400, error: 'NO_FIELDS' }

  binds.push(id)
  const result = await db
    .prepare(`UPDATE site_users SET ${sets.join(', ')} WHERE platform_id = ? OR id = ?`)
    .bind(...binds, id)
    .run()
  if (!result?.meta?.changes) return { ok: false, status: 404, error: 'NOT_FOUND' }
  return { ok: true }
}
