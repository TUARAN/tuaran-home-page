import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

import { STATIC_PAGE_REGISTRY, listStaticPageSitemapEntries } from '../../lib/site/staticPageRegistry.mjs'
import { X_LEGACY_TO_SHORT, X_SHORT_REWRITES } from '../../lib/site/xSiteRoutes.js'

const require = createRequire(import.meta.url)
const SITE_URL = 'https://2aran.com'

async function redirectSources() {
  const config = require('../../next.config.js')
  const redirects = typeof config.redirects === 'function' ? await config.redirects() : []
  return new Set([
    ...redirects.map((rule) => rule.source).filter((source) => !source.includes(':') && !source.includes('(')),
    ...Object.keys(X_LEGACY_TO_SHORT),
    ...Object.keys(X_SHORT_REWRITES),
  ])
}

test('static sitemap never lists an address that redirects', async () => {
  const sources = await redirectSources()
  assert.ok(sources.has('/tools/syncblog-publisher'))
  assert.ok(sources.has('/resources/big-interaction-whitepaper'))
  assert.ok(sources.has('/topics/frontend-cloud'))
  const offenders = listStaticPageSitemapEntries(SITE_URL)
    .map((entry) => entry.url.slice(SITE_URL.length) || '/')
    .filter((path) => sources.has(path))
  assert.deepEqual(offenders, [])
})

test('X subsite pages are indexable on x.2aran.com but stay out of the main sitemap', () => {
  // 已并入其他页的旧地址：只跳转、不收录，canonical 指向并入后的页面。
  const mergedInto = { '/docs': '/theory', '/calendar': '/roundtable', '/grokbot': '/theory' }
  for (const [legacyPath, shortPath] of Object.entries(X_LEGACY_TO_SHORT)) {
    if (legacyPath === '/x' || shortPath === '/') continue
    const page = STATIC_PAGE_REGISTRY.find((entry) => entry.path === legacyPath)
    assert.ok(page, `${legacyPath} 应登记在静态页注册表`)
    assert.equal(page.canonical, `https://x.2aran.com${mergedInto[shortPath] || shortPath}`)
    assert.equal(page.indexable, !(shortPath in mergedInto))
    assert.equal(page.sitemap, false)
  }
})
