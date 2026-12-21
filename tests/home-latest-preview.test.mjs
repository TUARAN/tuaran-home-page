import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { listHomeArticleScopeCatalog, orderHomeLatestCatalogWithPins } from '../lib/home/homeRecommendationEngine.js'

test('latest preview returns five current entries; full request retains catalog', async () => {
  const catalog = Array.from({ length: 12 }, (_, i) => ({ id: `article:${i}`, title: `Article ${i}`, date: `2026-11-${String(i + 1).padStart(2, '0')}`, subjects: i < 9 ? ['ai_dev'] : [], kind: 'article', section: 'column', sortKey: String(i).padStart(3, '0'), href: `/articles/${i}` }))
  const source = (await readFile(new URL('../app/api/recommendations/home/route.js', import.meta.url), 'utf8')).replace(/^import .*\n/gm, '').replace(/export /g, '')
  const GET = new Function('getRuntimeHomeRecommendationCatalog', 'getHomeRecommendationSettings', 'orderHomeLatestCatalogWithPins', 'listHomeArticleScopeCatalog', `${source}; return GET`)(async () => catalog, async () => ({ pinnedIds: ['article:0'] }), orderHomeLatestCatalogWithPins, listHomeArticleScopeCatalog)
  const response = await GET(new Request('https://2aran.com/api/recommendations/home?view=latest-preview'))
  const preview = await response.json()
  assert.equal(preview.catalog.length, 5)
  assert.deepEqual(preview.catalog, orderHomeLatestCatalogWithPins(catalog, { pinnedIds: ['article:0'] }).slice(0, 5))
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  const recent = await (await GET(new Request('https://2aran.com/api/recommendations/home?view=recent-preview'))).json()
  assert.deepEqual(recent.catalog, [catalog[0], ...catalog.slice(-5).reverse()])
  const ai = await (await GET(new Request('https://2aran.com/api/recommendations/home?view=ai-preview'))).json()
  assert.deepEqual(ai.catalog, catalog.slice(3, 9).reverse())
  const full = await (await GET(new Request('https://2aran.com/api/recommendations/home'))).json()
  assert.equal(full.catalog.length, 12)
})
