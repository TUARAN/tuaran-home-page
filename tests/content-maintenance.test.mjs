import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import {
  STATIC_MAINTENANCE_PATH_LIST,
  STATIC_MAINTENANCE_MATCHER,
  createMaintenanceMatcher,
  isMaintenanceRowActive,
  isValidMaintenancePath,
  normalizeMaintenancePath,
} from '../lib/content/maintenanceContent.js'
import { titleForMaintenancePath } from '../lib/content/maintenanceDisplay.js'
import {
  MAINTENANCE_BATCH_LIMIT,
  applyVisibleSelection,
  collectMaintenancePathInputs,
  parseMaintenanceNote,
  parseMaintenanceRestoreAt,
  pruneSelectedPaths,
  resolveMaintenancePaths,
  toggleSelectedPath,
  visibleSelectionState,
} from '../lib/content/maintenanceBatch.js'

test('normalizeMaintenancePath strips query, hash and trailing slash', () => {
  assert.equal(normalizeMaintenancePath('/a/b/?x=1#top'), '/a/b')
  assert.equal(normalizeMaintenancePath('/'), '/')
  assert.equal(normalizeMaintenancePath('a/b'), '')
  assert.equal(normalizeMaintenancePath(null), '')
})

test('isValidMaintenancePath only accepts plain on-site paths', () => {
  assert.ok(isValidMaintenancePath('/articles/research/topics/foo-bar'))
  assert.ok(!isValidMaintenancePath('/'))
  assert.ok(!isValidMaintenancePath('//evil.com'))
  assert.ok(!isValidMaintenancePath('/a/../b'))
  assert.ok(!isValidMaintenancePath('/A'))
  assert.ok(!isValidMaintenancePath(`/${'a'.repeat(200)}`))
})

test('matcher covers href, research key and (category, slug)', () => {
  const m = createMaintenanceMatcher(['/articles/research/topics/foo', '/products/bar'])
  assert.ok(m.isHref('/articles/research/topics/foo?from=rss'))
  assert.ok(m.isHref('/products/bar/'))
  assert.ok(m.isResearch('topics', 'foo'))
  assert.ok(m.isResearchKey('topics/foo'))
  assert.ok(!m.isResearchKey('topics/other'))
  assert.ok(!m.isHref('/products/bar-2'))
})

test('rows expire at restore_at', () => {
  const now = 1_000_000
  assert.ok(isMaintenanceRowActive({ restore_at: null }, now))
  assert.ok(isMaintenanceRowActive({ restore_at: now + 1 }, now))
  assert.ok(!isMaintenanceRowActive({ restore_at: now }, now))
  assert.ok(!isMaintenanceRowActive({ restore_at: now - 1 }, now))
  assert.ok(!isMaintenanceRowActive(null, now))
})

test('titleForMaintenancePath resolves research catalog and product pages', () => {
  const titles = new Map()
  assert.match(
    titleForMaintenancePath('/articles/research/topics/workbuddy-sms-rcs-channel', titles),
    /WorkBuddy/
  )
  assert.equal(titleForMaintenancePath('/products/new-message-phone', titles), '新消息手机｜硬件平台原生消息应用')
  titles.set('/articles/research/topics/cpaas-industry-evolution', '来自 D1 的标题')
  assert.equal(
    titleForMaintenancePath('/articles/research/topics/cpaas-industry-evolution', titles),
    '来自 D1 的标题'
  )
})

test('batch paths accept urls, dedupe, and reject the batch past the limit', () => {
  const resolved = resolveMaintenancePaths(collectMaintenancePathInputs({
    path: 'https://2aran.com/articles/research/topics/foo?x=1#y\n/articles/research/topics/foo/',
    paths: ['/articles/research/companies/montnets', '//evil.com', 1, null, '   '],
  }))
  assert.deepEqual(resolved.paths, [
    '/articles/research/topics/foo',
    '/articles/research/companies/montnets',
  ])
  assert.equal(resolved.rejected.length, 1)
  assert.equal(resolved.rejected[0].input, '//evil.com')

  const withinLimit = resolveMaintenancePaths(Array.from({ length: MAINTENANCE_BATCH_LIMIT }, (_, i) => `/p${i}`))
  assert.equal(withinLimit.paths.length, MAINTENANCE_BATCH_LIMIT)
  const overLimit = resolveMaintenancePaths(Array.from({ length: MAINTENANCE_BATCH_LIMIT + 1 }, (_, i) => `/p${i}`))
  assert.equal(overLimit.error, 'TOO_MANY')
  assert.deepEqual(overLimit.paths, [])

  const duplicated = resolveMaintenancePaths(Array.from({ length: MAINTENANCE_BATCH_LIMIT + 5 }, () => '/p0'))
  assert.deepEqual(duplicated.paths, ['/p0'])
})

test('restore time and note stay compatible with a single takedown', () => {
  const now = 1_000_000
  assert.deepEqual(parseMaintenanceRestoreAt('', now), { value: null })
  assert.deepEqual(parseMaintenanceRestoreAt(null, now), { value: null })
  assert.equal(parseMaintenanceRestoreAt(now + 5_000.9, now).value, now + 5_000)
  assert.match(parseMaintenanceRestoreAt(now, now).error, /晚于当前时间/)
  assert.match(parseMaintenanceRestoreAt('not-a-date', now).error, /格式不对/)
  assert.equal(parseMaintenanceNote('  备注  '), '备注')
  assert.equal(parseMaintenanceNote('a'.repeat(220)).length, 200)
  assert.equal(parseMaintenanceNote(null), '')
})

test('list selection toggles, selects visible rows, and drops removed paths', () => {
  const visible = ['/a', '/b']
  let selected = toggleSelectedPath(new Set(), '/a')
  selected = applyVisibleSelection(selected, visible, true)
  assert.deepEqual(visibleSelectionState(selected, visible), {
    all: true,
    some: false,
    selectedCount: 2,
    visibleCount: 2,
  })
  selected = toggleSelectedPath(selected, '/b')
  assert.equal(visibleSelectionState(selected, visible).some, true)
  const pruned = pruneSelectedPaths(selected, ['/a'])
  assert.deepEqual([...pruned], ['/a'])
  assert.equal(pruneSelectedPaths(pruned, ['/a']), pruned)
})

test('static list matches maintenance migration seeds', () => {
  const sql = [
    readFileSync(new URL('../migrations/0148_content_maintenance.sql', import.meta.url), 'utf8'),
    readFileSync(new URL('../migrations/0165_content_maintenance_ccporg.sql', import.meta.url), 'utf8'),
  ].join('\n')
  const seeded = [...sql.matchAll(/VALUES \('([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(seeded.sort(), [...STATIC_MAINTENANCE_PATH_LIST].sort())
  for (const path of seeded) {
    assert.ok(isValidMaintenancePath(path), path)
    assert.ok(STATIC_MAINTENANCE_MATCHER.isHref(path), path)
  }
})
