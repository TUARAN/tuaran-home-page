import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  GROKBOT_PLAYBOOK_VERSION,
  grokbotExperimentRecord,
  grokbotExperimentRecords,
  grokbotFollowFriendSignals,
  grokbotLayers,
  grokbotPostTypeSlots,
  grokbotQualityChecks,
  grokbotRetainRules,
  grokbotUnfollowRules,
} from '../../lib/interaction/grokbotPlaybook.js'
import {
  buildGrokbotFollowFriendPrompt,
  buildGrokbotFollowingPrompt,
  buildGrokbotPostPrompt,
  GROKBOT_DEFAULT_FRIEND_SELECTION,
  GROKBOT_DEFAULT_SELECTION,
} from '../../lib/interaction/grokbotPromptBuilder.js'
import { loadGrokbotBotCodeSections } from '../../lib/interaction/grokbotBotCode.js'

test('grokbot playbook covers layers, rules, and quality checks', () => {
  assert.equal(grokbotLayers.length, 5)
  assert.ok(grokbotUnfollowRules.length >= 5)
  assert.ok(grokbotRetainRules.length >= 5)
  assert.ok(grokbotQualityChecks.length >= 6)
  assert.ok(grokbotFollowFriendSignals.length >= 5)
  const ufIds = new Set(grokbotUnfollowRules.map((row) => row.id))
  assert.equal(ufIds.size, grokbotUnfollowRules.length)
})

test('UF-01 uses no-follow-back rule, not 90-day one-way follow', () => {
  const uf01 = grokbotUnfollowRules.find((row) => row.id === 'UF-01')
  assert.ok(uf01)
  assert.match(uf01.threshold, /快照/)
  assert.doesNotMatch(uf01.threshold, /90 天/)
})

test('follow-friend prompt lists accounts for manual follow-back only', () => {
  assert.equal(GROKBOT_PLAYBOOK_VERSION, '2026-12-08')
  const prompt = buildGrokbotFollowFriendPrompt({ selection: GROKBOT_DEFAULT_FRIEND_SELECTION })
  assert.match(prompt, /规则包版本 2026-12-08/)
  assert.match(prompt, /Grokbot/)
  assert.match(prompt, /FF-01/)
  assert.match(prompt, /只出清单/)
  assert.match(prompt, /人工回关/)
  assert.doesNotMatch(prompt, /连续执行取关/)
  assert.match(prompt, /不要代我关注或取关/)
  assert.match(prompt, /不要执行关注动作/)
  assert.doesNotMatch(prompt, /@grokbot/)
})

test('archive unfollow prompt still executes continuously', () => {
  const full = buildGrokbotFollowingPrompt({ selection: GROKBOT_DEFAULT_SELECTION })
  assert.match(full, /连续执行取关/)
  assert.match(full, /UF-01/)
  assert.match(full, /RT-01/)
  assert.doesNotMatch(full, /确认前不要执行取关/)
  assert.doesNotMatch(full, /本轮只出候选名单/)
  const minimal = buildGrokbotFollowingPrompt({
    selection: { uf: ['UF-03'], rt: ['RT-01'], gz: [], qc: [] },
  })
  assert.doesNotMatch(minimal, /UF-01/)
  assert.match(minimal, /UF-03/)
})

test('elon-watch post prompt respects channels and no auto-post', () => {
  const slot = grokbotPostTypeSlots.find((row) => row.id === 'elon-watch')
  assert.ok(slot)
  assert.equal(slot.status, 'active')
  const prompt = buildGrokbotPostPrompt({ postTypeId: 'elon-watch', channel: '微博' })
  assert.match(prompt, /马斯克动态观察/)
  assert.match(prompt, /工作日 10:00/)
  assert.match(prompt, /微博/)
  assert.match(prompt, /确认前不要代我/)
  assert.match(prompt, /自动分发任务台/)
  assert.doesNotMatch(prompt, /x\.com\/grokbot/)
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

test('grokbot chapter is embedded in theory practice and legacy route redirects', async () => {
  const [page, theory, legacy, client] = await Promise.all([
    readFile(new URL('../../app/(site)/resources/big-interaction-whitepaper/grokbot/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/resources/big-interaction-whitepaper/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/resources/big-interaction-whitepaper/grokbot/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/resources/big-interaction-whitepaper/grokbot/GrokbotPlaybook.jsx', import.meta.url), 'utf8'),
  ])
  assert.match(page, /meta httpEquiv="refresh" content="0;url=\/theory#grokbot"/)
  assert.doesNotMatch(page, /GrokbotPlaybook/)
  assert.match(theory, /id="grokbot" number=\{20\}/)
  assert.match(theory, /GrokbotPlaybook/)
  assert.match(theory, /loadGrokbotBotCodeSections/)
  assert.doesNotMatch(theory, /GROKBOT_PLAYBOOK_VERSION/)
  assert.match(client, /复制指令/)
  assert.match(client, /categoryNav/)
  assert.match(client, /关注类/)
  assert.match(client, /发帖类/)
  assert.match(client, /Bot法典/)
  assert.match(client, /BotCodePanel/)
  assert.match(client, /Endorsements/)
  assert.match(client, /buildGrokbotFollowFriendPrompt/)
  assert.match(client, /buildGrokbotPostPrompt/)
  assert.match(client, /grokbotExperimentRecords/)
  assert.match(client, /archiveBlock/)
  assert.doesNotMatch(client, /x\.com\/grokbot/)
  assert.doesNotMatch(client, /打开 @grokbot/)
  assert.doesNotMatch(client, /下方为|打开页面时|以下为截至|截至 2026/)
  assert.doesNotMatch(client, /type="checkbox"|SelectableTable|syncLeft|syncRight|勾选|右侧指令|恢复默认勾选/)
  assert.doesNotMatch(await readFile(new URL('../../lib/interaction/grokbotPromptBuilder.js', import.meta.url), 'utf8'), /勾选/)
  assert.match(client, /恢复默认参数/)
  assert.match(client, /syncSection/)
})

test('grokbot mobile styles constrain overflow and stack controls', async () => {
  const css = await readFile(
    new URL('../../app/(site)/resources/big-interaction-whitepaper/grokbot/grokbot.module.css', import.meta.url),
    'utf8',
  )
  assert.match(css, /\.syncShell\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/s)
  assert.doesNotMatch(css, /\.syncLeft|\.syncRight|grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(320px/)
  assert.doesNotMatch(css, /\.checkCell|\.rowOff/)
  assert.match(css, /\.syncSection\s*\{/)
  assert.match(css, /\.promptPreview\s*\{[^}]*overflow-wrap:\s*anywhere/s)
  assert.match(css, /\.optionsBar\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s)
  assert.match(css, /@media \(max-width: 640px\)/)
  assert.match(css, /\.tableWrap\s*\{[^}]*max-width:\s*100%/s)
})

test('bot code uses current content points without iteration records or self-reference', () => {
  const sections = loadGrokbotBotCodeSections()
  assert.equal(sections.length, 3)
  assert.deepEqual(
    sections.map((s) => s.label),
    ['立法', '司法', '执法'],
  )
  const legislative = sections.find((s) => s.id === 'legislative')
  assert.ok(legislative.html.includes('bot 法典 · 立法'))
  assert.ok(legislative.html.includes('PR合入与文稿审批助手'))
  assert.ok(!legislative.html.includes('旧称'))
  assert.ok(!legislative.html.includes('旧名'))
  const judicial = sections.find((s) => s.id === 'judicial')
  assert.ok(judicial.html.includes('bot 法典 · 司法'))
  assert.ok(judicial.html.includes('验收口径'))
  assert.ok(!judicial.html.includes('已作出的判定'))
  const enforcement = sections.find((s) => s.id === 'enforcement')
  assert.ok(enforcement.html.includes('bot 法典 · 执法'))
  assert.ok(enforcement.html.includes('转译、审批与分发'))
  assert.ok(enforcement.html.includes('原创声明'))
  assert.ok(enforcement.html.includes('大互动插件调度专家操作说明'))
  assert.ok(enforcement.html.includes('掘金、小红书、CSDN'))
  assert.ok(enforcement.html.includes('执行策略（按复盘改进）'))
  assert.ok(enforcement.html.includes('确认不是站长工作页后'))
  assert.ok(enforcement.html.includes('多平台页签保活'))
  assert.ok(enforcement.html.includes('先把该平台执行页切为活动页签'))
  assert.ok(enforcement.html.includes('不要退出或重开整个 ego lite'))
  assert.ok(!enforcement.html.includes('X大互动插件管家'))
  assert.ok(legislative.html.includes('大互动插件调度专家'))
  assert.ok(judicial.html.includes('大互动插件调度专家'))
  assert.ok(!legislative.html.includes('X大互动插件管家'))
  assert.ok(!judicial.html.includes('X大互动插件管家'))
  assert.ok(enforcement.html.includes('2026-12-21 16:56'))
  assert.ok(enforcement.html.includes('历史上关闭多余页签的次数为 0'))
  assert.ok(enforcement.html.includes('t3 deepseek'))
  assert.ok(enforcement.html.includes('执行记录（16:48 汇总）'))
  assert.ok(enforcement.html.includes('大约有 104 次'))
  assert.ok(enforcement.html.includes('次数是下限，不是精确总数'))
  const enforcementMetaLintHtml = (() => {
    const execMarker = '<h3 id="执行记录'
    const cut = enforcement.html.indexOf(execMarker)
    const body = cut >= 0 ? enforcement.html.slice(0, cut) : enforcement.html
    return body.replace(/2026-12-21/g, '')
  })()
  assert.doesNotMatch(
    enforcementMetaLintHtml,
    /2026-\d{2}|截至|更正（|本篇|这一编|本页|本编|(?<!上)下文|下面|旧称对照/,
  )
  for (const section of sections) {
    if (section.id === 'enforcement') continue
    assert.doesNotMatch(
      section.html,
      /2026-\d{2}|截至|更正（|本篇|这一编|本页|本编|(?<!上)下文|下面|旧称对照/,
    )
  }
})