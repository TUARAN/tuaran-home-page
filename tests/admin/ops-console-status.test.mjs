import assert from 'node:assert/strict'
import test from 'node:test'
import { AUTOMATION_GITHUB_WORKFLOWS } from '../../lib/automation/automationRunStats.js'
import { listWorkspaceChildren, getAdminWorkspace } from '../../lib/admin/adminRoutes.js'

import {
  AUTOMATION_ARCHIVE_SETTING_KEY,
  AUTOMATION_REGISTRY,
  AUTOMATION_STALE_DAYS,
  automationBoardState,
  automationFocusTarget,
  automationIdleDays,
  automationItemMatches,
  automationScheduleStatus,
  countAutomationFacet,
  filterAutomationRegistry,
  normalizeArchiveMap,
  registryEntryText,
} from '../../lib/admin/adminOpsRegistry.js'

test('自动执行任务显示为已启用，不会因缺少实时回写显示为未运行', () => {
  const scheduled = AUTOMATION_REGISTRY.filter((item) => item.autoRun)

  assert.ok(scheduled.length > 0)
  for (const item of scheduled) {
    assert.equal(automationScheduleStatus(item), 'active', item.id)
  }
})

test('手动任务显示为按需运行', () => {
  const manual = AUTOMATION_REGISTRY.filter((item) => !item.autoRun)

  assert.ok(manual.length > 0)
  for (const item of manual) {
    assert.equal(automationScheduleStatus(item), 'on_demand', item.id)
  }
})

test('明确的动态状态优先于注册表推导状态', () => {
  assert.equal(automationScheduleStatus({ autoRun: true, status: 'paused' }), 'paused')
  assert.equal(automationScheduleStatus({ autoRun: true, status: 'running' }), 'running')
})

test('复制任务字段包含推导后的调度状态', () => {
  const item = AUTOMATION_REGISTRY.find((entry) => entry.id === 'autopilot-security-scan')
  const copied = JSON.parse(registryEntryText(item))

  assert.equal(copied.status, 'active')
})

test('通知里的任务 id 能定位到台账分页', () => {
  const target = automationFocusTarget(AUTOMATION_REGISTRY, 'pages-deploy-alert', 10)
  assert.equal(target.id, 'pages-deploy-alert')
  assert.equal(target.page, 1)
  assert.equal(automationFocusTarget(AUTOMATION_REGISTRY, 'missing-task', 10), null)
})

test('Pages 部署失败告警登记为已启用的云端自动任务', () => {
  const item = AUTOMATION_REGISTRY.find((entry) => entry.id === 'pages-deploy-alert')
  assert.ok(item)
  assert.equal(item.autoRun, true)
  assert.equal(automationScheduleStatus(item), 'active')
  assert.match(item.entry, /pages-deploy-alert\.yml/)
})

test('台账筛选可以按环境、调度、风险和审核组合', () => {  const filters = { scope: 'cloud', schedule: 'active', risk: 'high', review: 'required' }
  const matched = filterAutomationRegistry(AUTOMATION_REGISTRY, filters)

  assert.ok(matched.length > 0)
  for (const item of matched) {
    assert.equal(item.scope, 'cloud')
    assert.equal(automationScheduleStatus(item), 'active')
    assert.equal(item.riskLevel, 'high')
    assert.equal(item.reviewRequired, true)
  }
  assert.equal(
    countAutomationFacet(AUTOMATION_REGISTRY, filters, 'risk', (item) => item.riskLevel === 'low'),
    filterAutomationRegistry(AUTOMATION_REGISTRY, { ...filters, risk: 'low' }).length,
  )
  assert.equal(automationItemMatches(matched[0], { review: 'open' }), false)
  assert.equal(automationItemMatches({ autoRun: false, status: 'paused', reviewRequired: false }, { schedule: 'paused' }), true)
})

test('更新日志自动归纳不再显示待首次运行', () => {
  const item = AUTOMATION_REGISTRY.find((entry) => entry.id === 'changelog-deepseek-update')
  assert.ok(item)
  assert.equal(item.autoRun, true)
  assert.doesNotMatch(item.lastRun, /待首次运行/)
  assert.match(item.entry, /changelog-update\.yml/)
})

test('每日生文与前端周刊分别定位到云端生文计划和周刊生产仓', () => {
  const items = listWorkspaceChildren(getAdminWorkspace('/admin/automation'))
  const taskFor = (label) => {
    const link = items.find(item => item.label === label)
    const url = new URL(link.href, 'https://admin.2aran.com')
    assert.notEqual(url.pathname, '/admin/ops')
    const tasks = AUTOMATION_REGISTRY.filter(item => item.adminHref === url.pathname)
    assert.equal(tasks.length, 1)
    assert.equal(tasks[0].scope, 'cloud')
    assert.equal(tasks[0].autoRun, true)
    return tasks[0]
  }
  const daily = taskFor('每日生文')
  assert.match(daily.entry, /Grokbot/)
  assert.match(daily.trigger, /每天 10:00（北京时间）/)
  assert.deepEqual(daily.artifacts, ['转译 2 篇', '人物 2 篇', '公司观察 2 篇', '社会观察 2 篇', '资源整理或推荐 2 篇'])
  assert.match(daily.description, /无需 Mac 在线.*转译和人物沿用.*当天舆情.*每天一家 A 股.*当天热榜.*纯娱乐花边.*站内尚未推荐/)
  assert.equal(AUTOMATION_GITHUB_WORKFLOWS[daily.id], undefined)
  const weekly = taskFor('前端周刊')
  assert.match(weekly.trigger, /周一 07:00 同步，周四 07:00 补检/)
  assert.deepEqual(AUTOMATION_GITHUB_WORKFLOWS[weekly.id], {
    repo: 'TUARAN/frontend-weekly-digest-cn', file: 'weekly-sync.yml',
  })
  assert.equal(weekly.outputHref, 'https://weekly.2aran.com/')
  assert.equal(weekly.entry, 'https://github.com/TUARAN/frontend-weekly-digest-cn/actions/workflows/weekly-sync.yml')
})

test('状态检测按最近运行结果和闲置天数判断', () => {
  const now = Date.parse('2026-12-23T04:00:00Z')
  const day = 24 * 60 * 60 * 1000

  assert.equal(automationBoardState({ lastConclusion: 'success', lastRunAt: now - day }, now).key, 'success')
  assert.equal(automationBoardState({ lastConclusion: 'failure', lastRunAt: now - day }, now).key, 'failed')
  assert.equal(automationBoardState({ lastConclusion: 'running', lastRunAt: now }, now).key, 'running')
  assert.equal(automationBoardState({}, now).key, 'unknown')
  assert.equal(automationBoardState({ status: 'paused', lastConclusion: 'failure' }, now).key, 'paused')

  const stale = automationBoardState({
    lastConclusion: 'success',
    lastRunAt: now - AUTOMATION_STALE_DAYS * day,
  }, now)
  assert.equal(stale.key, 'stale')
  assert.equal(stale.label, '异常')
  assert.equal(stale.tone, 'warning')
  assert.equal(automationIdleDays({ lastRunAt: now - AUTOMATION_STALE_DAYS * day }, now), AUTOMATION_STALE_DAYS)

  const recent = automationBoardState({
    lastConclusion: 'success',
    lastRunAt: now - (AUTOMATION_STALE_DAYS - 1) * day,
  }, now)
  assert.equal(recent.key, 'success')
  assert.equal(automationBoardState({ archived: true, lastConclusion: 'failure' }, now).key, 'archived')
})

test('归档筛选区分活跃、建议归档和已归档任务', () => {
  const archived = { archived: true, stale: true }
  const stale = { archived: false, stale: true }
  const fresh = { archived: false, stale: false }

  assert.equal(automationItemMatches(archived, { archived: 'active' }), false)
  assert.equal(automationItemMatches(archived, { archived: 'archived' }), true)
  assert.equal(automationItemMatches(archived, { archived: 'stale' }), false)
  assert.equal(automationItemMatches(stale, { archived: 'stale' }), true)
  assert.equal(automationItemMatches(stale, { archived: 'active' }), true)
  assert.equal(automationItemMatches(fresh, { archived: 'stale' }), false)
  assert.equal(automationItemMatches(fresh, { archived: 'all' }), true)
  assert.equal(automationItemMatches(archived, {}), true)
})

test('归档配置只保留带备注的任务', () => {
  const map = normalizeArchiveMap(JSON.stringify({
    'syncblog-queue': { note: '  超过 1 个月未运行  归档备查  ', archivedAt: 123, archivedBy: 'TUARAN' },
    'no-note': { note: '   ', archivedAt: 456 },
    invalid: null,
  }))

  assert.deepEqual(Object.keys(map), ['syncblog-queue'])
  assert.equal(map['syncblog-queue'].note, '超过 1 个月未运行 归档备查')
  assert.equal(map['syncblog-queue'].archivedAt, 123)
  assert.equal(map['syncblog-queue'].archivedBy, 'TUARAN')
  assert.deepEqual(normalizeArchiveMap('not json'), {})
  assert.deepEqual(normalizeArchiveMap(null), {})
  assert.equal(AUTOMATION_ARCHIVE_SETTING_KEY, 'automation:archive:v1')
})
