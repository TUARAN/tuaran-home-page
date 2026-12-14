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
  assert.deepEqual(
    sorted.map((honor) => honor.id),
    [
      'alibaba-cloud-acp-llm-2026-12-13',
      'google-search-clicks-1k-2026-11-26',
      'pmp-2025-03-15',
      'alibaba-cloud-clouder-ecs-2023-03-02',
    ],
  )
})

test('honors page is linked from about navigation and footer', async () => {
  const source = await readFile(new URL('../../lib/site/siteNav.js', import.meta.url), 'utf8')
  assert.match(source, /href: '\/honors'/)
  assert.match(source, /p\?\.startsWith\('\/honors'\)/)
})