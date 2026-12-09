import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { WORK_BRIEFING_A_LIST } from '../../app/(admin)/admin/work-briefing/aList.js'
import { LOCAL_BRIEFING_RECORDS } from '../../lib/admin/workBriefingLocalArchive.js'
import {
  NAS_BRIEFING_ROOT,
  WORK_BRIEFING_CATEGORIES,
  WORK_BRIEFING_RECORDS,
  WORK_BRIEFING_TITLE,
  workBriefingTimeline,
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

test('工作述职把本机个人述职和进度备忘按时间线排在一起', async () => {
  const timeline = workBriefingTimeline()
  const sortKeys = timeline.map((item) => item.sortKey)
  assert.deepEqual(sortKeys, [...sortKeys].sort())
  assert.equal(timeline.length, WORK_BRIEFING_RECORDS.length + LOCAL_BRIEFING_RECORDS.length)
  assert.ok(timeline.every((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.sortKey)))

  const salary2021 = timeline.findIndex((item) => item.title === '2021-调薪' && item.source === '个人述职')
  const weekly = timeline.findIndex((item) => item.id === 'weekly-2026-12-03')
  const memo = timeline.find((item) => item.title === '24Q1-A' && item.source === '进度备忘')
  assert.ok(salary2021 >= 0 && weekly > salary2021)
  assert.equal(memo.sortKey, '2024-03-31')
  assert.equal(LOCAL_BRIEFING_RECORDS.filter((item) => item.source === '个人述职').length, 10)
  assert.equal(LOCAL_BRIEFING_RECORDS.filter((item) => item.source === '进度备忘').length, 72)

  const withheld = timeline.find((item) => item.id === 'local-withheld')
  assert.equal(withheld.period, '未写入仓库')
  assert.match(withheld.note, /9 份/)
  for (const item of LOCAL_BRIEFING_RECORDS) {
    if (item.id === 'local-withheld') continue
    assert.ok(item.location.startsWith('/Users/tuaran/Downloads/'))
    assert.equal(item.note.includes('不进仓库'), true)
  }

  const localSource = await readFile(new URL('../../lib/admin/workBriefingLocalArchive.js', import.meta.url), 'utf8')
  assert.doesNotMatch(localSource, /防疫住址|花名册|佳佳发气|健康保险|入职员工名单|特别调薪员工名单/)

  const hub = await readFile(new URL('../../app/(admin)/admin/contract-renewal/WorkBriefingHub.jsx', import.meta.url), 'utf8')
  assert.match(hub, /时间线/)
  assert.match(hub, /workBriefingTimeline/)
  assert.match(hub, /原件在本机/)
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
})
