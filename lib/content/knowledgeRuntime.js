import { readContentCatalog } from './contentCatalogRuntime'
import { readMaintenanceMatcher } from './maintenanceRuntime'
import { listResearchOverrides } from '../research/researchRuntime'
import { researchKnowledgeItem } from '../research/researchKnowledgeItem'
import { isAShareResearchEntry } from '../research/shareTitle'
import { listDiscoverablePosts } from '../article/articleDiscovery'
import { articlePostToKnowledgeItem } from '../article/articlePosts'
import { listContentIndex } from './contentIndex'
import { taxonomyForManualEntry } from './contentTaxonomy'
import { compareSortKeyDesc, researchSortKey } from '../research/datetime'

async function researchOverridesOrEmpty() {
  try {
    return await listResearchOverrides()
  } catch (error) {
    if (String(error?.message || '').includes('D1 binding DB is missing')) return []
    throw error
  }
}

export async function readRuntimeKnowledgeItems() {
  const [catalog, research, posts] = await Promise.all([
    readContentCatalog(), researchOverridesOrEmpty(), listDiscoverablePosts({ includeStaticOverrides: true }),
  ])
  const items = new Map(catalog.knowledgeItems.filter((item) => !item.encrypted).map((item) => [item.href, item]))
  for (const row of research) {
    const entry = JSON.parse(row.metadata_json)
    const href = `/articles/research/${entry.category}/${entry.slug}`
    if (row.status === 'published' && !entry.encrypted && !isAShareResearchEntry(entry)) items.set(href, researchKnowledgeItem(entry))
    else items.delete(href)
  }
  for (let offset = 0; ; offset += 1000) {
    const rows = await listContentIndex({ source: 'manual', limit: 1000, offset })
    for (const entry of rows) {
      if (entry.status !== 'published') { items.delete(entry.href); continue }
      if (items.has(entry.href) || !['article', 'resource', 'research'].includes(entry.type)) continue
      items.set(entry.href, {
        id: `content-db:${entry.contentKey}`, kind: entry.type === 'article' ? 'posts' : entry.type === 'resource' ? 'resources' : entry.category,
        title: entry.title, summary: entry.summary, href: entry.href, date: entry.date, sortKey: researchSortKey(entry.date),
        ...taxonomyForManualEntry(entry),
      })
    }
    if (rows.length < 1000) break
  }
  for (const post of posts) {
    const item = articlePostToKnowledgeItem(post)
    items.set(item.href, item)
  }
  const maintenance = await readMaintenanceMatcher()
  for (const href of items.keys()) {
    if (maintenance.isHref(href)) items.delete(href)
  }
  return [...items.values()].sort((a, b) => compareSortKeyDesc(a.sortKey, b.sortKey, a.id, b.id))
}
