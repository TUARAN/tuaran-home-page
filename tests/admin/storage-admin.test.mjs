import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { attachPublicUrls, listR2Objects, R2_BUCKET_CATALOG, snapshotR2 } from '../../lib/admin/r2Buckets.js'
import {
  loadSupabaseSnapshot,
  loadSupabaseTable,
  parseContentRange,
  parseSupabaseOpenApi,
  previewCell,
} from '../../lib/admin/supabaseTables.js'

test('r2 snapshot reports each configured binding without calling the bucket', () => {
  const snapshot = snapshotR2({ MEDIA: { list() {} }, R2_PUBLIC_BASE: 'https://media.example/' })
  assert.equal(snapshot.buckets.length, 5)
  assert.equal(snapshot.buckets.find((bucket) => bucket.binding === 'MEDIA').status, 'bound')
  assert.equal(snapshot.buckets.find((bucket) => bucket.binding === 'PRIVATE_DOCUMENTS').status, 'unbound')
  assert.equal(snapshot.publicBase, 'https://media.example')
  assert.equal(R2_BUCKET_CATALOG.filter((entry) => entry.access === 'public').length, 1)
})

test('r2 object list keeps key, size and time, and drops the body', async () => {
  const page = await listR2Objects({
    async list(options) {
      assert.equal(options.prefix, 'downloads/')
      return {
        truncated: false,
        objects: [{ key: 'downloads/a.png', size: 12, uploaded: new Date('2026-01-02T00:00:00.000Z'), body: 'secret-bytes' }],
      }
    },
  }, { prefix: 'downloads/' })
  assert.deepEqual(page.objects, [{ key: 'downloads/a.png', size: 12, uploaded: '2026-01-02T00:00:00.000Z' }])
  const entry = R2_BUCKET_CATALOG.find((item) => item.binding === 'PRIVATE_DOCUMENTS')
  assert.equal(attachPublicUrls(entry, 'https://media.example', page.objects)[0].url, undefined)
})

test('supabase openapi lists tables and sample rows hide secrets', async () => {
  const tables = parseSupabaseOpenApi({
    paths: { '/': {}, '/profiles': {}, '/rpc/delete_user': {} },
    definitions: { profiles: { properties: { id: { type: 'string' }, note: { type: 'string' } } } },
  })
  assert.deepEqual(tables, [{ name: 'profiles', columns: [{ name: 'id', type: 'string' }, { name: 'note', type: 'string' }] }])
  assert.equal(previewCell('password_hash', 'abc'), '已隐藏')
  assert.equal(parseContentRange('0-7/42'), 42)

  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  }
  const calls = []
  const fetcher = async (url, options) => {
    calls.push(url)
    if (String(url).endsWith('/auth/v1/health')) {
      assert.equal(options.headers.apikey, 'sb_publishable_test')
      return { ok: true, status: 200 }
    }
    assert.equal(options.headers.apikey, 'sb_secret_test')
    if (String(url).includes('/auth/v1/admin/users')) {
      return { ok: true, status: 200, async text() { return JSON.stringify({ users: [{ id: 'u1', email: 'a@example.com', created_at: '2026-01-01T00:00:00.000Z' }] }) } }
    }
    if (String(url).endsWith('/rest/v1/')) {
      return { ok: true, status: 200, async text() { return JSON.stringify({ paths: { '/profiles': {} }, definitions: { profiles: { properties: { id: { type: 'string' } } } } }) } }
    }
    return {
      ok: true,
      status: 200,
      headers: { get: (name) => (name === 'content-range' ? '0-0/3' : null) },
      async text() { return JSON.stringify([{ id: '1', password_hash: 'hidden-me', note: 'ok' }]) },
    }
  }
  const snapshot = await loadSupabaseSnapshot(env, fetcher)
  assert.equal(snapshot.health.status, 'healthy')
  assert.equal(snapshot.tables[0].name, 'profiles')
  assert.equal(snapshot.authUsers.users[0].email, 'a@example.com')
  const detail = await loadSupabaseTable(env, 'profiles', fetcher)
  assert.equal(detail.count, 3)
  assert.equal(detail.rows[0].password_hash, '已隐藏')
  assert.equal(detail.rows[0].note, 'ok')
  assert.equal(calls.some((url) => url.includes('sb_secret_test')), false)
})

test('supabase snapshot stays on auth health when the secret key is absent', async () => {
  const snapshot = await loadSupabaseSnapshot({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  }, async () => ({ ok: true, status: 200 }))
  assert.equal(snapshot.tablesStatus, 'secret_missing')
  assert.deepEqual(snapshot.tables, [])
})

test('storage admin routes stay owner-only and do not download r2 bodies', async () => {
  const r2 = await readFile(new URL('../../app/api/admin/r2/route.js', import.meta.url), 'utf8')
  const supabase = await readFile(new URL('../../app/api/admin/supabase/route.js', import.meta.url), 'utf8')
  for (const source of [r2, supabase]) assert.match(source, /getOwnerOrReject/)
  assert.doesNotMatch(r2, /bucket\.get\(|getR2\(/)
  assert.match(supabase, /loadSupabaseSnapshot/)
})
