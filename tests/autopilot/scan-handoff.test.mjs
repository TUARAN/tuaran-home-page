import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
const source = (await readFile(new URL('../../scripts/scan-handoff.mjs', import.meta.url), 'utf8')).replace(/^#![^\n]*\n/, '').replace(/import[\s\S]*?from '\.\/scan-utils.mjs'\n/, '')
async function run(issues, type = 'security') {
  const calls = []
  const stop = Symbol('exit')
  const context = {
    latestReport: async () => ({ generatedAt: '2026-12-16T01:00:00Z', issues: [{ severity: 'high', title: 'vulnerability' }] }),
    summaryMarkdown: () => 'report', aiAnalysisMarkdown: () => '', writeStepSummary: async () => {},
    console: { log() {}, error() {} },
    process: { argv: ['node', 'script', type], env: { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'owner/repo' }, exit: () => { throw stop } },
    gh: (args) => { calls.push(args); return args[1] === 'list' ? JSON.stringify(issues) : 'https://github.com/owner/repo/issues/999' },
  }
  try { await vm.runInNewContext(`(async () => {${source}})()`, context) } catch (e) { if (e !== stop) throw e }
  return calls
}
test('cross-date report reuses the oldest matching open issue', async () => {
  const calls = await run([{ number: 10, title: '[autopilot] security 巡检 2026-12-01：23 个待处理项' }])
  assert.equal(calls[1][1], 'comment'); assert.equal(calls[1][2], '10')
  assert.equal(calls.some(c => c[1] === 'create'), false)
})
test('renamed security master is reused', async () => {
  const calls = await run([{ number: 905, title: '安全巡检整改主单：归并历史报告并跟踪复扫闭环' }])
  assert.equal(calls[1][2], '905')
})
test('other themes do not suppress a new labelled issue', async () => {
  const calls = await run([{ number: 10, title: '[autopilot] performance 巡检 2026-12-01' }])
  const create = calls.find(c => c[1] === 'create')
  assert.ok(create.includes('type:ops')); assert.ok(create.includes('priority:now'))
})
