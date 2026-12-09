import { LOCAL_BRIEFING_RECORDS } from './workBriefingLocalArchive.js'

export const WORK_BRIEFING_TITLE = '工作述职'
export const WORK_BRIEFING_HREF = '/admin/contract-renewal'
export const NAS_BRIEFING_ROOT = '/home/Tar/01-工作文档/01-述职与考核'
export const NAS_BRIEFING_ARCHIVE = `${NAS_BRIEFING_ROOT}/述职材料`

export const WORK_BRIEFING_CATEGORIES = Object.freeze([
  { id: 'renewal', label: '续签答辩' },
  { id: 'period', label: '季度与年度' },
  { id: 'weekly', label: '周报' },
])

function archive(id, category, title, period, format, folder, filename, note = '') {
  return {
    id,
    category,
    title,
    period,
    kind: 'archive',
    format,
    location: `${folder}/${filename}`,
    note,
  }
}

function table(id, category, title, period, note = '') {
  return {
    id,
    category,
    title,
    period,
    kind: 'table',
    format: '名单',
    location: '后台页内',
    note,
  }
}

function report(id, category, title, period, note = '') {
  return {
    id,
    category,
    title,
    period,
    kind: 'html',
    format: 'html',
    location: '后台页内',
    note,
  }
}

export const WORK_BRIEFING_RECORDS = Object.freeze([
  {
    id: 'renewal-rehearsal',
    category: 'renewal',
    title: '第二次续签对稿',
    period: '2023-10 至 2026-09',
    kind: 'rehearsal',
    format: '对稿',
    location: WORK_BRIEFING_HREF,
    note: 'PPT 原页、口播稿和倒计时仍在这一页。',
  },
  archive('renewal-deck-final', 'renewal', '第二次劳动合同续签述职 · 定稿', '第二次续签', 'pptx', NAS_BRIEFING_ARCHIVE, '涂阿燃-第二次劳动合同续签述职-定稿.pptx'),
  archive('renewal-deck-5min', 'renewal', '第二次劳动合同续签述职 · 5 分钟答辩', '第二次续签', 'pptx', NAS_BRIEFING_ARCHIVE, '涂阿燃-第二次劳动合同续签述职-5分钟答辩.pptx'),
  archive('renewal-deck', 'renewal', '第二次劳动合同续签述职', '第二次续签', 'pptx', NAS_BRIEFING_ARCHIVE, '涂阿燃-第二次劳动合同续签述职.pptx'),
  archive('renewal-v13-pptx', 'renewal', '智能消息室合同续签答辩 v1.3', '第二次续签', 'pptx', NAS_BRIEFING_ARCHIVE, '智能消息室-合同续签答辩-涂阿燃v1.3.pptx'),
  archive('renewal-v13-pdf', 'renewal', '智能消息室合同续签答辩 v1.3', '第二次续签', 'pdf', NAS_BRIEFING_ARCHIVE, '智能消息室-合同续签答辩-涂阿燃v1.3.pdf'),
  archive('renewal-source', 'renewal', '续签源副本', '第二次续签', 'pptx', NAS_BRIEFING_ARCHIVE, '续签源副本.pptx'),
  archive('renewal-script', 'renewal', '述职报告串词', '第二次续签', 'docx', NAS_BRIEFING_ARCHIVE, '述职报告串词.docx'),
  archive('renewal-matrix', 'renewal', '项目内容总览宽表', '第二次续签', 'xlsx', NAS_BRIEFING_ARCHIVE, '项目内容总览宽表.xlsx'),

  report('quarter-2026-q4-text', 'period', '2026 年四季度总结', '2026 年第四季度', '本人成稿，可在页内打开。'),
  report('quarter-2026-q4', 'period', '季度工作总结（格式整理版）', '2026 年第四季度', 'WorkBuddy 整理的 HTML，可在页内打开。'),
  report('quarter-2026-q4-brief', 'period', '季度工作总结（精简版）', '2026 年第四季度', 'WorkBuddy 整理的 HTML，可在页内打开。'),
  archive('period-2026-q3', 'period', '2026 年三季度工作总结', '2026 年第三季度', 'docx', NAS_BRIEFING_ARCHIVE, '2026年三季度工作总结-涂阿燃.docx'),
  archive('period-2026-q2', 'period', '2026 年二季度述职', '2026 年第二季度', 'pptx', NAS_BRIEFING_ARCHIVE, '涂阿燃-2026二季度述职.pptx'),
  archive('period-2026-plan', 'period', '2026 年度绩效计划', '2026 年度', 'xlsx', NAS_BRIEFING_ARCHIVE, '2026年度绩效计划_涂阿燃1.xlsx'),
  archive('period-2025-annual', 'period', '2025 年年度总结', '2025 年度', 'pptx', NAS_BRIEFING_ARCHIVE, '25年年度总结-项目管理组-涂阿燃.pptx'),
  archive('period-2024-annual', 'period', '2024 年年度总结', '2024 年度', 'pdf', NAS_BRIEFING_ARCHIVE, '24年年度总结-消息产品室-项目组-涂阿燃.pdf'),
  archive('period-2024-mid', 'period', '2024 年年中总结', '2024 年中', 'pptx', NAS_BRIEFING_ARCHIVE, '24年年中总结-小程序业务室-项目组-涂阿燃.pptx'),
  archive('period-rank', 'period', '职级调整述职', '职级调整', 'pptx', NAS_BRIEFING_ARCHIVE, '职级调整述职-涂阿燃.pptx'),
  archive('period-award', 'period', '骏马奖申请', '申报', 'pptx', NAS_BRIEFING_ARCHIVE, '1、骏马奖（优秀个人奖）涂阿燃-申请.pptx'),
  table('period-a-list', 'period', '第三季度绩效考核评 A 人员名单', '2026 年第三季度', '337 人，可在页内查看。'),

  report('weekly-2026-12-03', 'weekly', '周报评分报告', '2026-12-03 · W49', 'WorkBuddy HTML，可在页内打开。'),
  report('weekly-2026-11-20', 'weekly', '周报评分报告', '2026-11-20 · W47', 'WorkBuddy HTML，可在页内打开。'),
  report('weekly-2026-11-13', 'weekly', '周报评分报告', '2026-11-13', 'WorkBuddy HTML，可在页内打开。'),
  report('weekly-2026-11-06', 'weekly', '周报评分报告', '2026-11-06', 'WorkBuddy HTML，可在页内打开。'),
  report('weekly-summary', 'weekly', '四期周报总结分析', '2026-11 至 2026-12', 'WorkBuddy HTML，可在页内打开。'),
  report('weekly-raw', 'weekly', '四期周报原文汇编', '2026-11 至 2026-12', 'WorkBuddy HTML，可在页内打开。'),
  report('weekly-handbook', 'weekly', '周报提分手册', '周报', 'WorkBuddy HTML，可在页内打开。'),
  archive('weekly-score-sheet', 'weekly', '消息室周报评分表', '2026-11-06', 'xlsx', NAS_BRIEFING_ROOT, '周报评分_消息室_20261106.xlsx'),
  archive('weekly-outline', 'weekly', '周武总汇报材料提纲', '务虚会', 'docx', NAS_BRIEFING_ROOT, '周武总汇报材料提纲（务虚会新消息部分提纲）V1(1).docx'),
])

export function workBriefingRecordsByCategory(categoryId) {
  if (!categoryId || categoryId === 'all') return WORK_BRIEFING_RECORDS
  return WORK_BRIEFING_RECORDS.filter((item) => item.category === categoryId)
}

const RECORD_SORT_KEY = Object.freeze({
  'renewal-rehearsal': '2026-09-30',
  'renewal-deck-final': '2026-09-30',
  'renewal-deck-5min': '2026-09-30',
  'renewal-deck': '2026-09-30',
  'renewal-v13-pptx': '2026-09-30',
  'renewal-v13-pdf': '2026-09-30',
  'renewal-source': '2026-09-30',
  'renewal-script': '2026-09-30',
  'renewal-matrix': '2026-09-30',
  'quarter-2026-q4-text': '2026-12-09',
  'quarter-2026-q4': '2026-12-07',
  'quarter-2026-q4-brief': '2026-12-07',
  'period-2026-q3': '2026-09-30',
  'period-2026-q2': '2026-06-30',
  'period-2026-plan': '2026-01-01',
  'period-2025-annual': '2025-12-31',
  'period-2024-annual': '2024-12-31',
  'period-2024-mid': '2024-06-30',
  'period-rank': '2024-06-30',
  'period-award': '2024-12-31',
  'period-a-list': '2026-09-30',
  'weekly-2026-12-03': '2026-12-03',
  'weekly-2026-11-20': '2026-11-20',
  'weekly-2026-11-13': '2026-11-13',
  'weekly-2026-11-06': '2026-11-06',
  'weekly-summary': '2026-12-03',
  'weekly-raw': '2026-12-03',
  'weekly-handbook': '2026-11-06',
  'weekly-score-sheet': '2026-11-06',
  'weekly-outline': '9999-12-31',
})

const CATEGORY_SOURCE = Object.freeze({
  renewal: '续签答辩',
  period: '季度与年度',
  weekly: '周报',
})

export function workBriefingTimeline() {
  const archived = WORK_BRIEFING_RECORDS.map((record) => ({
    ...record,
    sortKey: RECORD_SORT_KEY[record.id],
    source: CATEGORY_SOURCE[record.category],
    lane: CATEGORY_SOURCE[record.category],
  }))
  const local = LOCAL_BRIEFING_RECORDS.map((record) => ({
    ...record,
    category: 'local',
    kind: 'archive',
  }))
  return [...archived, ...local].sort((left, right) => {
    const byTime = left.sortKey.localeCompare(right.sortKey)
    if (byTime !== 0) return byTime
    return left.title.localeCompare(right.title, 'zh')
  })
}
