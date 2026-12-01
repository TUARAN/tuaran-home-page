import { getD1 } from '../db/d1'
import {
  ACCOUNT_DEACTIVATION_CONFIRM_PHRASE,
  ACCOUNT_DEACTIVATION_GRACE_MS,
  deactivationLoginDecision,
} from './accountDeactivation.constants.js'

export {
  ACCOUNT_DEACTIVATION_CONFIRM_PHRASE,
  ACCOUNT_DEACTIVATION_GRACE_MS,
  deactivationLoginDecision,
} from './accountDeactivation.constants.js'

function dbOrNull() {
  try {
    return getD1()
  } catch {
    return null
  }
}

export function accountDeactivationConfirmPhrase() {
  return ACCOUNT_DEACTIVATION_CONFIRM_PHRASE
}

export async function getAccountDeactivationState(db, platformId) {
  const id = String(platformId || '').trim()
  if (!id) return null
  const row = await db
    .prepare(
      `SELECT deactivated_at, email_reusable_at
       FROM site_users
       WHERE platform_id = ?1 OR id = ?1
       LIMIT 1`
    )
    .bind(id)
    .first()
  if (!row?.deactivated_at) return null
  return {
    deactivatedAt: Number(row.deactivated_at),
    emailReusableAt: Number(row.email_reusable_at || 0),
  }
}

export async function isSessionUserDeactivated(user) {
  const db = dbOrNull()
  if (!db || !user?.id) return false
  try {
    const state = await getAccountDeactivationState(db, user.id)
    if (!state) return false
    return deactivationLoginDecision(Date.now(), state.deactivatedAt, state.emailReusableAt) === 'blocked'
  } catch {
    return false
  }
}

/**
 * 冷却期结束后释放登录身份，使同一邮箱 / OAuth subject 可创建新站内账号。
 */
export async function releaseDeactivatedAccountForReuse(db, platformId) {
  const id = String(platformId || '').trim()
  if (!id) return { ok: false, error: 'INVALID_USER', status: 400 }
  const now = Date.now()
  await db.prepare('DELETE FROM account_identities WHERE user_id = ?1').bind(id).run()
  await db
    .prepare(
      `UPDATE site_users
       SET note = ?1, last_seen_at = ?2
       WHERE platform_id = ?3 OR id = ?3`
    )
    .bind('用户已注销，登录身份已释放，可再次注册。', now, id)
    .run()
  return { ok: true }
}

async function revokeLoginArtifacts(db, platformId) {
  const now = Date.now()
  await db
    .prepare('UPDATE login_credentials SET disabled_at = ?1 WHERE user_id = ?2 AND disabled_at IS NULL')
    .bind(now, platformId)
    .run()
  await db
    .prepare('UPDATE oauth_access_tokens SET revoked_at = ?1 WHERE user_id = ?2 AND revoked_at IS NULL')
    .bind(now, platformId)
    .run()
}

/**
 * 登录链路：发现身份仍指向已注销账号时的裁决。
 */
export async function resolveDeactivatedAccountOnLogin(db, platformId, { now = Date.now() } = {}) {
  const state = await getAccountDeactivationState(db, platformId)
  if (!state) return { ok: true, action: 'allow' }
  const decision = deactivationLoginDecision(now, state.deactivatedAt, state.emailReusableAt)
  if (decision === 'blocked') {
    return {
      ok: false,
      error: 'ACCOUNT_DEACTIVATED',
      status: 403,
      emailReusableAt: state.emailReusableAt,
    }
  }
  await releaseDeactivatedAccountForReuse(db, platformId)
  return { ok: true, action: 'released' }
}

/**
 * 用户自助注销：标记账号、撤销凭证，保留目录行作审计。
 */
export async function deactivateSiteUserAccount(db, platformId) {
  const id = String(platformId || '').trim()
  if (!id) return { ok: false, error: 'INVALID_USER', status: 400 }
  const existing = await getAccountDeactivationState(db, id)
  if (existing && deactivationLoginDecision(Date.now(), existing.deactivatedAt, existing.emailReusableAt) === 'blocked') {
    return { ok: false, error: 'ALREADY_DEACTIVATED', status: 409 }
  }

  const now = Date.now()
  const emailReusableAt = now + ACCOUNT_DEACTIVATION_GRACE_MS
  const result = await db
    .prepare(
      `UPDATE site_users
       SET deactivated_at = ?1,
           email_reusable_at = ?2,
           note = ?3,
           last_seen_at = ?1
       WHERE (platform_id = ?4 OR id = ?4)
         AND deactivated_at IS NULL`
    )
    .bind(now, emailReusableAt, '用户于本站自助注销。', id)
    .run()
  if (!result?.meta?.changes) {
    return { ok: false, error: 'NOT_FOUND', status: 404 }
  }
  await revokeLoginArtifacts(db, id)
  return { ok: true, deactivatedAt: now, emailReusableAt }
}