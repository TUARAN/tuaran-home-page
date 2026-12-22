import { listDiscoverablePosts } from '../article/articleDiscovery.js'
import { readMaintenanceMatcher } from './maintenanceRuntime.js'
import { listRuntimeResearchByCategory } from '../research/researchRuntime.js'
import { researchSortKey } from '../research/datetime.js'
import { HUB_RECENT_PATTERNS, selectHubExternal, selectHubRecent } from './topicHubRecentMatch.js'

function shanghaiSortKey(timestamp) {
  if (!timestamp) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp))
  const get = (type) => parts.find((part) => part.type === type)?.value || '00'
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`
}

function researchEntry(entry) {
  return {
    title: entry.title,
    tags: entry.tags,
    summary: entry.summary || '',
    tldr: entry.tldr || '',
    contentType: entry.contentType || '',
    assistance: entry.assistance || '',
    date: entry.date,
    time: entry.time || '',
    sortKey: entry.sortKey || researchSortKey(entry.date, entry.time),
    href: `/articles/research/${entry.category}/${entry.slug}`,
    encrypted: Boolean(entry.encrypted),
  }
}

function postEntry(post) {
  const timestamp = post.publishedAt || post.updatedAt || post.createdAt
  const sortKey = shanghaiSortKey(timestamp)
  return {
    title: post.title,
    tags: post.tags,
    summary: post.summary || '',
    date: sortKey.slice(0, 10),
    sortKey,
    href: post.slug === 'diary-self-reflection' ? '/diary' : `/articles/${post.slug}`,
  }
}

// 与内容目录同一批已发布记录：历史归档加上 D1 里新发布的调研和文章。
// own 是站长自己的稿件，external 是全文转译。
export async function listLiveHubRecent(slug, limit = 6) {
  const empty = { own: [], external: [] }
  if (!HUB_RECENT_PATTERNS[slug]) return empty
  try {
    const [topics, posts, maintenance] = await Promise.all([
      listRuntimeResearchByCategory('topics'),
      listDiscoverablePosts({ includeStaticOverrides: true }),
      readMaintenanceMatcher(),
    ])
    const entries = [
      ...topics.map(researchEntry),
      ...posts.filter((post) => post.status === 'published').map(postEntry),
    ].filter((entry) => entry.href && !maintenance.isHref(entry.href))
    return {
      own: selectHubRecent(slug, entries, limit),
      external: selectHubExternal(slug, entries, limit),
    }
  } catch (error) {
    console.error('[topic-hub] recent list unavailable', error)
    return empty
  }
}
