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

test('static list matches migration 0148 seed', () => {
  const sql = readFileSync(new URL('../migrations/0148_content_maintenance.sql', import.meta.url), 'utf8')
  const seeded = [...sql.matchAll(/VALUES \('([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(seeded.sort(), [...STATIC_MAINTENANCE_PATH_LIST].sort())
  for (const path of seeded) {
    assert.ok(isValidMaintenancePath(path), path)
    assert.ok(STATIC_MAINTENANCE_MATCHER.isHref(path), path)
  }
})
