import { getD1 } from '../db/d1'
import {
  CREDENTIAL_HASH_ITERATIONS,
  createCredentialSalt,
  createCredentialToken,
  hashCredentialSecret,
  parseCredentialToken,
  verifyCredentialSecret,
} from './credentialAuth'

const MAX_ACTIVE_CREDENTIALS_PER_USER = 12
const DEFAULT_EXPIRES_DAYS = 90
const MAX_EXPIRES_DAYS = 365

function cleanLabel(value) {
  return String(value || '').trim().slice(0, 80)
}

function mapCredentialRow(row) {
  if (!row) return null
  const now = Date.now()
  const disabled = Boolean(row.disabled_at)
  const expired = row.expires_at && Number(row.expires_at) <= now
  return {
    id: String(row.id),
    label: String(row.label || ''),
    accountLogin: String(row.account_login || ''),
    createdAt: Number(row.created_at) || 0,
    expiresAt: row.expires_at == null ? null : Number(row.expires_at),
    disabledAt: row.disabled_at == null ? null : Number(row.disabled_at),
    lastUsedAt: row.last_used_at == null ? null : Number(row.last_used_at),
    useCount: Number(row.use_count) || 0,
    active: !disabled && !expired,
  }
}

export async function listLoginCredentialsForUser(userId) {
  const id = String(userId || '').trim()
  if (!id) return []
  const db = getD1()
  const result = await db
    .prepare(
      `SELECT id, label, account_login, created_at, expires_at, disabled_at, last_used_at, use_count
       FROM login_credentials
       WHERE user_id = ?1
       ORDER BY created_at DESC`
    )
    .bind(id)
    .all()
  return (result?.results || []).map(mapCredentialRow).filter(Boolean)
}

export async function countActiveLoginCredentials(userId) {
  const id = String(userId || '').trim()
  if (!id) return 0
  const db = getD1()
  const now = Date.now()
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM login_credentials
       WHERE user_id = ?1
         AND disabled_at IS NULL
         AND (expires_at IS NULL OR expires_at > ?2)`
    )
    .bind(id, now)
    .first()
  return Number(row?.count) || 0
}

/**
 * 登录用户为当前站内账号签发一条智能体用凭证。明文 token 仅本函数返回值展示一次。
 */
async function countActiveForUser(db, userId) {
  const id = String(userId || '').trim()
  if (!id) return 0
  const now = Date.now()
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM login_credentials
       WHERE user_id = ?1
         AND disabled_at IS NULL
         AND (expires_at IS NULL OR expires_at > ?2)`
    )
    .bind(id, now)
    .first()
  return Number(row?.count) || 0
}

export async function createLoginCredentialForUser(user, { label, expiresDays, db: dbOverride } = {}) {
  const userId = String(user?.id || '').trim()
  if (!userId) return { ok: false, error: 'LOGIN_REQUIRED', status: 401 }

  const trimmedLabel = cleanLabel(label)
  if (!trimmedLabel) return { ok: false, error: 'INVALID_LABEL', status: 400 }

  let days = Number(expiresDays)
  if (!Number.isFinite(days) || days < 0) days = DEFAULT_EXPIRES_DAYS
  if (days > MAX_EXPIRES_DAYS) return { ok: false, error: 'INVALID_EXPIRES', status: 400 }

  let db
  try {
    db = dbOverride || getD1()
  } catch {
    return { ok: false, error: 'CREDENTIAL_STORAGE_UNAVAILABLE', status: 503 }
  }

  try {
    const active = dbOverride ? await countActiveForUser(db, userId) : await countActiveLoginCredentials(userId)
    if (active >= MAX_ACTIVE_CREDENTIALS_PER_USER) {
      return { ok: false, error: 'CREDENTIAL_LIMIT', status: 409 }
    }

    const token = createCredentialToken()
    const parsed = parseCredentialToken(token)
    if (!parsed) return { ok: false, error: 'CREDENTIAL_CREATE_FAILED', status: 500 }

    const salt = createCredentialSalt()
    const secretHash = await hashCredentialSecret(parsed.secret, salt)
    const createdAt = Date.now()
    const expiresAt = days > 0 ? createdAt + days * 86_400_000 : null
    const accountLogin = String(user?.login || user?.email || trimmedLabel).slice(0, 120)
    const accountName = String(user?.name || trimmedLabel).slice(0, 50)

    const write = await db
      .prepare(
        `INSERT INTO login_credentials
           (id, user_id, label, account_login, account_name, secret_salt, secret_hash, hash_iterations, created_at, expires_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
      )
      .bind(
        parsed.id,
        userId,
        trimmedLabel,
        accountLogin,
        accountName,
        salt,
        secretHash,
        CREDENTIAL_HASH_ITERATIONS,
        createdAt,
        expiresAt
      )
      .run()

    if (write?.success === false) {
      return { ok: false, error: 'CREDENTIAL_STORAGE_FAILED', status: 503 }
    }

    return {
      ok: true,
      token,
      credential: mapCredentialRow({
        id: parsed.id,
        label: trimmedLabel,
        account_login: accountLogin,
        created_at: createdAt,
        expires_at: expiresAt,
        disabled_at: null,
        last_used_at: null,
        use_count: 0,
      }),
    }
  } catch (cause) {
    const message = String(cause?.message || cause || '').slice(0, 160)
    if (message.includes('D1_ERROR') || message.includes('SQLITE')) {
      return { ok: false, error: 'CREDENTIAL_STORAGE_FAILED', status: 503, detail: message }
    }
    if (message.includes('HASH') || message.includes('PBKDF2') || message.includes('deriveBits')) {
      return { ok: false, error: 'CREDENTIAL_CREATE_FAILED', status: 500, detail: message }
    }
    return { ok: false, error: 'CREDENTIAL_CREATE_FAILED', status: 500, detail: message || undefined }
  }
}

export async function disableLoginCredentialForUser(userId, credentialId) {
  const ownerId = String(userId || '').trim()
  const credId = String(credentialId || '').trim()
  if (!ownerId || !/^cred_[A-Za-z0-9_-]{12}$/.test(credId)) {
    return { ok: false, error: 'NOT_FOUND', status: 404 }
  }
  const db = getD1()
  const now = Date.now()
  const result = await db
    .prepare(
      `UPDATE login_credentials
       SET disabled_at = ?1
       WHERE id = ?2 AND user_id = ?3 AND disabled_at IS NULL`
    )
    .bind(now, credId, ownerId)
    .run()
  if (!result?.meta?.changes) return { ok: false, error: 'NOT_FOUND', status: 404 }
  return { ok: true }
}

export async function authenticateLoginCredential(rawCredential) {
  const parsed = parseCredentialToken(rawCredential)
  if (!parsed) return { ok: false, error: 'INVALID_CREDENTIAL', status: 401 }

  const db = getD1()
  const row = await db
    .prepare(
      `SELECT id, user_id, label, account_login, account_name, secret_salt,
              secret_hash, hash_iterations, expires_at, disabled_at
       FROM login_credentials
       WHERE id = ?1`
    )
    .bind(parsed.id)
    .first()

  const now = Date.now()
  if (!row || row.disabled_at || (row.expires_at && Number(row.expires_at) <= now)) {
    return { ok: false, error: 'INVALID_CREDENTIAL', status: 401 }
  }
  const valid = await verifyCredentialSecret(
    parsed.secret,
    row.secret_salt,
    row.secret_hash,
    row.hash_iterations
  )
  if (!valid) return { ok: false, error: 'INVALID_CREDENTIAL', status: 401 }

  const profile = {
    provider: 'credential',
    login: String(row.account_login || row.label || row.id),
    name: String(row.account_name || row.label || '凭证用户'),
    image: null,
    email: '',
  }
  await db
    .prepare('UPDATE login_credentials SET last_used_at = ?1, use_count = use_count + 1 WHERE id = ?2')
    .bind(now, row.id)
    .run()
  return {
    ok: true,
    user: { id: String(row.user_id), ...profile },
    providerAccountId: String(row.id),
    profile,
  }
}
