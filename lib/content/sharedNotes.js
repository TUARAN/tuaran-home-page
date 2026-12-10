import { isValidEnvelope } from '../longCompass/crypto'
import { getD1 } from '../db/d1'
import { SHARED_NOTE_MAX_CONTENT_LENGTH } from './shareContent'
import { isPublicShareEnvelope } from './shareDocument'

/**
 * 加密分享笔记的 D1 数据层。
 *
 * 设计原则：
 *  - 站长后台保存并展示明文 content，便于 owner 直接管理
 *  - 设了密码时，公共接口只暴露密文信封；没设密码时返回正文
 *  - slug 是随机字符串，作为公开 URL id；不可枚举
 *  - 密码不落库。设了密码时，凭 slug 只能拿到密文
 *
 * 注意：本文件本身不做权限校验，调用方（API route）负责 owner gate。
 */

function dbOrNull() {
  try {
    return getD1()
  } catch {
    return null
  }
}

const SLUG_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789' // 去掉易混淆字符 l/o/0/1
const SLUG_LENGTH = 10

export function generateSlug() {
  const bytes = crypto.getRandomValues(new Uint8Array(SLUG_LENGTH))
  let out = ''
  for (let i = 0; i < SLUG_LENGTH; i += 1) {
    out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length]
  }
  return out
}

export function isValidSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9]{6,32}$/.test(slug)
}

/** 列出所有分享（管理面板用，owner-only，含明文 content）。 */
export async function listSharedNotes() {
  const db = dbOrNull()
  if (!db) return []
  try {
    const result = await db
      .prepare(
        `SELECT slug, title, content, envelope, created_at, updated_at, expires_at, view_count, last_viewed_at, created_by
         FROM shared_notes
         ORDER BY created_at DESC
         LIMIT 200`
      )
      .all()
    return result?.results || []
  } catch {
    try {
      const result = await db
        .prepare(
          `SELECT slug, title, '' AS content, envelope, created_at, updated_at, expires_at, view_count, last_viewed_at, created_by
           FROM shared_notes
           ORDER BY created_at DESC
           LIMIT 200`
        )
        .all()
      return result?.results || []
    } catch {
      return []
    }
  }
}

/** 获取分享：默认只拿 envelope；owner 场景可显式带出 content。 */
export async function getSharedNote(slug, { includeContent = false } = {}) {
  if (!isValidSlug(slug)) return null
  const db = dbOrNull()
  if (!db) return null
  try {
    const columns = includeContent
      ? 'slug, title, content, envelope, created_at, updated_at, expires_at, view_count'
      : 'slug, title, envelope, created_at, updated_at, expires_at, view_count'
    const row = await db
      .prepare(
        `SELECT ${columns} FROM shared_notes WHERE slug = ?1`
      )
      .bind(slug)
      .first()
    if (!row) return null
    if (row.expires_at && Date.now() > row.expires_at) return { expired: true }
    return row
  } catch {
    if (!includeContent) return null
    try {
      const row = await db
        .prepare(
          'SELECT slug, title, envelope, created_at, updated_at, expires_at, view_count FROM shared_notes WHERE slug = ?1'
        )
        .bind(slug)
        .first()
      if (!row) return null
      if (row.expires_at && Date.now() > row.expires_at) return { expired: true }
      return { ...row, content: '' }
    } catch {
      return null
    }
  }
}

/** 异步把浏览计数 +1，失败不抛错（防分析压力，可后续替成 KV）。 */
export async function bumpViewCount(slug) {
  if (!isValidSlug(slug)) return
  const db = dbOrNull()
  if (!db) return
  try {
    await db
      .prepare(
        'UPDATE shared_notes SET view_count = COALESCE(view_count, 0) + 1, last_viewed_at = ?2 WHERE slug = ?1'
      )
      .bind(slug, Date.now())
      .run()
  } catch {
    /* ignore */
  }
}

function storedEnvelope(envelope) {
  return isPublicShareEnvelope(envelope) ? '' : JSON.stringify(envelope)
}

export async function createSharedNote({ envelope, title, content, expiresInDays, createdBy }) {
  if (!isPublicShareEnvelope(envelope) && !isValidEnvelope(envelope)) {
    return { ok: false, status: 400, error: 'INVALID_ENVELOPE' }
  }
  if (typeof content !== 'string' || !content.trim()) {
    return { ok: false, status: 400, error: 'INVALID_CONTENT' }
  }
  if (content.length > SHARED_NOTE_MAX_CONTENT_LENGTH) {
    return { ok: false, status: 413, error: 'CONTENT_TOO_LARGE', maxLength: SHARED_NOTE_MAX_CONTENT_LENGTH }
  }
  const db = dbOrNull()
  if (!db) return { ok: false, status: 503, error: 'DB_UNAVAILABLE' }

  const now = Date.now()
  const expiresAt =
    Number.isInteger(expiresInDays) && expiresInDays > 0
      ? now + expiresInDays * 24 * 60 * 60 * 1000
      : null
  const slug = generateSlug()
  const titleStr = String(title || '').slice(0, 200)

  try {
    await db
      .prepare(
        `INSERT INTO shared_notes (slug, title, content, envelope, created_at, updated_at, expires_at, created_by)
         VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6, ?7)`
      )
      .bind(slug, titleStr, content, storedEnvelope(envelope), now, expiresAt, createdBy || null)
      .run()
    return { ok: true, slug, title: titleStr, created_at: now, expires_at: expiresAt }
  } catch (error) {
    return { ok: false, status: 500, error: 'DB_WRITE_FAILED', detail: String(error?.message || error) }
  }
}

export async function updateSharedNote({ slug, envelope, title, content, expiresInDays }) {
  if (!isValidSlug(slug)) return { ok: false, status: 400, error: 'INVALID_SLUG' }
  if (!isPublicShareEnvelope(envelope) && !isValidEnvelope(envelope)) {
    return { ok: false, status: 400, error: 'INVALID_ENVELOPE' }
  }
  if (typeof content !== 'string' || !content.trim()) {
    return { ok: false, status: 400, error: 'INVALID_CONTENT' }
  }
  if (content.length > SHARED_NOTE_MAX_CONTENT_LENGTH) {
    return { ok: false, status: 413, error: 'CONTENT_TOO_LARGE', maxLength: SHARED_NOTE_MAX_CONTENT_LENGTH }
  }
  const db = dbOrNull()
  if (!db) return { ok: false, status: 503, error: 'DB_UNAVAILABLE' }
  const now = Date.now()
  const expiresAt =
    expiresInDays === null
      ? null
      : Number.isInteger(expiresInDays) && expiresInDays > 0
      ? now + expiresInDays * 24 * 60 * 60 * 1000
      : undefined
  try {
    if (expiresAt === undefined) {
      await db
        .prepare(
          'UPDATE shared_notes SET envelope = ?2, title = ?3, content = ?4, updated_at = ?5 WHERE slug = ?1'
        )
        .bind(slug, storedEnvelope(envelope), String(title || '').slice(0, 200), content, now)
        .run()
    } else {
      await db
        .prepare(
          'UPDATE shared_notes SET envelope = ?2, title = ?3, content = ?4, updated_at = ?5, expires_at = ?6 WHERE slug = ?1'
        )
        .bind(slug, storedEnvelope(envelope), String(title || '').slice(0, 200), content, now, expiresAt)
        .run()
    }
    return { ok: true, slug, updated_at: now }
  } catch (error) {
    return { ok: false, status: 500, error: 'DB_WRITE_FAILED', detail: String(error?.message || error) }
  }
}

export async function deleteSharedNote(slug) {
  if (!isValidSlug(slug)) return { ok: false, status: 400, error: 'INVALID_SLUG' }
  const db = dbOrNull()
  if (!db) return { ok: false, status: 503, error: 'DB_UNAVAILABLE' }
  try {
    await db.prepare('DELETE FROM shared_notes WHERE slug = ?1').bind(slug).run()
    return { ok: true, slug }
  } catch (error) {
    return { ok: false, status: 500, error: 'DB_DELETE_FAILED', detail: String(error?.message || error) }
  }
}
