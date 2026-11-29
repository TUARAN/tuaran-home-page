import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { parseContentWeeklyDays } from '../../lib/admin/contentWeeklyDays.mjs'

test('parseContentWeeklyDays honors today and cumulative ranges', () => {
  assert.equal(parseContentWeeklyDays('1'), 1)
  assert.equal(parseContentWeeklyDays('7'), 7)
  assert.equal(parseContentWeeklyDays('all'), 'all')
  assert.equal(parseContentWeeklyDays(null), 7)
  assert.equal(parseContentWeeklyDays('invalid'), 7)
})

test('content weekly page passes initialDays from searchParams', async () => {
  const [page, verifierSource] = await Promise.all([
    readFile(new URL('../../app/(admin)/admin/content-weekly/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../scripts/verify-admin-pages-build.cjs', import.meta.url), 'utf8'),
  ])
  assert.match(page, /parseContentWeeklyDays/)
  assert.match(page, /initialDays=\{initialDays\}/)
  assert.match(page, /export const runtime = 'edge'/)
  assert.match(verifierSource, /ALLOWED_DYNAMIC_ADMIN_PAGES[\s\S]*['"]\/admin\/content-weekly['"]/)
})