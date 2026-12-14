import { decryptPayload } from '../longCompass/crypto.js'

// 明文列出现之前，分享只把正文放进这个固定口令的信封。
// 分享后台和材料目录都从这里解开，避免只读到空的 content。
export const LEGACY_SHARE_PASSWORD = '123123'

export function normalizeShareEnvelope(envelope) {
  if (!envelope) return null
  if (typeof envelope === 'object') return envelope
  if (typeof envelope !== 'string') return null
  try {
    return JSON.parse(envelope)
  } catch {
    return null
  }
}

export async function attachLegacyShareContent(item) {
  if (String(item?.content || '').trim()) return { ...item, legacyContentStatus: 'stored' }
  const envelope = normalizeShareEnvelope(item?.envelope)
  if (!envelope) return { ...item, legacyContentStatus: 'missing-envelope' }
  try {
    const decoded = await decryptPayload(envelope, LEGACY_SHARE_PASSWORD)
    const legacyContent = typeof decoded?.content === 'string'
      ? decoded.content
      : JSON.stringify(decoded, null, 2)
    return {
      ...item,
      legacyContent,
      legacyContentStatus: String(legacyContent || '').trim() ? 'decrypted' : 'empty',
    }
  } catch {
    return { ...item, legacyContentStatus: 'decrypt-failed' }
  }
}
