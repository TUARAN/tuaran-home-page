import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { WORK_BRIEFING_A_LIST } from '../../app/(admin)/admin/work-briefing/aList.js'
import { WORK_BRIEFING_DOCUMENTS } from '../../app/(admin)/admin/work-briefing/documents.js'
import {
  NAS_BRIEFING_ROOT,
  WORK_BRIEFING_CATEGORIES,
  WORK_BRIEFING_RECORDS,
  WORK_BRIEFING_TITLE,
  workBriefingReadableRecords,
  workBriefingTimeline,
} from '../../lib/admin/workBriefingCatalog.js'
import { WORK_BRIEFING_REPORT_HTML } from '../../app/(admin)/admin/work-briefing/reportHtml.js'

test('工作述职按续签、季度年度、周报分类，考核材料不入目录', () => {
  assert.equal(WORK_BRIEFING_TITLE, '工作汇报')
  assert.deepEqual(WORK_BRIEFING_CATEGORIES.map((item) => item.id), ['renewal', 'period', 'weekly'])
  assert.equal(WORK_BRIEFING_RECORDS.some((item) => item.category === 'assessment' || item.title.includes('考核材料')), false)
  const aList = WORK_BRIEFING_RECORDS.find((item) => item.id === 'period-a-list')
  assert.equal(aList.kind, 'table')
  assert.equal(aList.category, 'period')
  assert.equal(WORK_BRIEFING_A_LIST.rows.length, 337)
  assert.deepEqual(WORK_BRIEFING_A_LIST.columns.map((item) => item.key), ['index', 'name', 'employeeId', 'grade', 'department'])
  for (const category of WORK_BRIEFING_CATEGORIES) {
    assert.ok(WORK_BRIEFING_RECORDS.some((item) => item.category === category.id))
  }

  const htmlRecords = WORK_BRIEFING_RECORDS.filter((item) => item.kind === 'html')
  assert.ok(htmlRecords.length >= 8)
  for (const record of htmlRecords) {
    const html = WORK_BRIEFING_REPORT_HTML[record.id]
    assert.equal(typeof html, 'string')
    assert.match(html, /<html/i)
    assert.equal(record.location, '后台页内')
  }
  assert.deepEqual(
    Object.keys(WORK_BRIEFING_REPORT_HTML).sort(),
    htmlRecords.map((item) => item.id).sort(),
  )

  for (const record of WORK_BRIEFING_RECORDS.filter((item) => item.kind === 'archive')) {
    assert.ok(record.location.startsWith(NAS_BRIEFING_ROOT))
    assert.doesNotMatch(record.location, /^https?:/)
  }
  assert.ok(WORK_BRIEFING_RECORDS.some((item) => item.kind === 'rehearsal'))
})

test('标题里的八位日期写入排序，不再标成未标日期', () => {
  const plan = WORK_BRIEFING_DOCUMENTS.find((item) => item.title.endsWith('_20211027'))
  assert.equal(plan.period, '2021-10-27')
  assert.equal(plan.sortKey, '2021-10-27')
})

test('工作述职材料可以按正文检索并在页内阅读', async () => {
  const salary = WORK_BRIEFING_DOCUMENTS.find((item) => item.title === '2024-调薪')
  const midYear = WORK_BRIEFING_DOCUMENTS.find((item) => item.title === '2024 年年中总结')
  assert.equal(salary.body.type, 'images')
  assert.ok(salary.body.pages[0].startsWith('data:image/'))
  assert.equal(midYear.body.type, 'slides')
  assert.match(midYear.body.slides.flat().join('\n'), /年中工作总结/)
  assert.equal(WORK_BRIEFING_DOCUMENTS.some((item) => item.source === '进度备忘'), false)
  assert.equal(WORK_BRIEFING_DOCUMENTS.some((item) => item.title === '24Q1-A'), false)

  const readable = workBriefingReadableRecords()
  assert.ok(readable.every((item) => item.kind === 'html' || item.kind === 'table' || item.kind === 'rehearsal'))
  assert.equal(readable.some((item) => Object.hasOwn(item, 'location')), false)
  assert.equal(readable.some((item) => item.id === 'quarter-2026-q4-text'), true)

  const bannedTitle = /防疫住址|佳佳发气实录|健康保险|融合花名册|入职员工名单|特别调薪员工名单/
  assert.equal(WORK_BRIEFING_DOCUMENTS.some((item) => bannedTitle.test(item.title)), false)
  const pathHit = WORK_BRIEFING_DOCUMENTS.find((item) => {
    const raw = JSON.stringify(item.body)
    return raw.includes('/Users/') || raw.includes('/home/Tar')
  })
  assert.equal(pathHit, undefined)

  const hub = await readFile(new URL('../../app/(admin)/admin/contract-renewal/WorkBriefingHub.jsx', import.meta.url), 'utf8')
  const page = await readFile(new URL('../../app/(admin)/admin/contract-renewal/page.jsx', import.meta.url), 'utf8')
  assert.match(hub, /搜索标题或正文/)
  assert.match(hub, /WORK_BRIEFING_DOCUMENTS/)
  assert.match(hub, /\/api\/admin\/work-briefing\/memos/)
  assert.match(hub, /材料分类/)
  assert.match(hub, /isBriefingCatalogTitle/)
  assert.match(hub, /filter\(\(item\) => item\.groupId\)/)
  assert.match(hub, /role="dialog"/)
  assert.match(hub, /点开后在弹窗里阅读/)
  assert.match(hub, /可以留密码，也可以不设/)
  assert.match(hub, /attachLegacyShareContent/)
  assert.match(hub, /legacyContent/)
  assert.match(hub, /renderMarkdown/)
  assert.match(hub, /WritingBody/)
  assert.doesNotMatch(hub, /文档分享|密码分享|PDF 文件/)
  assert.doesNotMatch(hub, /lg:grid-cols-\[minmax\(260px,340px\)_minmax\(0,1fr\)\]/)
  assert.doesNotMatch(hub, /从左侧选择一份材料/)
  assert.doesNotMatch(hub, /从上面选择一份材料/)
  assert.doesNotMatch(hub, /原件在本机|原件在 NAS|\/Users\/|\/home\/Tar|workBriefingLocalArchive/)
  assert.doesNotMatch(page, /本机|NAS/)
})

test('2026 年四季度总结按本人成稿收录', () => {
  const record = WORK_BRIEFING_RECORDS.find((item) => item.id === 'quarter-2026-q4-text')
  assert.equal(record.kind, 'html')
  assert.equal(record.title, '2026 年四季度总结')
  const html = WORK_BRIEFING_REPORT_HTML['quarter-2026-q4-text']
  assert.match(html, /<html/i)
  assert.match(html, /覆盖6人12个账号/)
  assert.match(html, /acc-cpz\.pages\.dev/)
  assert.match(html, /七、产品规划支撑/)
  assert.match(html, /异常场景回归等完成情况/)
  assert.doesNotMatch(html, /部务会/)
  const timeline = workBriefingTimeline()
  const textAt = timeline.findIndex((item) => item.id === 'quarter-2026-q4-text')
  const formattedAt = timeline.findIndex((item) => item.id === 'quarter-2026-q4')
  assert.ok(textAt > formattedAt)
})

test('工作述职 HTML 不进 public 静态目录', async () => {
  const hub = await readFile(new URL('../../app/(admin)/admin/contract-renewal/WorkBriefingHub.jsx', import.meta.url), 'utf8')
  assert.match(hub, /sandbox=""/)
  assert.match(hub, /srcDoc=\{openHtml\}/)
  assert.match(hub, /WORK_BRIEFING_A_LIST/)
  assert.doesNotMatch(hub, /public\/admin/)
  assert.match(hub, /sticky top-14 z-10/)
  assert.doesNotMatch(hub, /<h2 className="sticky/)
  assert.match(hub, /放大/)
  assert.match(hub, /全屏/)
  assert.match(hub, /退出全屏/)
  assert.match(hub, /requestFullscreen/)
  assert.match(hub, /Escape' && !document\.fullscreenElement/)
})
