import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { fetchPublicSiteTrafficSummary } from '../../lib/site/umamiShareStats.mjs'

const [route, footer, siteFooter, trafficPage] = await Promise.all([
  readFile(new URL('../../app/api/site-traffic-stats/route.js', import.meta.url), 'utf8'),
  readFile(new URL('../../app/(site)/components/SiteFooterTrafficStats.jsx', import.meta.url), 'utf8'),
  readFile(new URL('../../app/(site)/components/SiteFooter.jsx', import.meta.url), 'utf8'),
  readFile(new URL('../../app/(site)/traffic/page.jsx', import.meta.url), 'utf8'),
])

function internalDb() {
  return {
    prepare(sql) {
      const normalized = String(sql).replace(/\s+/g, ' ').trim()
      return {
        bind() {
          return this
        },
        async first() {
          if (normalized.includes('COUNT(DISTINCT')) return { total: 12 }
          if (normalized.includes('created_at >=')) return { total: 5 }
          return { total: 99 }
        },
      }
    },
  }
}

test('site-traffic-stats uses on-site D1 qualified reads as the primary source', async () => {
  const originalFetch = globalThis.fetch
  let fetchCalled = false
  globalThis.fetch = async () => {
    fetchCalled = true
    return { ok: false, status: 503, json: async () => null }
  }

  try {
    const payload = await fetchPublicSiteTrafficSummary({}, Date.now(), internalDb())
    assert.equal(payload.status, 'ok')
    assert.equal(payload.source, 'internal')
    assert.equal(payload.fallback, false)
    assert.equal(payload.metricKind, 'qualified-reads')
    assert.equal(payload.detailPath, '/traffic#qualified-reads')
    assert.equal(payload.totalPv, 99)
    assert.equal(payload.weekPv, 5)
    assert.equal(payload.weekUv, 12)
    assert.equal(payload.totalVisitors, 12)
    assert.equal(fetchCalled, false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('site-traffic-stats falls back to Umami when D1 is unavailable', async () => {
  const brokenDb = {
    prepare() {
      throw new Error('D1_TEST_FAILURE')
    },
  }
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (String(url).includes('/share/')) {
      return { ok: true, status: 200, json: async () => ({ token: 'share-token', websiteId: 'website-1' }) }
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ pageviews: 321, visitors: 123, visits: 150, bounces: 30, totaltime: 900 }),
    }
  }

  try {
    const payload = await fetchPublicSiteTrafficSummary({}, Date.now(), brokenDb)
    assert.equal(payload.status, 'ok')
    assert.equal(payload.source, 'umami')
    assert.equal(payload.fallback, true)
    assert.equal(payload.fallbackReason, 'internal_unavailable')
    assert.equal(payload.metricKind, 'site-pageviews')
    assert.equal(payload.detailPath, '/traffic')
    assert.equal(payload.totalPv, 321)
    assert.equal(payload.weekPv, 321)
    assert.equal(payload.weekUv, 123)
    assert.equal(payload.internalError, 'D1_TEST_FAILURE')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('footer and traffic page document the source note and qualified-read anchor', () => {
  assert.match(route, /fetchPublicSiteTrafficSummary\(getIntegrationEnv\(\), now, db\)/)
  assert.match(route, /fetchProbeLatencySummary/)
  assert.match(route, /statsVersion: 2/)
  assert.match(footer, /IconChartBar/)
  assert.match(footer, /打开 Umami 访问统计/)
  assert.match(footer, /stats\?\.fallback/)
  assert.match(footer, /\/traffic#qualified-reads/)
  assert.doesNotMatch(footer, /title=\{labels\.qualifiedReads\}/)
  assert.match(trafficPage, /id="qualified-reads"/)
  assert.match(trafficPage, /TrafficSourceNotice/)
  assert.match(trafficPage, /Hobby 免费计划，只保留最近 6 个月/)
  assert.match(trafficPage, /已统一改用下方「站内有效阅读（自建 D1）」口径/)
  assert.match(footer, /lg:justify-between/)
  assert.doesNotMatch(footer, /max-w-sm/)
  assert.match(siteFooter, /flex w-full max-w-\[1120px\] flex-col gap-10/)
  assert.match(siteFooter, /site-footer-identity/)
  assert.doesNotMatch(siteFooter, /lg:grid-cols-\[minmax\(0,1\.4fr\)/)
})