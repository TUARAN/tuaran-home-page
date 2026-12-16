import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  SITE_HONORS,
  getSiteHonorProvider,
  listSiteHonorsSorted,
} from '../../lib/site/siteHonors.js'

test('site honors registry keeps required fields for the wall', async () => {
  assert.ok(SITE_HONORS.length >= 1)
  for (const honor of SITE_HONORS) {
    assert.match(honor.id, /^[a-z0-9-]+$/)
    assert.match(honor.date, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(honor.title)
    assert.ok(honor.summary)
    assert.ok(getSiteHonorProvider(honor.providerId))
    if (honor.image) {
      assert.ok(honor.image.startsWith('/images/honors/'))
      assert.ok(honor.imageWidth > 0 && honor.imageHeight > 0)
      await access(new URL(`../../public${honor.image}`, import.meta.url))
    }
  }
  const sorted = listSiteHonorsSorted()
  assert.equal(sorted[0].id, 'google-search-clicks-1k-2026-11-26')
  assert.equal(
    SITE_HONORS.some((honor) => /alibaba|pmp/i.test(honor.id)),
    false,
  )
})

test('honors page is linked from about navigation and footer', async () => {
  const source = await readFile(new URL('../../lib/site/siteNav.js', import.meta.url), 'utf8')
  assert.match(source, /href: '\/honors'/)
  assert.match(source, /p\?\.startsWith\('\/honors'\)/)
})