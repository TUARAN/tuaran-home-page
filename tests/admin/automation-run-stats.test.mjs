import assert from 'node:assert/strict'
import test from 'node:test'

import {
  clearAutomationRunStatsCache,
  conclusionFromLastRunText,
  fetchGitHubWorkflowRuns,
  parseAutomationRunTextAt,
  resolveAutomationStats,
  runsFromDailyBriefs,
  runsFromGitHubPayload,
  summarizeAutomationRuns,
} from '../../lib/automation/automationRunStats.js'

test('workflow runs become a timestamp and a counted success rate', () => {
  const summary = summarizeAutomationRuns(runsFromGitHubPayload({
    workflow_runs: [
      { status: 'completed', conclusion: 'skipped', created_at: '2026-09-23T01:08:34Z' },
      { status: 'completed', conclusion: 'success', created_at: '2026-09-23T01:01:11Z' },
      { status: 'completed', conclusion: 'failure', created_at: '2026-09-22T01:01:11Z' },
    ],
  }))

  assert.equal(summary.lastRun, '2026/09/23 09:01 成功')
  assert.equal(summary.successRate, '最近 2 次 1 成功')
})

test('daily briefs count missing days as failed runs', () => {
  const runs = runsFromDailyBriefs([
    { date: '2026-09-23' },
    { date: '2026-09-22' },
    { date: '2026-09-20' },
  ])
  const summary = summarizeAutomationRuns(runs)

  assert.equal(summary.lastRun, '2026/09/23 成功')
  assert.equal(summary.successRate, '最近 10 次 3 成功')
})

test('registry stats prefer live runs over vague placeholders', () => {
  const stats = resolveAutomationStats(
    { lastRun: '待接入状态回写', successRate: '待统计' },
    {
      githubRuns: [
        { at: Date.parse('2026-09-23T00:34:41Z'), conclusion: 'success' },
        { at: Date.parse('2026-09-22T09:13:06Z'), conclusion: 'success' },
      ],
    },
  )

  assert.equal(stats.lastRun, '2026/09/23 08:34 成功')
  assert.equal(stats.successRate, '最近 2 次 2 成功')
  assert.doesNotMatch(stats.lastRun, /待接入|运行记录/)
  assert.doesNotMatch(stats.successRate, /待统计|最近成功/)
})

test('history keeps the last ten runs in chronological order', () => {
  const workflowRuns = Array.from({ length: 12 }, (_, index) => ({
    status: 'completed',
    conclusion: index === 11 ? 'failure' : 'success',
    created_at: `2026-09-${String(index + 1).padStart(2, '0')}T01:00:00Z`,
  }))
  const summary = summarizeAutomationRuns(runsFromGitHubPayload({ workflow_runs: workflowRuns }))

  assert.equal(summary.history.length, 10)
  assert.equal(summary.history[0].at, Date.parse('2026-09-03T01:00:00Z'))
  assert.equal(summary.history.at(-1).at, Date.parse('2026-09-12T01:00:00Z'))
  assert.equal(summary.history.at(-1).conclusion, 'failure')
  assert.equal(summary.lastConclusion, 'failure')
  assert.equal(summary.lastRunAt, Date.parse('2026-09-12T01:00:00Z'))
})

test('static last run text yields a timestamp and conclusion fallback', () => {
  assert.equal(parseAutomationRunTextAt('2026/06/05 10:53'), Date.parse('2026-06-05T02:53:00+00:00'))
  assert.equal(parseAutomationRunTextAt('尚无运行记录'), null)
  assert.equal(conclusionFromLastRunText('2026-11-02 09:23 成功（Issue #69）'), 'success')
  assert.equal(conclusionFromLastRunText('2026-09-16 09:52 失败（DeepSeek 空响应）'), 'failure')

  const stats = resolveAutomationStats({ lastRun: '2026/06/05 10:53 成功', successRate: '尚无记录' })
  assert.equal(stats.lastRunAt, Date.parse('2026-06-05T02:53:00+00:00'))
  assert.equal(stats.lastConclusion, 'success')
  assert.deepEqual(stats.history, [])
})

test('missing history stays explicit instead of a vague phrase', () => {
  const stats = resolveAutomationStats({ lastRun: '每日自动运行（最近结果见运行记录）', successRate: '待统计' })

  assert.equal(stats.lastRun, '尚无运行记录')
  assert.equal(stats.successRate, '尚无记录')
})

test('github workflow fetch uses one request per workflow and caches it', async () => {
  clearAutomationRunStatsCache()
  let calls = 0
  const fetchImpl = async (url) => {
    calls += 1
    assert.match(url, /repos\/TUARAN\/tuaran-home-page\/actions\/workflows\/security-scan\.yml/)
    return {
      ok: true,
      json: async () => ({
        workflow_runs: [{ status: 'completed', conclusion: 'failure', created_at: '2026-09-21T01:42:17Z' }],
      }),
    }
  }
  const workflows = { 'autopilot-security-scan': { repo: 'TUARAN/tuaran-home-page', file: 'security-scan.yml' } }
  const first = await fetchGitHubWorkflowRuns(workflows, { fetchImpl, now: 1_000 })
  const second = await fetchGitHubWorkflowRuns(workflows, { fetchImpl, now: 2_000 })

  assert.equal(calls, 1)
  assert.equal(first['autopilot-security-scan'][0].conclusion, 'failure')
  assert.equal(second['autopilot-security-scan'][0].at, first['autopilot-security-scan'][0].at)
  clearAutomationRunStatsCache()
})
