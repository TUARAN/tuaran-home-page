export function draftPrefix(owner, id) {
  if (!owner) return ''
  return 'article-draft:v2:' + encodeURIComponent(owner) + ':' + (id ? 'post-' + encodeURIComponent(id) : 'new') + ':'
}

export function readDrafts(storage, prefix) {
  if (!prefix) return []
  const drafts = []
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key?.startsWith(prefix)) continue
    const raw = storage.getItem(key)
    try {
      const d = JSON.parse(raw)
      if (!Number.isSafeInteger(d?.revision) || !Number.isSafeInteger(d.savedAt)) continue
      if (!['title', 'slug', 'summary', 'tags', 'coverUrl', 'contentText'].every(k => typeof d[k] === 'string')) continue
      if (d.content?.type === 'markdown' ? typeof d.content.markdown !== 'string'
        : d.content?.type !== 'doc' || !Array.isArray(d.content.content)) continue
      drafts.push({ key, raw, draft: d })
    } catch { /* Leave unreadable copies untouched. */ }
  }
  return drafts.sort((a, b) => b.draft.savedAt - a.draft.savedAt)
}

export function removeMatching(storage, copy) {
  if (copy && storage.getItem(copy.key) === copy.raw) storage.removeItem(copy.key)
}

export function writeDraft(storage, key, draft) {
  const raw = JSON.stringify(draft)
  storage.setItem(key, raw)
  return { key, raw }
}
