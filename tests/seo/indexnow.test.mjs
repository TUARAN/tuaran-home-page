import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  INDEXNOW_KEY,
  INDEXNOW_KEY_LOCATION,
  buildIndexNowPayload,
  chunk,
  isIndexNowAccepted,
  isIndexNowRetryable,
  normalizeIndexNowUrl,
  parseSitemapEntries,
  selectChangedEntries,
} from '../../lib/seo/indexNow.mjs'
import { normalizeIndexNowRun, recordIndexNowRun } from '../../lib/seo/indexNowStore.js'

const root = new URL('../../', import.meta.url)

test('key file is served from the site root and matches the configured key', async () => {
  const content = await readFile(new URL(`public/${INDEXNOW_KEY}.txt`, root), 'utf8')
  assert.equal(content.trim(), INDEXNOW_KEY)
  assert.match(INDEXNOW_KEY, /^[a-f0-9]{32}$/)
  assert.equal(INDEXNOW_KEY_LOCATION, `https://2aran.com/${INDEXNOW_KEY}.txt`)
})

test('normalizeIndexNowUrl keeps only https URLs on 2aran.com', () => {
  assert.equal(normalizeIndexNowUrl('https://2aran.com/'), 'https://2aran.com')
  assert.equal(normalizeIndexNowUrl('https://2aran.com'), 'https://2aran.com')
  assert.equal(normalizeIndexNowUrl('https://2aran.com/articles/a#top'), 'https://2aran.com/articles/a')
  assert.equal(normalizeIndexNowUrl('http://2aran.com/articles/a'), '')
  assert.equal(normalizeIndexNowUrl('https://admin.2aran.com/admin'), '')
  assert.equal(normalizeIndexNowUrl('https://evil.com/2aran.com'), '')
  assert.equal(normalizeIndexNowUrl('not a url'), '')
})

test('parseSitemapEntries reads loc and lastmod, decodes entities and dedupes', () => {
  const xml = `<?xml version="1.0"?><urlset>
    <url><loc>https://2aran.com</loc></url>
    <url><loc>https://2aran.com/articles/a?x=1&amp;y=2</loc><lastmod>2026-12-01</lastmod></url>
    <url><loc>https://2aran.com/articles/a?x=1&amp;y=2</loc><lastmod>2026-12-02</lastmod></url>
    <url><loc>https://other.com/x</loc></url>
  </urlset>`
  assert.deepEqual(parseSitemapEntries(xml), [
    { url: 'https://2aran.com', lastmod: '' },
    { url: 'https://2aran.com/articles/a?x=1&y=2', lastmod: '2026-12-02' },
  ])
  assert.deepEqual(parseSitemapEntries(''), [])
})

test('selectChangedEntries pushes new URLs and lastmod changes only', () => {
  const entries = [
    { url: 'https://2aran.com/new', lastmod: '' },
    { url: 'https://2aran.com/static', lastmod: '' },
    { url: 'https://2aran.com/same', lastmod: '2026-12-01' },
    { url: 'https://2aran.com/updated', lastmod: '2026-12-10' },
  ]
  const state = new Map([
    ['https://2aran.com/static', ''],
    ['https://2aran.com/same', '2026-12-01'],
    ['https://2aran.com/updated', '2026-12-01'],
  ])
  assert.deepEqual(
    selectChangedEntries(entries, state).map((entry) => entry.url),
    ['https://2aran.com/new', 'https://2aran.com/updated'],
  )
})

test('payload and status helpers follow the IndexNow protocol', () => {
  assert.deepEqual(buildIndexNowPayload(['https://2aran.com/a']), {
    host: '2aran.com',
    key: INDEXNOW_KEY,
    keyLocation: INDEXNOW_KEY_LOCATION,
    urlList: ['https://2aran.com/a'],
  })
  assert.ok(isIndexNowAccepted(200))
  assert.ok(isIndexNowAccepted(202))
  assert.ok(!isIndexNowAccepted(403))
  for (const status of [0, 429, 500, 503]) assert.ok(isIndexNowRetryable(status), String(status))
  for (const status of [400, 403, 422]) assert.ok(!isIndexNowRetryable(status), String(status))
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]])
})

test('normalizeIndexNowRun validates input and keeps URL state only for submitted runs', () => {
  assert.deepEqual(normalizeIndexNowRun({ status: 'submitted' }), { error: 'MISSING_RUN_ID' })
  assert.deepEqual(normalizeIndexNowRun({ runId: 'r1', status: 'indexed' }), { error: 'INVALID_STATUS' })

  const submitted = [
    { url: 'https://2aran.com/a', lastmod: '2026-12-10' },
    { url: 'https://other.com/b', lastmod: '' },
  ]
  const ok = normalizeIndexNowRun({ runId: 'r1', status: 'submitted', submitted, httpStatus: 202, sampleUrls: ['https://2aran.com/a'] }, 1000)
  assert.deepEqual(ok.submitted, [{ url: 'https://2aran.com/a', lastmod: '2026-12-10' }])
  assert.equal(ok.run.submittedCount, 1)
  assert.equal(ok.run.httpStatus, 202)
  assert.equal(ok.run.createdAt, 1000)

  const failed = normalizeIndexNowRun({ runId: 'r2', status: 'failed', submitted, httpStatus: 403 })
  assert.deepEqual(failed.submitted, [])
  assert.equal(failed.run.submittedCount, 0)
})

test('recordIndexNowRun writes the run and upserts submitted URLs in batches', async () => {
  const batches = []
  const db = {
    prepare: (sql) => ({ sql, bind: (...values) => ({ sql, values }) }),
    batch: async (statements) => { batches.push(statements) },
  }
  const submitted = Array.from({ length: 150 }, (_, index) => ({ url: `https://2aran.com/p${index}`, lastmod: '' }))
  const normalized = normalizeIndexNowRun({ runId: 'r3', status: 'submitted', submitted }, 5)
  await recordIndexNowRun(db, normalized)
  assert.equal(batches.length, 2)
  assert.equal(batches.flat().length, 151)
  assert.match(batches[0][0].sql, /INSERT OR REPLACE INTO indexnow_runs/)
  assert.deepEqual(batches[0][1].values, ['https://2aran.com/p0', '', 5, 'r3'])
})

// 公开站构建会删掉 app/(admin)，后台站构建会删掉公开 API；各自只检查当前构建里还在的文件。
async function readIfPresent(path) {
  const url = new URL(path, root)
  return existsSync(url) ? readFile(url, 'utf8') : null
}

test('workflow, route and migration stay wired together', async () => {
  const [workflow, migration, route, consolePage, section, adminRoute] = await Promise.all([
    readFile(new URL('.github/workflows/indexnow.yml', root), 'utf8'),
    readFile(new URL('migrations/0153_indexnow.sql', root), 'utf8'),
    readIfPresent('app/api/automation/indexnow/route.js'),
    readIfPresent('app/(admin)/admin/seo/SeoManagementConsole.jsx'),
    readIfPresent('app/(admin)/admin/seo/IndexNowRunsSection.jsx'),
    readIfPresent('app/api/admin/indexnow/route.js'),
  ])
  assert.match(workflow, /Cloudflare Pages: tuaran/)
  assert.match(workflow, /head_branch == 'main'/)
  assert.match(workflow, /scripts\/indexnow-submit\.mjs/)
  assert.match(migration, /CREATE TABLE IF NOT EXISTS indexnow_url_state/)
  assert.match(migration, /CREATE TABLE IF NOT EXISTS indexnow_runs/)
  if (route !== null) {
    assert.match(route, /export const runtime = 'edge'/)
    assert.match(route, /x-automation-alert-secret/)
  }
  if (consolePage !== null) assert.match(consolePage, /<IndexNowRunsSection \/>/)
  if (section !== null) {
    assert.match(section, /\/api\/admin\/indexnow/)
    assert.doesNotMatch(section, /getD1|getOptionalRequestContext/)
  }
  if (adminRoute !== null) {
    assert.match(adminRoute, /export const runtime = 'edge'/)
    assert.match(adminRoute, /getOwnerOrReject/)
    assert.match(adminRoute, /listIndexNowRuns/)
  }
})
