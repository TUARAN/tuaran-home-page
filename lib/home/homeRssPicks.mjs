const isWebUrl = (value) => /^https?:\/\//i.test(value || '')

function newestFirst(entries) {
  return entries.sort((left, right) => right.publishedAt - left.publishedAt)
}

export function normalizeAiHotItems(items = []) {
  return newestFirst(items.filter((item) => isWebUrl(item.links?.original)).map((item) => ({
    id: `ai-hot:${item.id || item.links.original}`,
    source: 'ai-hot',
    title: item.title,
    summary: item.summary,
    link: item.links.original,
    publishedAt: Date.parse(item.publishedAt) || 0,
  })))
}

export function normalizeRssFetchEntries(entries = [], source) {
  const feedId = String(source || '').trim()
  if (!feedId) return []
  return newestFirst(entries.filter((entry) => isWebUrl(entry.link)).map((entry) => ({
    id: `${feedId}:${entry.guid || entry.link}`,
    source: feedId,
    title: entry.title,
    summary: entry.summary,
    link: entry.link,
    publishedAt: Number(entry.publishedAt) || 0,
  })))
}

export function normalizeRuanYifengEntries(entries = []) {
  return normalizeRssFetchEntries(entries, 'ruanyifeng')
}

export function normalizeV2exEntries(entries = []) {
  return normalizeRssFetchEntries(entries, 'v2ex')
}

// 每个来源保持时间倒序，综合页按来源交替呈现。
export function interleaveRssPicks(...sourcesAndLimit) {
  let limit = 8
  const sources = [...sourcesAndLimit]
  const last = sources[sources.length - 1]
  if (typeof last === 'number') {
    limit = last
    sources.pop()
  }
  const lists = sources.filter((source) => Array.isArray(source))
  const mixed = []
  let offset = 0
  while (mixed.length < limit && lists.some((source) => offset < source.length)) {
    for (const source of lists) {
      if (source[offset] && mixed.length < limit) mixed.push(source[offset])
    }
    offset += 1
  }
  return mixed
}
