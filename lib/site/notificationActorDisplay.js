import { displayNameForUserId } from '../auth/userDisplayName.js'

const GUEST_USER_PREFIX = 'guest:'

function guestDisplayNameFromGid(gid) {
  const u = displayNameForUserId(`${GUEST_USER_PREFIX}${gid}`)
  return `${u.emoji} ${u.name} ${u.short}`
}

/** 写入通知时未解析身份的占位名；读取时应按 actor_user_id 还原。 */
export const PLACEHOLDER_ACTOR_NAMES = new Set(['一位访客', 'User', ''])

export function isPlaceholderActorName(name) {
  return PLACEHOLDER_ACTOR_NAMES.has(String(name || '').trim())
}

function funLabelForUserId(userId) {
  const id = String(userId || '').trim()
  if (!id) return ''
  const body = id.startsWith('user:') ? id.slice(5) : id
  const d = displayNameForUserId(body)
  return `${d.emoji} ${d.name} · ${d.providerLabel} ${d.short}`
}

/**
 * 把 comment_notifications 里的 actor 字段转成可区分读者的展示信息。
 * 历史点赞通知多存了「一位访客」，这里按 actor_user_id / voter_key 确定性还原昵称。
 */
export function resolveActorDisplay({
  actorUserId = '',
  actorUserProvider = '',
  actorUserName = '',
  actorUserImage = '',
} = {}) {
  const id = String(actorUserId || '').trim()
  const name = String(actorUserName || '').trim()
  const provider = String(actorUserProvider || '').trim()
  const image = actorUserImage ? String(actorUserImage) : ''

  if (!isPlaceholderActorName(name)) {
    return {
      actorUserId: id,
      actorUserProvider: provider,
      actorUserName: name,
      actorUserImage: image,
      avatarSeed: id || name,
    }
  }

  if (!id || id === 'visitor') {
    return {
      actorUserId: id,
      actorUserProvider: provider,
      actorUserName: name || '一位访客',
      actorUserImage: '',
      avatarSeed: id || 'anonymous-visitor',
    }
  }

  if (id.startsWith(GUEST_USER_PREFIX)) {
    const gid = id.slice(GUEST_USER_PREFIX.length)
    const display = guestDisplayNameFromGid(gid)
    return {
      actorUserId: id,
      actorUserProvider: 'guest',
      actorUserName: display,
      actorUserImage: '',
      avatarSeed: id,
    }
  }

  if (id.startsWith('visitor:')) {
    const d = displayNameForUserId(id)
    const display = `${d.emoji} ${d.name} · 访客 ${d.short}`
    return {
      actorUserId: id,
      actorUserProvider: 'visitor',
      actorUserName: display,
      actorUserImage: '',
      avatarSeed: id,
    }
  }

  const display = funLabelForUserId(id)
  if (display) {
    const d = displayNameForUserId(id.startsWith('user:') ? id.slice(5) : id)
    return {
      actorUserId: id,
      actorUserProvider: provider || d.provider,
      actorUserName: display,
      actorUserImage: image,
      avatarSeed: id,
    }
  }

  return {
    actorUserId: id,
    actorUserProvider: provider,
    actorUserName: name || '一位访客',
    actorUserImage: image,
    avatarSeed: id || name,
  }
}

export function displayNameForVoterKey(voterKey) {
  const key = String(voterKey || '').trim()
  if (!key) return { label: '', avatarSeed: '', provider: '', userId: '' }
  if (key.startsWith(`user:${GUEST_USER_PREFIX}`)) {
    const gid = key.slice(`user:${GUEST_USER_PREFIX}`.length)
    const display = guestDisplayNameFromGid(gid)
    return {
      label: display,
      avatarSeed: `${GUEST_USER_PREFIX}${gid}`,
      provider: 'guest',
      userId: `${GUEST_USER_PREFIX}${gid}`,
    }
  }
  const actorUserId = key.startsWith('visitor:') ? key : (key.startsWith('user:') ? key.slice(5) : key)
  const resolved = resolveActorDisplay({
    actorUserId,
    actorUserName: '一位访客',
  })
  return {
    label: resolved.actorUserName,
    avatarSeed: resolved.avatarSeed,
    provider: resolved.actorUserProvider,
    userId: actorUserId,
  }
}