import assert from 'node:assert/strict'
import test from 'node:test'

import { BRIEFING_MEMO_TITLES, BRIEFING_NAV, isBriefingCatalogTitle, placeBriefing } from '../../lib/admin/workBriefingNav.js'

const MEMO_PLACEMENT = Object.freeze([
  ['科创政策', '科创', '科创工作总结'],
  ['24年公司颁奖', '科创', '奖项申报'],
  ['24科室所报奖', '科创', '奖项申报'],
  ['24公司申报奖项', '科创', '奖项申报'],
  ['24年公司科创布局', '科创', '奖项申报'],
  ['24年奖项申报', '科创', '奖项申报'],
  ['23年奖项申报', '科创', '奖项申报'],
  ['24重大专项名单', '科创', '奖项申报'],
  ['25年报奖', '科创', '奖项申报'],
  ['公司政策', '科创', '奖项申报'],
  ['24通过评审专利', '科创', '知识产权申报'],
  ['24优质专利', '科创', '知识产权申报'],
  ['24官方授权专利', '科创', '知识产权申报'],
  ['24年写专利', '科创', '知识产权申报'],
  ['23年专利统计', '科创', '知识产权申报'],
  ['软著统计', '科创', '知识产权申报'],
  ['部门统计专利-备份20240814', '科创', '知识产权档案'],
  ['部门统计软著-备份20240814', '科创', '知识产权档案'],
  ['部门统计软考-备份20240814', '科创', '知识产权档案'],
  ['部门荣誉档案-备份20250114', '科创', '荣誉档案'],
  ['甄选招募', '流程', '管理办法'],
  ['流程说明', '流程', '管理办法'],
  ['采购评审（更新）', '流程', '管理办法'],
  ['考核问题', '流程', '实施'],
  ['阅信考核', '流程', '实施'],
  ['阅信解析能力授权', '流程', '实施'],
  ['能力库（更新）', '流程', '实施'],
  ['技术规范', '流程', '实施'],
  ['资质证书', '流程', '实施'],
  ['台账备份', '流程', '实施'],
  ['进度v1', '流程', '实施'],
  ['进度v2', '流程', '实施'],
  ['进度V3-R1', '流程', '实施'],
  ['风险登记册', '流程', '实施'],
  ['集成评分模板（更新）', '流程', '实施'],
  ['组织结构', '党团', '组织'],
  ['历届中央委员会', '党团', '组织'],
  ['历届领导人', '党团', '组织'],
  ['运营商新闻', '党团', '新闻'],
  ['收入OKR', '人力', 'OKR'],
  ['OKR', '人力', 'OKR'],
  ['融通专家', '人力', 'OKR'],
  ['融合新员工', '人力', 'OKR'],
  ['融合新员工24', '人力', 'OKR'],
  ['会议纪要', '人力', 'OKR'],
  ['BC收入备份', '人力', 'OKR'],
  ['24升岗', '人力', '升岗'],
  ['23升岗', '人力', '升岗'],
  ['23升岗自评', '人力', '升岗'],
  ['22升岗', '人力', '升岗'],
  ['25轮岗', '人力', '升岗'],
  ['24在岗技术革新', '人力', '花名册'],
  ['24卓越年金', '人力', '花名册'],
  ['24年度-A', '人力', '花名册'],
  ['24Q1-A', '人力', '花名册'],
  ['24Q2-A', '人力', '花名册'],
  ['24Q3-A', '人力', '花名册'],
  ['24Q4-A', '人力', '花名册'],
  ['24特别调薪', '人力', '花名册'],
  ['2408公司人员调整', '人力', '花名册'],
  ['23年绩效前50%', '人力', '花名册'],
  ['20230531融合花名册', '人力', '花名册'],
  ['防疫住址', '人力', '花名册'],
  ['20210809融合花名册（含学校）', '人力', '花名册'],
  ['刚入职部门分组情况', '人力', '花名册'],
  ['2020年9月入职员工名单', '人力', '花名册'],
  ['干系人登记册', '人力', '花名册'],
  ['领导调整', '人力', '花名册'],
  ['融通评委库', '人力', '花名册'],
  ['图解大模型', '总结及其他', '学习'],
  ['pmp学习', '总结及其他', '学习'],
  ['pmp考试', '总结及其他', '学习'],
  ['苏轼', '总结及其他', '学习'],
  ['诗词巅峰', '总结及其他', '学习'],
  ['认知', '总结及其他', '学习'],
  ['健康保险', '总结及其他', '保险与备忘'],
  ['佳佳发气实录', '总结及其他', '保险与备忘'],
  ['更早备忘', '总结及其他', '保险与备忘'],
  ['24年述职', '述职材料', '述职'],
])

test('进度备忘按《导航》的分组归类，不再按关键词抢先匹配', () => {
  assert.equal(MEMO_PLACEMENT.length, 79)
  assert.equal(new Set(MEMO_PLACEMENT.map(([title]) => title)).size, 79)
  assert.deepEqual(BRIEFING_MEMO_TITLES.slice().sort(), MEMO_PLACEMENT.map(([title]) => title).sort())
  assert.equal(isBriefingCatalogTitle('导航'), true)
  assert.equal(placeBriefing({ title: '导航' }), null)
  assert.equal(BRIEFING_NAV.some((group) => group.label === '索引'), false)
  assert.deepEqual(BRIEFING_NAV.map((group) => group.label), ['科创', '流程', '党团', '人力', '总结及其他', '私记', '述职材料'])
  for (const [title, group, section] of MEMO_PLACEMENT) {
    assert.deepEqual(
      [placeBriefing({ title }).group, placeBriefing({ title }).section],
      [group, section],
      title,
    )
  }
})

test('页内述职稿按材料种类归类，不跟进度备忘的关键词走', () => {
  assert.deepEqual(
    [placeBriefing({ title: '2024 年年中总结', lane: '备忘' }).group, placeBriefing({ title: '2024 年年中总结', lane: '备忘' }).section],
    ['述职材料', '季度与年度'],
  )
  assert.equal(placeBriefing({ title: '2024-调薪', lane: '调薪' }).section, '调薪')
  assert.equal(placeBriefing({ title: '新员工培训笔记', lane: '备忘' }).section, '学习')
  assert.equal(placeBriefing({ title: '短信小程序csp管理后台(a2p-csp)业务更新实施方案_20211027', lane: '备忘' }).section, '实施')
  assert.equal(placeBriefing({ title: '第二次续签对稿', lane: '续签答辩' }).section, '续签答辩')
  assert.equal(placeBriefing({ title: '1、骏马奖（优秀个人奖）涂阿燃-申请', lane: '述职' }).section, '述职')
  assert.equal(placeBriefing({ title: '周报评分报告', lane: '周报' }).section, '周报')
})

test('私记不进保险与备忘，同名工作备忘仍留在原处', () => {
  for (const title of ['李佳佳发脾气实录', '我眼中的 CMIC · 私密笔记', '2606 榴莲事件', '央国企的网评任务观察']) {
    assert.deepEqual(
      [placeBriefing({ title, kind: 'shared' }).group, placeBriefing({ title, kind: 'note' }).section],
      ['私记', '私记'],
      title,
    )
  }
  assert.equal(placeBriefing({ title: '佳佳发气实录' }).section, '保险与备忘')
  assert.equal(placeBriefing({ title: '健康保险' }).section, '保险与备忘')
})
