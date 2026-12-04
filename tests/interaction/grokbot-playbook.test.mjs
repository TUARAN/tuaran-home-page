import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  GROKBOT_PLAYBOOK_VERSION,
  grokbotExperimentRecord,
  grokbotExperimentRecords,
  grokbotLayers,
  grokbotQualityChecks,
  grokbotRetainRules,
  grokbotUnfollowRules,
} from '../../lib/interaction/grokbotPlaybook.js'
import {
  buildGrokbotFollowingPrompt,
  GROKBOT_DEFAULT_SELECTION,
} from '../../lib/interaction/grokbotPromptBuilder.js'

test('grokbot playbook covers layers, rules, and quality checks', () => {
  assert.equal(grokbotLayers.length, 5)
  assert.ok(grokbotUnfollowRules.length >= 5)
  assert.ok(grokbotRetainRules.length >= 5)
  assert.ok(grokbotQualityChecks.length >= 6)
  const ufIds = new Set(grokbotUnfollowRules.map((row) => row.id))
  assert.equal(ufIds.size, grokbotUnfollowRules.length)
})

test('UF-01 uses no-follow-back rule, not 90-day one-way follow', () => {
  const uf01 = grokbotUnfollowRules.find((row) => row.id === 'UF-01')
  assert.ok(uf01)
  assert.match(uf01.threshold, /快照/)
  assert.doesNotMatch(uf01.threshold, /90 天/)
})

test('default prompt executes continuously and does not require list-only confirm', () => {
  assert.equal(GROKBOT_PLAYBOOK_VERSION, '2026-12-03')
  const full = buildGrokbotFollowingPrompt({ selection: GROKBOT_DEFAULT_SELECTION })
  assert.match(full, /规则包版本 2026-12-03/)
  assert.match(full, /Grokbot/)
  assert.match(full, /连续执行取关/)
  assert.match(full, /UF-01/)
  assert.match(full, /RT-01/)
  assert.doesNotMatch(full, /确认前不要执行取关/)
  assert.doesNotMatch(full, /本轮只出候选名单/)
  assert.doesNotMatch(full, /@grokbot/)
  const minimal = buildGrokbotFollowingPrompt({
    selection: { uf: ['UF-03'], rt: ['RT-01'], gz: [], qc: [] },
  })
  assert.doesNotMatch(minimal, /UF-01/)
  assert.match(minimal, /UF-03/)
})

test('experiment record matches issue #804 figures', () => {
  assert.equal(grokbotExperimentRecord.results, '成功取关 1743，跳过 39，失败 0，待处理 0')
  assert.match(grokbotExperimentRecord.snapshot, /1782/)
  assert.match(grokbotExperimentRecord.status, /队列已清空/)
  assert.match(grokbotExperimentRecord.byDay, /12-03 6\/64\/0/)
})

test('experiment records include 2026-12-04 run (#818)', () => {
  assert.equal(grokbotExperimentRecords.length, 2)
  const dec04 = grokbotExperimentRecords.find((r) => r.id === '2026-12-04')
  assert.ok(dec04)
  assert.equal(dec04.results, '成功取关 50，跳过 128，失败 0')
  assert.match(dec04.byBatch, /第 4 批 12\/5/)
  assert.match(dec04.publicFollowing, /8694/)
  assert.match(dec04.publicFollowing, /8656/)
  assert.doesNotMatch(dec04.publicFollowing, /8706/)
  assert.match(dec04.status, /回执认为/)
  assert.doesNotMatch(dec04.status, /已经没有可取关账号/)
  const novRun = grokbotExperimentRecords.find((r) => r.id === '2026-11-25-12-03')
  assert.ok(novRun)
  assert.match(novRun.window, /107 批/)
})

test('grokbot page mounts sync layout without wrong X profile link', async () => {
  const [page, client] = await Promise.all([
    readFile(new URL('../../app/(site)/resources/big-interaction-whitepaper/grokbot/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/resources/big-interaction-whitepaper/grokbot/GrokbotPlaybook.jsx', import.meta.url), 'utf8'),
  ])
  assert.match(page, /GrokbotPlaybook/)
  assert.match(page, /连续执行/)
  assert.match(client, /复制指令/)
  assert.match(client, /syncShell/)
  assert.match(client, /grokbotExperimentRecords/)
  assert.match(client, /<details/)
  assert.match(client, /experimentSummary/)
  assert.match(client, /buildGrokbotFollowingPrompt/)
  assert.doesNotMatch(client, /x\.com\/grokbot/)
  assert.doesNotMatch(client, /打开 @grokbot/)
  assert.doesNotMatch(client, /先出名单/)
})