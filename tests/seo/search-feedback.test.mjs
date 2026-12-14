import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  buildReviewTasks,
  classifySearchUrl,
  findLowCtrPages,
  normalizeImport,
  parseBingIssues,
  parseBingPages,
  planTaskWrites,
  searchWindow,
  setRichPagePaths,
} from '../../lib/seo/searchFeedback.mjs'
import { pullSearchFeedback, signServiceAccountJwt } from '../../lib/seo/searchFeedbackSync.mjs'
import { saveSourceSnapshot, setTaskStatus } from '../../lib/seo/searchFeedbackStore.js'

const root = new URL('../../', import.meta.url)
const NOW = Date.parse('2026-12-13T16:00:00Z')

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function statement(sql, values = [], rows = []) {
  return {
    sql,
    values,
    bind(...next) { return statement(sql, next, rows) },
    async all() { return { results: rows } },
    async run() { return { meta: { changes: values[2] === 'missing' ? 0 : 1 } } },
  }
}

test('search window ends two Pacific days ago and covers 28 days', () => {
  assert.deepEqual(searchWindow(new Date(NOW)), { startDate: '2026-11-14', endDate: '2026-12-11' })
})

test('page type follows the public site path', () => {
  setRichPagePaths(['/claude-relay-market'])
  assert.equal(classifySearchUrl('https://2aran.com/claude-relay-market'), 'rich-page')
  assert.equal(classifySearchUrl('https://2aran.com/articles/research/topics/a'), 'research')
  assert.equal(classifySearchUrl('https://2aran.com/articles/a'), 'article')
  assert.equal(classifySearchUrl('https://www.2aran.com/resources/x/'), 'resource')
  assert.equal(classifySearchUrl('https://admin.2aran.com/admin'), 'other')
  assert.equal(classifySearchUrl('https://evil.com/2aran.com'), 'other')
})

test('low CTR and index anomalies become review tasks, redirects do not', () => {
  const window = searchWindow(new Date(NOW))
  const pages = [
    { source: 'gsc', url: 'https://2aran.com/articles/low', pageType: 'article', clicks: 1, impressions: 80, ctr: 1 / 80, position: 12 },
    { source: 'gsc', url: 'https://2aran.com/articles/edge', pageType: 'article', clicks: 1, impressions: 50, ctr: 0.02, position: 4 },
    { source: 'gsc', url: 'https://2aran.com/articles/small', pageType: 'article', clicks: 0, impressions: 49, ctr: 0, position: 3 },
  ]
  assert.equal(findLowCtrPages(pages).length, 1)
  const issues = parseBingIssues({
    d: [
      { Url: 'https://2aran.com/articles/missing', HttpCode: 404, Issues: 4 },
      { Url: 'https://2aran.com/articles/old', HttpCode: 301, Issues: 1 },
    ],
  })
  const tasks = buildReviewTasks({ pages, issues, window })
  assert.deepEqual(tasks.map((task) => task.kind), ['low_ctr', 'index_anomaly'])
  assert.match(tasks[0].detail, /核对标题和首段/)
  assert.match(tasks[1].detail, /确认后再改索引策略/)
  assert.equal(tasks.some((task) => task.url.endsWith('/articles/old')), false)
})

test('Bing weekly rows inside the window are summed by URL', () => {
  const window = searchWindow(new Date(NOW))
  const inside = Date.parse(`${window.startDate}T20:00:00Z`)
  const outside = Date.parse('2026-01-01T20:00:00Z')
  const pages = parseBingPages({
    d: [
      { Query: 'https://2aran.com/resources/a', Clicks: 1, Impressions: 40, AvgImpressionPosition: 10, Date: `/Date(${inside})/` },
      { Query: 'https://2aran.com/resources/a/', Clicks: 1, Impressions: 20, AvgImpressionPosition: 16, Date: `/Date(${inside + 86400000})/` },
      { Query: 'https://2aran.com/resources/old', Clicks: 9, Impressions: 90, AvgImpressionPosition: 2, Date: `/Date(${outside})/` },
    ],
  }, window)
  assert.equal(pages.length, 1)
  assert.equal(pages[0].impressions, 60)
  assert.equal(pages[0].clicks, 2)
  assert.equal(pages[0].pageType, 'resource')
  assert.ok(Math.abs(pages[0].position - 12) < 0.001)
})

test('import recomputes CTR and drops URLs outside the site', () => {
  const imported = normalizeImport({
    source: 'gsc',
    rows: [
      { url: 'https://2aran.com/articles/a?utm=1', clicks: 1, impressions: 80, ctr: 0.9, position: 8 },
      { url: 'https://example.com/a', clicks: 10, impressions: 10 },
    ],
  }, NOW)
  assert.equal(imported.pages.length, 1)
  assert.equal(imported.pages[0].url, 'https://2aran.com/articles/a')
  assert.equal(imported.pages[0].ctr, 1 / 80)
  assert.equal(normalizeImport({ source: 'gsc', rows: [] }, NOW).error, 'EMPTY_IMPORT')
})

test('reviewed tasks stay reviewed when the same suggestion appears again', () => {
  const incoming = [{ id: 'low_ctr:gsc:https://2aran.com/a', url: 'https://2aran.com/a', title: '新', detail: '新', metrics: {} }]
  const writes = planTaskWrites([
    { id: incoming[0].id, status: 'dismissed', createdAt: 1 },
    { id: 'low_ctr:gsc:https://2aran.com/b', status: 'pending', createdAt: 2 },
  ], [
    incoming[0],
    { id: 'low_ctr:gsc:https://2aran.com/b', url: 'https://2aran.com/b', title: '更新', detail: '更新', metrics: { clicks: 0 } },
  ], 9)
  assert.deepEqual(writes.map((write) => [write.id, write.op]), [
    ['low_ctr:gsc:https://2aran.com/b', 'update'],
  ])
})

test('failed sync does not delete stored pages', async () => {
  const batches = []
  const db = {
    prepare: (sql) => statement(sql),
    batch: async (statements) => { batches.push(statements) },
  }
  await saveSourceSnapshot(db, {
    source: 'bing',
    pages: [],
    issues: [],
    window: { startDate: '2026-11-14', endDate: '2026-12-11' },
    status: 'failed',
    error: 'BING_GetPageStats_FAILED 403',
    now: 5,
    taskWrites: [],
  })
  const sql = batches.flat().map((entry) => entry.sql).join('\n')
  assert.match(sql, /INSERT INTO search_feedback_syncs/)
  assert.doesNotMatch(sql, /DELETE FROM search_feedback_pages/)
})

test('review update only matches a pending task', async () => {
  let bound = []
  const db = {
    prepare: () => ({
      bind(...values) {
        bound = values
        return { async run() { return { meta: { changes: values[2] === 'gone' ? 0 : 1 } } } }
      },
    }),
  }
  assert.equal((await setTaskStatus(db, 'task-1', 'accepted', 8)).ok, true)
  assert.deepEqual(bound, ['accepted', 8, 'task-1'])
  assert.equal((await setTaskStatus(db, 'gone', 'dismissed', 8)).ok, false)
})

test('service account JWT verifies and live errors do not echo the Bing key', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' })
  const token = await signServiceAccountJwt({
    clientEmail: 'seo@example.iam.gserviceaccount.com',
    privateKey: pem,
  }, NOW)
  const [header, payload, signature] = token.split('.')
  assert.equal(JSON.parse(Buffer.from(header, 'base64url')).alg, 'RS256')
  const claims = JSON.parse(Buffer.from(payload, 'base64url'))
  assert.equal(claims.scope, 'https://www.googleapis.com/auth/webmasters.readonly')
  assert.equal(claims.aud, 'https://oauth2.googleapis.com/token')
  const key = await crypto.subtle.importKey(
    'spki',
    publicKey.export({ type: 'spki', format: 'der' }),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  assert.equal(await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    Buffer.from(signature, 'base64url'),
    new TextEncoder().encode(`${header}.${payload}`),
  ), true)

  const secret = 'bing-secret-should-stay-out'
  const results = await pullSearchFeedback({
    env: {
      GOOGLE_SEARCH_CONSOLE_CREDENTIALS: JSON.stringify({ client_email: 'seo@example.iam.gserviceaccount.com', private_key: pem }),
      BING_WEBMASTER_API_KEY: secret,
    },
    now: NOW,
    fetchImpl: async (url) => {
      const target = String(url)
      if (target.includes('oauth2.googleapis.com')) return jsonResponse({ access_token: 'tok' })
      if (target.includes('searchAnalytics/query')) {
        return jsonResponse({ rows: [{ keys: ['https://2aran.com/articles/low'], clicks: 1, impressions: 80, ctr: 0.2, position: 9 }] })
      }
      if (target.includes('GetPageStats')) return jsonResponse({ Message: 'denied' }, 403)
      throw new Error(`unexpected ${target.replace(secret, '[redacted]')}`)
    },
  })
  const gsc = results.find((result) => result.source === 'gsc')
  const bing = results.find((result) => result.source === 'bing')
  assert.equal(gsc.status, 'ok')
  assert.equal(gsc.pages[0].ctr, 1 / 80)
  assert.equal(bing.status, 'failed')
  assert.doesNotMatch(bing.error, /bing-secret/)
})

test('admin page reads search feedback through the edge route', async () => {
  async function readIfPresent(path) {
    const url = new URL(path, root)
    return existsSync(url) ? readFile(url, 'utf8') : null
  }
  const [section, route, migration, consolePage] = await Promise.all([
    readIfPresent('app/(admin)/admin/seo/SearchFeedbackSection.jsx'),
    readIfPresent('app/api/admin/seo/search-feedback/route.js'),
    readFile(new URL('migrations/0154_search_feedback.sql', root), 'utf8'),
    readIfPresent('app/(admin)/admin/seo/SeoManagementConsole.jsx'),
  ])
  assert.match(migration, /CREATE TABLE IF NOT EXISTS search_feedback_tasks/)
  if (section !== null) {
    assert.match(section, /\/api\/admin\/seo\/search-feedback/)
    assert.doesNotMatch(section, /getD1|getOptionalRequestContext/)
  }
  if (route !== null) {
    assert.match(route, /export const runtime = 'edge'/)
    assert.match(route, /getOwnerOrReject/)
    assert.match(route, /pullSearchFeedback/)
  }
  if (consolePage !== null) assert.match(consolePage, /<SearchFeedbackSection \/>/)
})
