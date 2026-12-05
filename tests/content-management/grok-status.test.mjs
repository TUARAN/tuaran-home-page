import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  FALLBACK_SNAPSHOT,
  buildMonthGrid,
  calendarDateForEvent,
  deriveOverallStatus,
  eventKind,
  homeCardModel,
  homeStripHeadline,
  homeStripSubline,
  isXaiGrokComponent,
  mergeGrokStatusSnapshots,
  monthStats,
  parseGrokStatusFeed,
  parseGrokStatusPayload,
  pickFeaturedEvent,
} from '../../lib/ai/grokStatus.js'
import { ENGINEERING_WORKS } from '../../lib/site/engineeringWorks.js'
import { TOOL_ITEMS } from '../../lib/site/toolItems.js'

const FIXTURE_XML = await readFile(new URL('../fixtures/grok-status-feed.xml', import.meta.url), 'utf8')

test('xAI Grok component filter keeps API, grok.com and Grok Bot surfaces', () => {
  assert.equal(isXaiGrokComponent('Grok API: Chat (Global, api.x.ai)'), true)
  assert.equal(isXaiGrokComponent('Grok: grok.com'), true)
  assert.equal(isXaiGrokComponent('Grok Bot: Imagine'), true)
  assert.equal(isXaiGrokComponent('Grok Build: Cloud Agents'), false)
  assert.equal(isXaiGrokComponent('Origin'), false)
})

test('RSS parser merges multi-component incidents and buckets dates in Beijing time', () => {
  const parsed = parseGrokStatusFeed(FIXTURE_XML)
  assert.equal(parsed.events.length, 2)
  const outage = parsed.events.find((event) => event.id === 'ps_demo123')
  assert.ok(outage)
  assert.equal(calendarDateForEvent(outage), '2026-12-05')
  assert.equal(outage.components.length, 2)
  assert.equal(eventKind(outage), 'recovery')
  assert.equal(monthStats(parsed.events, '2026-12').recovery, 2)
})

test('fallback snapshot records the verified API model outage window', () => {
  const featured = pickFeaturedEvent(FALLBACK_SNAPSHOT.events)
  assert.equal(featured.id, 'ps_28040341f6ffcd7c')
  assert.equal(calendarDateForEvent(featured), '2026-12-05')
  const card = homeCardModel(FALLBACK_SNAPSHOT, '2026-12-05')
  assert.equal(card.date, '2026-12-05')
  assert.match(card.scheduleLabel, /05:52/)
  assert.equal(deriveOverallStatus(FALLBACK_SNAPSHOT.events), 'operational')
})

test('month grid starts on Monday', () => {
  const cells = buildMonthGrid('2026-12')
  assert.equal(cells[0].date, '2026-11-30')
  assert.equal(cells.find((cell) => cell.date === '2026-12-01')?.inMonth, true)
})

test('home strip copy prefers schedule window and overall status when idle', () => {
  const model = homeCardModel(FALLBACK_SNAPSHOT, '2026-12-05')
  assert.equal(homeStripHeadline(model, '2026-12-05'), '今天')
  assert.match(homeStripSubline(model), /05:52/)
  const idle = homeCardModel({ ...FALLBACK_SNAPSHOT, events: [] , overallStatus: 'operational' }, '2026-12-05')
  assert.match(homeStripSubline(idle), /无 xAI Grok 公开故障/)
})

test('parser drops malformed payloads', () => {
  assert.equal(parseGrokStatusPayload({ schemaVersion: 2, events: [] }), null)
  const parsed = parseGrokStatusPayload(FALLBACK_SNAPSHOT)
  assert.equal(parsed.events.length, FALLBACK_SNAPSHOT.events.length)
})

test('recent feed overlay keeps cached history without shrinking it', () => {
  const base = parseGrokStatusFeed(FIXTURE_XML)
  const update = parseGrokStatusPayload({
    schemaVersion: 1,
    checkedAt: '2026-12-05T12:00:00.000+08:00',
    overallStatus: 'operational',
    events: [
      ...base.events,
      {
        id: 'ps_new777',
        severity: 'degraded',
        phase: 'resolved',
        active: false,
        title: 'Grok Bot latency',
        components: ['Grok Bot'],
        startedAt: '2026-12-05T09:00:00.000+08:00',
        resolvedAt: '2026-12-05T09:20:00.000+08:00',
        updatedAt: '2026-12-05T09:20:00.000+08:00',
        schedule: null,
        updates: [],
        sources: [{ component: 'Grok Bot', url: 'https://status.x.ai/grok-bot/ps_new777' }],
        url: 'https://status.x.ai/grok-bot/ps_new777',
      },
    ],
  })
  const merged = mergeGrokStatusSnapshots(base, update)
  assert.equal(merged.events.length, base.events.length + 1)
})

test('routes, homepage card, and API follow the Codex monitor pattern without replacing it', async () => {
  const work = ENGINEERING_WORKS.find((item) => item.id === 'grok-status')
  assert.equal(work.href, '/grok-status')
  assert.equal(work.primaryDirectory, 'tools')
  const tool = TOOL_ITEMS.find((item) => item.id === 'grok-status')
  assert.equal(tool.type, 'analysis')

  const [page, client, home, api, seo, codexHome, codexApi] = await Promise.all([
    readFile(new URL('../../app/(site)/grok-status/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/grok-status/GrokStatusClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/api/grok-status/route.js', import.meta.url), 'utf8'),
    readFile(new URL('../../lib/site/richPageSeo.js', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/api/codex-resets/route.js', import.meta.url), 'utf8'),
  ])

  assert.match(page, /createRichPageMetadata\('grok-status'\)/)
  assert.match(client, /\/api\/grok-status/)
  assert.match(client, /grok-status-page/)
  assert.match(client, /不猜测下一次故障/)
  assert.match(seo, /status\.x\.ai/)
  assert.match(home, /<HomeGrokStatusCard/)
  assert.match(home, /<HomeCodexResetCard[\s\S]{0,400}<HomeGrokStatusCard/)
  assert.doesNotMatch(codexHome, /<HomeGrokStatusCard[\s\S]{0,80}<HomeCodexResetCard/)
  assert.match(api, /XAI_STATUS_FEED_URL/)
  assert.match(api, /source: 'fallback'/)
  assert.match(codexApi, /AIHOT_CODEX_RESETS_URL/)
})