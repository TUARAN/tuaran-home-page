import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { WORK_BRIEFING_A_LIST } from '../../app/(admin)/admin/work-briefing/aList.js'
import {
  NAS_BRIEFING_ROOT,
  WORK_BRIEFING_CATEGORIES,
  WORK_BRIEFING_RECORDS,
  WORK_BRIEFING_TITLE,
} from '../../lib/admin/workBriefingCatalog.js'
import { WORK_BRIEFING_REPORT_HTML } from '../../app/(admin)/admin/work-briefing/reportHtml.js'

test('工作述职按续签、季度年度、周报分类，考核材料不入目录', () => {
  assert.equal(WORK_BRIEFING_TITLE, '工作述职')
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

test('工作述职 HTML 不进 public 静态目录', async () => {
  const hub = await readFile(new URL('../../app/(admin)/admin/contract-renewal/WorkBriefingHub.jsx', import.meta.url), 'utf8')
  assert.match(hub, /sandbox=""/)
  assert.match(hub, /srcDoc=\{openHtml\}/)
  assert.match(hub, /WORK_BRIEFING_A_LIST/)
  assert.doesNotMatch(hub, /public\/admin/)
})
