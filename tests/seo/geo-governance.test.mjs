import assert from 'node:assert/strict'
import test from 'node:test'

import robots from '../../app/robots.js'
import {
  GEO_AI_CRAWLER_POLICY,
  GEO_CITATION_PROMPTS,
  GEO_STRATEGY_LAYERS,
  getGeoGovernanceSnapshot,
} from '../../lib/site/geoGovernance.js'

const TODAY = new Date('2026-12-04T00:00:00Z')

function page(overrides) {
  return {
    id: 'page',
    title: '页面',
    href: '/page',
    indexable: true,
    jsonLdReady: true,
    metadataReady: true,
    date: '2026-11-01',
    summary: 'x'.repeat(80),
    ...overrides,
  }
}

test('citation readiness requires indexable, JSON-LD and summary together', () => {
  const snapshot = getGeoGovernanceSnapshot({
    referenceDate: TODAY,
    pages: [
      page({ id: 'ready' }),
      page({ id: 'no-jsonld', jsonLdReady: false }),
      page({ id: 'no-summary', metadataReady: false, summary: '' }),
      page({ id: 'hidden', indexable: false }),
    ],
  })

  const byId = Object.fromEntries(snapshot.pages.map((entry) => [entry.id, entry]))
  assert.equal(byId.ready.citation.ready, true)
  assert.deepEqual(byId['no-jsonld'].citation.gaps, ['缺 JSON-LD'])
  assert.deepEqual(byId['no-summary'].citation.gaps, ['缺摘要'])
  assert.deepEqual(byId.hidden.citation.gaps, ['noindex'])
  assert.equal(snapshot.totals.citable, 1)
  assert.equal(snapshot.totals.indexable, 3)
  assert.equal(snapshot.totals.blindspots, 2)
})

test('noindex pages stay out of the blindspot list and freshness baseline', () => {
  const snapshot = getGeoGovernanceSnapshot({
    referenceDate: TODAY,
    pages: [
      page({ id: 'hidden-old', indexable: false, jsonLdReady: false, date: '2024-01-01' }),
      page({ id: 'stale', jsonLdReady: false, date: '2025-06-01' }),
    ],
  })

  assert.deepEqual(snapshot.blindspotList.map((entry) => entry.id), ['stale'])
  assert.equal(snapshot.totals.fresh, 0)
  assert.equal(snapshot.totals.medianAge, 551)
  assert.equal(snapshot.totals.crawlerTotal, GEO_AI_CRAWLER_POLICY.length)
})

test('freshness buckets follow the 90 / 180 / 365 day thresholds', () => {
  const snapshot = getGeoGovernanceSnapshot({
    referenceDate: TODAY,
    pages: [
      page({ id: 'fresh', date: '2026-10-01' }),
      page({ id: 'aging', date: '2026-08-01' }),
      page({ id: 'stale', date: '2026-03-01' }),
      page({ id: 'cold', date: '2025-01-01' }),
      page({ id: 'undated', date: '' }),
    ],
  })

  const labels = Object.fromEntries(snapshot.pages.map((entry) => [entry.id, entry.freshness.label]))
  assert.equal(labels.fresh, '90 天内')
  assert.equal(labels.aging, '半年内')
  assert.equal(labels.stale, '一年内')
  assert.equal(labels.cold, '超一年')
  assert.equal(labels.undated, '无日期')
  assert.equal(snapshot.totals.missingSummaries, 0)
})

test('short summaries are counted separately from missing ones', () => {
  const snapshot = getGeoGovernanceSnapshot({
    referenceDate: TODAY,
    pages: [
      page({ id: 'short', summary: '太短' }),
      page({ id: 'empty', summary: '', metadataReady: false }),
    ],
  })

  assert.equal(snapshot.totals.shortSummaries, 1)
  assert.equal(snapshot.totals.missingSummaries, 1)
})

test('robots allow every search crawler that decides AI citation', () => {
  const rules = robots().rules
  const allowed = new Set(
    rules
      .filter((rule) => rule.allow === '/' || rule.allow === ['/'])
      .flatMap((rule) => (Array.isArray(rule.userAgent) ? rule.userAgent : [rule.userAgent])),
  )

  for (const bot of ['OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot', 'Applebot', 'ChatGPT-User']) {
    assert.ok(allowed.has(bot), `${bot} must be allowed`)
  }
  assert.equal(rules[0].userAgent, '*')
})

test('GEO strategy map keeps five layers and a 24 prompt library', () => {
  assert.equal(GEO_STRATEGY_LAYERS.length, 5)
  const prompts = GEO_CITATION_PROMPTS.reduce((sum, group) => sum + group.prompts.length, 0)
  assert.equal(prompts, 24)
  for (const group of GEO_CITATION_PROMPTS) {
    assert.equal(new Set(group.prompts).size, group.prompts.length, `${group.id} has duplicate prompts`)
  }
})

test('unaudited JSON-LD is reported separately from a confirmed gap', () => {
  const snapshot = getGeoGovernanceSnapshot({
    referenceDate: TODAY,
    pages: [
      page({ id: 'unaudited', jsonLdReady: false, jsonLdUnknown: true }),
      page({ id: 'missing', jsonLdReady: false }),
    ],
  })

  const byId = Object.fromEntries(snapshot.pages.map((entry) => [entry.id, entry]))
  assert.equal(byId.unaudited.citation.unverified, true)
  assert.deepEqual(byId.unaudited.citation.gaps, ['JSON-LD 未审计'])
  assert.equal(byId.missing.citation.unverified, false)
  assert.equal(snapshot.totals.unverified, 1)
  assert.equal(snapshot.totals.blindspots, 1)
  assert.deepEqual(snapshot.blindspotList.map((entry) => entry.id), ['missing'])
})
