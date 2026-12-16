import { RESEARCH_ENTRY_META } from '../research/catalog.js'
import { latestHubDate, selectHubRecent } from './topicHubRecentMatch.js'

export { latestHubDate, selectHubRecent }

// 构建期回退：只含历史归档。线上主线页走 topicHubRecentRuntime，读已发布目录。
export function listHubRecent(slug, limit = 6) {
  const entries = Object.values(RESEARCH_ENTRY_META)
    .filter((meta) => meta.category === 'topics')
    .map((meta) => ({
      ...meta,
      href: `/articles/research/${meta.category}/${meta.slug}`,
    }))
  return selectHubRecent(slug, entries, limit)
}
