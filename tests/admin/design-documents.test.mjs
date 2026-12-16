import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

async function loadDesignDocuments() {
  const source = await readFile(new URL('../../app/(admin)/admin/books/design/designDocuments.js', import.meta.url), 'utf8')
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
}

const pageSource = await readFile(new URL('../../app/(admin)/admin/books/design/page.jsx', import.meta.url), 'utf8')
const seoRoadmapSource = await readFile(new URL('../../app/(admin)/admin/seo/SeoGrowthRoadmap.jsx', import.meta.url), 'utf8')
const collapsibleSource = await readFile(new URL('../../app/(admin)/components/ui/CollapsibleSection.jsx', import.meta.url), 'utf8')
const auditSource = await readFile(new URL('../../docs/context/ui-ux-audit-roadmap.md', import.meta.url), 'utf8')

test('all design documents render directly without an outer collapsible layer', () => {
  assert.doesNotMatch(pageSource, /isCollapsedDesignDocument/)
  assert.doesNotMatch(pageSource, /kind: 'audit'/)
  assert.match(pageSource, /<AdminBookChapter/)
  assert.match(pageSource, /label: document\.title/)
  assert.match(pageSource, /<BookSection/)
  assert.match(pageSource, /showProgress: true/)
  assert.match(pageSource, /<StatusPill tone="info" size="sm">/)
})

test('UI audit checklist progress is counted from markdown checkboxes', async () => {
  const { countAuditTasks } = await loadDesignDocuments()
  assert.deepEqual(countAuditTasks(auditSource), { completed: 0, total: 10 })
  assert.deepEqual(
    countAuditTasks('- [x] UI-01：done\n- [ ] UI-02：todo\n- [X] SEO-03：also'),
    { completed: 2, total: 3 },
  )
  assert.deepEqual(countAuditTasks(''), { completed: 0, total: 0 })
})

test('SEO growth roadmap renders directly without an outer collapsible layer', () => {
  assert.match(seoRoadmapSource, /<Section[\s\S]*title="SEO \/ GEO 审计与改造路线图"/)
  assert.doesNotMatch(seoRoadmapSource, /id="seo-growth-roadmap"/)
  assert.match(seoRoadmapSource, /<StatusPill tone="info" size="sm">/)
})

test('collapsible section stays closed unless a matching hash targets it', () => {
  assert.match(collapsibleSource, /'use client'/)
  assert.doesNotMatch(collapsibleSource, /\sopen=\{/)
  assert.match(collapsibleSource, /window\.location\.hash === target/)
  assert.match(collapsibleSource, /hashchange/)
  assert.match(collapsibleSource, /openFromSamePageLink/)
  assert.match(collapsibleSource, /展开/)
})

test('design handbook sections use book sections instead of stacked bordered cards', () => {
  assert.doesNotMatch(pageSource, /<CollapsibleSection/)
  assert.doesNotMatch(pageSource, /admin-document-sections/)
  assert.match(pageSource, /<BookSection/)
  assert.match(seoRoadmapSource, /variant="nested"/)
  assert.match(collapsibleSource, /variant = 'card'/)
  assert.match(collapsibleSource, /variant === 'nested'/)
  assert.match(collapsibleSource, /border-b border-\[var\(--admin-line-soft\)\] last:border-b-0/)
  assert.match(collapsibleSource, /admin-section__title m-0/)
})

test('nested document subsections stay closed and do not inherit the outer open label', () => {
  assert.doesNotMatch(pageSource, /variant="nested"[\s\S]{0,160}defaultOpen/)
  assert.doesNotMatch(seoRoadmapSource, /variant="nested"[\s\S]{0,160}defaultOpen/)
  assert.match(collapsibleSource, /admin-collapsible__closed/)
  assert.match(collapsibleSource, /admin-collapsible__open/)
  assert.doesNotMatch(collapsibleSource, /group-open\/collapsible-section/)
})
