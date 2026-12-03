import { getGuestId, guestDisplayName, GUEST_USER_PREFIX } from './guestSession'
import { isOwnerUser } from './ownerAuth'
import { displayNameForUserId } from './userDisplayName'

function visitorDisplayName(voterKey) {
  const d = displayNameForUserId(voterKey)
  return `${d.emoji} ${d.name} · 访客 ${d.short}`
}

export function makeLikeVoterKey(user, visitorKey, guestGid) {
  if (user?.id) return `user:${String(user.id).slice(0, 160)}`
  if (guestGid) return `user:${GUEST_USER_PREFIX}${guestGid}`
  if (visitorKey) return `visitor:${visitorKey}`
  return ''
}

/**
 * 点赞通知与 voter_key 共用的读者身份：登录用户 / 游客 cookie / 本地 visitorKey 三路。
 */
export async function buildLikeActor(req, user, visitorKey) {
  if (user?.id) {
    const id = String(user.id)
    const provider = String(user.provider || (id.startsWith('google:') ? 'google' : 'github'))
    const loginName = String(user.name || user.login || '').trim()
    const d = displayNameForUserId(id)
    const name = loginName || `${d.emoji} ${d.name}`
    return {
      id,
      provider,
      name,
      image: user.image ? String(user.image) : null,
      isOwner: isOwnerUser(user),
    }
  }

  const gid = await getGuestId(req)
  if (gid) {
    return {
      id: `${GUEST_USER_PREFIX}${gid}`,
      provider: 'guest',
      name: guestDisplayName(gid),
      image: null,
      isOwner: false,
      guestGid: gid,
    }
  }

  const vk = typeof visitorKey === 'string' ? visitorKey.trim() : ''
  if (vk) {
    const voterKey = `visitor:${vk}`
    return {
      id: voterKey,
      provider: 'visitor',
      name: visitorDisplayName(voterKey),
      image: null,
      isOwner: false,
    }
  }

  return null
}