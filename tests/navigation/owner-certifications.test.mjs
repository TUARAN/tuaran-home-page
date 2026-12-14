import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import test from 'node:test'

import { OWNER_CERTIFICATIONS, listOwnerCertificationsSorted, ownerCertificationFrame } from '../../lib/site/ownerCertifications.js'
import { SITE_HONORS } from '../../lib/site/siteHonors.js'
import { resumeCertifications } from '../../lib/site/resume.js'

test('owner certifications stay on the about page and off the site honor wall', async () => {
  assert.equal(OWNER_CERTIFICATIONS.length, 3)
  const sorted = listOwnerCertificationsSorted()
  assert.deepEqual(sorted.map((item) => item.date), ['2026-12-13', '2025-03-15', '2023-03-02'])
  for (const item of OWNER_CERTIFICATIONS) {
    assert.match(item.href, /^\/about#/)
    assert.ok(item.image.startsWith('/certifications/'))
    await access(new URL(`../../public${item.image}`, import.meta.url))
    assert.equal(SITE_HONORS.some((honor) => honor.id === item.id), false)
  }
  assert.deepEqual(
    resumeCertifications.map((item) => item.href),
    OWNER_CERTIFICATIONS.map((item) => item.href),
  )
  const about = await readFile(new URL('../../app/(site)/about/page.jsx', import.meta.url), 'utf8')
  assert.match(about, /<OwnerCertifications \/>/)
  const frame = ownerCertificationFrame()
  assert.deepEqual(frame, { width: 1024, height: 791 })
  const view = await readFile(new URL('../../app/(site)/about/OwnerCertifications.jsx', import.meta.url), 'utf8')
  assert.match(view, /ownerCertificationFrame/)
  assert.match(view, /aspectRatio/)
  assert.match(view, /object-contain/)
})
