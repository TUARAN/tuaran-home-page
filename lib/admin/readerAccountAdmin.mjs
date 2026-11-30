import { displayNameForUserId } from '../auth/userDisplayName.js'

const GUEST_USER_PREFIX = 'guest:'

/**
 * 内容周报里的 reader.key：登录用户 / 游客为 user_id，纯匿名为 visitor_hash。
 * 只有能对应到账号（含游客 guest:）时，才查解锁权益。
 */
export function readerAccountUserId({ key, type }) {
  const id = String(key || '').trim()
  if (!id) return ''
  if (id.startsWith(GUEST_USER_PREFIX)) return id
  if (type === 'user' || type === 'guest') return id
  return ''
}

export function readerUnlockAdminHref(accountUserId, returnTo = '') {
  const id = String(accountUserId || '').trim()
  if (!id) return null
  const rt = String(returnTo || '').trim()
  const returnSuffix = rt ? `&returnTo=${encodeURIComponent(rt)}` : ''
  if (id.startsWith(GUEST_USER_PREFIX)) {
    return `/admin/users?tab=guests&guestUnlock=${encodeURIComponent(id)}${returnSuffix}`
  }
  return `/admin/points?userId=${encodeURIComponent(id)}&view=ledger${returnSuffix}`
}

/** 读者明细 / 总览里点短 ID 时，账号管理页搜索框应填什么 */
export function readerAccountSearchQuery({ key, type }) {
  const id = readerAccountUserId({ key, type })
  if (!id) return ''
  if (id.startsWith(GUEST_USER_PREFIX)) return displayNameForUserId(id).short
  return id
}

/** 总览、内容周报读者榜：点短 ID 跳到账号管理的对应搜索 */
export function readerAccountSearchHref({ key, type }, returnTo = '') {
  const id = readerAccountUserId({ key, type })
  const q = readerAccountSearchQuery({ key, type })
  if (!id || !q) return null
  const rt = String(returnTo || '').trim()
  const returnSuffix = rt ? `&returnTo=${encodeURIComponent(rt)}` : ''
  if (id.startsWith(GUEST_USER_PREFIX)) {
    return `/admin/users?tab=guests&q=${encodeURIComponent(q)}${returnSuffix}`
  }
  return `/admin/users?q=${encodeURIComponent(q)}${returnSuffix}`
}