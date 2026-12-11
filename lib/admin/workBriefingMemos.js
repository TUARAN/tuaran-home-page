import { placeBriefing } from './workBriefingNav.js'

export const MEMO_INDEX_KEY = 'briefing/memos/index.json'

const ID_PATTERN = /^memo_[a-f0-9]{12}$/

export function memoCategory(title) {
  return placeBriefing({ title })?.section || ''
}

export function isMemoId(id) {
  return ID_PATTERN.test(String(id || ''))
}

export function memoPreviewKey(id) {
  return `briefing/memos/${id}/preview.json`
}

export function memoSourceKey(id) {
  return `briefing/memos/${id}/source.xlsx`
}

export async function readMemoIndex(bucket) {
  const object = await bucket.get(MEMO_INDEX_KEY)
  if (!object) return []
  const data = await object.json()
  return Array.isArray(data?.items) ? data.items : []
}

export async function readMemoPreview(bucket, id) {
  if (!isMemoId(id)) return null
  const object = await bucket.get(memoPreviewKey(id))
  if (!object) return null
  return object.json()
}

export async function readMemoFile(bucket, id) {
  if (!isMemoId(id)) return null
  const object = await bucket.get(memoSourceKey(id))
  if (!object) return null
  const items = await readMemoIndex(bucket)
  const item = items.find((entry) => entry.id === id)
  return {
    body: object.body,
    size: object.size,
    fileName: item?.fileName || `${id}.xlsx`,
  }
}
