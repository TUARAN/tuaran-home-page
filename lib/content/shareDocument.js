// 分享正文的存储格式。浏览器和管理接口、公开接口都读这一份，避免各写一套。
//
// v2 把可读正文和来源分开。fileKey 只出现在密码信封里；库里最多留它的哈希。

export const SHARE_CONTENT_VERSION = 2

export function isPublicShareEnvelope(envelope) {
  return envelope == null || envelope === ''
}

export function serializeShareContent({ text = '', sourceType = '', sourceId = '', fileKeyHash = '' } = {}) {
  return JSON.stringify({
    v: SHARE_CONTENT_VERSION,
    text: String(text || ''),
    sourceType: String(sourceType || ''),
    sourceId: String(sourceId || ''),
    fileKeyHash: String(fileKeyHash || ''),
  })
}

export function parseStoredShare(raw) {
  const content = typeof raw === 'string' ? raw : String(raw?.content || '')
  if (content.startsWith('{')) {
    try {
      const data = JSON.parse(content)
      if (data && data.v === SHARE_CONTENT_VERSION && typeof data.text === 'string') {
        return {
          text: data.text,
          sourceType: String(data.sourceType || ''),
          sourceId: String(data.sourceId || ''),
          fileKeyHash: String(data.fileKeyHash || ''),
        }
      }
    } catch {
      // 旧分享直接存的是正文。
    }
  }
  return { text: content, sourceType: '', sourceId: '', fileKeyHash: '' }
}

export async function digestShareKey(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value || '')))
  return [...new Uint8Array(digest)].map((part) => part.toString(16).padStart(2, '0')).join('')
}

export function shareKeysEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || !left || !right) return false
  const a = new TextEncoder().encode(left)
  const b = new TextEncoder().encode(right)
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index]
  return diff === 0
}

export async function shareKeyMatches(presentedKey, fileKeyHash) {
  if (!presentedKey || !fileKeyHash) return false
  const actual = await digestShareKey(presentedKey)
  return shareKeysEqual(actual, fileKeyHash)
}

export function toPublicSharePayload(note, { owner = false } = {}) {
  const parsed = parseStoredShare(note?.content || '')
  const protectedShare = !isPublicShareEnvelope(note?.envelope)
  let envelope = null
  if (protectedShare) {
    if (typeof note.envelope === 'string') {
      try {
        envelope = JSON.parse(note.envelope)
      } catch {
        envelope = null
      }
    } else if (note.envelope && typeof note.envelope === 'object') {
      envelope = note.envelope
    }
  }
  const canRead = !protectedShare || owner
  const file = canRead && parsed.sourceType === 'pdf' && parsed.sourceId ? { kind: 'pdf' } : undefined
  return {
    slug: note.slug,
    title: note.title || '',
    protected: protectedShare,
    envelope: protectedShare ? envelope : undefined,
    content: canRead ? parsed.text : undefined,
    file,
    created_at: note.created_at,
    updated_at: note.updated_at,
    expires_at: note.expires_at,
  }
}
