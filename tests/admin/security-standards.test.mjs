import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { ADMIN_NAV_GROUPS } from '../../lib/admin/adminRoutes.js'
import {
  SECURITY_STANDARDS,
  SECURITY_STANDARD_GROUPS,
  securityStandardsByGroup,
} from '../../lib/admin/securityStandards.js'

test('security standards data covers seven documents with summaries and source links', () => {
  assert.equal(SECURITY_STANDARDS.length, 7)
  assert.equal(new Set(SECURITY_STANDARDS.map((item) => item.id)).size, 7)
  assert.deepEqual(SECURITY_STANDARD_GROUPS.map((group) => group.id), ['cmcc', 'national'])

  for (const doc of SECURITY_STANDARDS) {
    assert.ok(doc.title, '每个文档要有标题')
    assert.ok(doc.summary && doc.summary.length >= 30, `${doc.title} 要有摘要`)
    assert.ok(Array.isArray(doc.points) && doc.points.length >= 2, `${doc.title} 要有要点`)
    assert.ok(Array.isArray(doc.links) && doc.links.length >= 1, `${doc.title} 要有原文链接`)
    for (const link of doc.links) {
      assert.match(link.url, /^https:\/\//, `${doc.title} 的原文链接必须是 https`)
      assert.ok(link.label, `${doc.title} 的原文链接要有标签`)
    }
    assert.ok(doc.versionNote, `${doc.title} 要说明版本或来源口径`)
    assert.ok(doc.status && doc.statusTone, `${doc.title} 要有版本状态与色标`)
  }

  const grouped = securityStandardsByGroup()
  assert.deepEqual(grouped.map((group) => group.items.length), [4, 3])
})

test('security standards book sits in the handbook workspace and the security board links to it', async () => {
  const books = ADMIN_NAV_GROUPS.flatMap((group) => group.items).find((item) => item.href === '/admin/books')
  const entry = (books?.sections || [])
    .flatMap((section) => section.items || [])
    .find((item) => item.href === '/admin/books/security-standards')
  assert.equal(entry?.label, '安全规范')

  const page = await readFile(
    new URL('../../app/(admin)/admin/books/security-standards/page.jsx', import.meta.url),
    'utf8'
  )
  assert.match(page, /<AdminBook/)
  assert.match(page, /<AdminBookChapter/)
  assert.match(page, /查看原文档/)

  const selfCheck = await readFile(
    new URL('../../app/(admin)/admin/security-self-check/page.jsx', import.meta.url),
    'utf8'
  )
  assert.match(selfCheck, /SecurityStandardsBlock/)
  assert.match(selfCheck, /\/admin\/books\/security-standards/)
  assert.match(selfCheck, /查看原文档|link\.label/)
})
