import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const dir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const jj = require('../../tools/x-reply-clipboard-extension/juejin/core.js')
const csdn = require('../../tools/x-reply-clipboard-extension/csdn/core.js')
const read = file => readFileSync(new URL(file, dir), 'utf8')

test('掘金按北京时间跨日累计，保留旧数据，签到和同一天补签去重', () => {
  const before = Date.parse('2026-12-20T15:59:00Z')
  const after = before + 120000
  let state = { checkinDay: '2026-12-19', pinDaily: { day: '2026-12-19', count: 2 }, articleDaily: { day: '2026-12-19', count: 3 } }
  for (const key of ['checkin', 'checkin', 'makeup', 'makeup']) {
    state.reportDays = jj.recordDay(state, key, before, '2026-12-17')
  }
  state = jj.completedState('pin', state, 'medium', before)
  state = jj.completedState('article', { ...state, articlePending: { mode: 'daily' } }, 'slow', before)
  state = jj.completedState('article', { ...state, articlePending: { mode: 'classic' } }, 'slow', after)
  const { PlatformBoard } = fixture()
  const lookup = date => PlatformBoard.report(jj.reportDays(state), date, ['checkin', 'makeup', 'pin', 'article', 'draft', 'legacy'].map(key => [key]))
  const report = lookup('2026-12-21')
  assert.equal(report.dates.length, 3)
  assert.deepEqual(report.day, { article: 1 })
  assert.deepEqual({ ...report.total }, { checkin: 2, makeup: 1, pin: 3, article: 1, draft: 1, legacy: 3 })
  assert.equal(lookup('2026-12-20').day.draft, 1)
  assert.equal(lookup('2026-12-18').day, null)
})

async function broadcast({ cookie = 'UserName=writer', remain = 1, fans = 3, fail = '' } = {}) {
  const calls = []
  const storage = { csdniaSettings: { username: 'writer', enabled: { broadcast: true }, content: 'test' } }
  const ctx = {
    CsdnInteractionCore: csdn, AbortSignal,
    document: { cookie, readyState: 'loading', addEventListener() {} },
    chrome: {
      storage: { local: { get: async () => structuredClone(storage) } },
      runtime: { sendMessage(message, done) {
        calls.push(message)
        if (message.type === 'csdnia-task-set') storage.csdniaSettings.enabled.broadcast = message.enabled
        done({ ok: true })
      } }
    },
    async fetch(url, opts) {
      const action = url.split('?')[0].split('/').at(-1)
      calls.push(action)
      assert.equal(opts.credentials, 'include')
      if (action === 'create') {
        assert.equal(storage.csdniaSettings.enabled.broadcast, false)
        if (fail === action) throw Error('offline')
      }
      const data = action === 'reminds' ? { allFansRemain: remain } : { allFansCount: fans }
      return { ok: true, status: 200, json: async () => fail === action ? { code: 403, message: '未登录' } : { code: 200, data } }
    }
  }
  const source = read('csdn/content.js').replace('  if (document.readyState', '  globalThis.run = runBroadcast; if (document.readyState')
  vm.runInNewContext(source, ctx)
  await Promise.all([ctx.run(), ctx.run()])
  const results = calls.filter(x => x.type === 'csdnia-task-cycle-complete')
  assert.equal(results.length, 1)
  assert.equal(results[0].disable, true)
  assert.equal(results[0].nextAt, 0)
  return { result: results[0], requests: calls.filter(x => typeof x === 'string') }
}

test('CSDN 无账号、账号不符、额度不明、无额度、无粉丝或登录过期时不提交', async () => {
  for (const input of [{ cookie: '' }, { cookie: 'UserName=other' }, { remain: null }, { remain: 0 }, { fans: 0 }, { fail: 'reminds' }, { fail: 'counts' }]) {
    const { result, requests } = await broadcast(input)
    assert.ok(!requests.includes('create'))
    assert.match(result.error, /未提交/)
    if (input.fail) assert.match(result.error, /403.*未登录/)
  }
})

test('CSDN 以接口结果核对会话，提交前暂停，结果不明不重复提交', async () => {
  for (const fail of ['', 'create']) {
    const { result, requests } = await broadcast({ fail })
    assert.deepEqual(requests, ['reminds', 'counts', 'create'])
    if (fail) assert.match(result.error, /提交未确认/)
    else assert.equal(result.result, 'success')
  }
})

test('CSDN 旧版失败重试升级后暂停，手动重新排班清除旧倒计时', async () => {
  const data = { csdniaSettings: { enabled: { broadcast: true } }, csdniaState: { broadcast: { lastResult: 'failed', nextAt: Date.now() + 900000, total: 4 } } }
  const ctx = { CsdnInteractionCore: csdn, chrome: { storage: { local: {
    get: async () => structuredClone(data),
    set: async patch => Object.assign(data, patch)
  } } } }
  vm.runInNewContext(read('csdn/background.js'), ctx)
  assert.equal((await ctx.kickCsdnScheduler()).skipped, 'previous-failure')
  assert.equal(data.csdniaSettings.enabled.broadcast, false)
  await ctx.saveCsdnTaskSetting('broadcast', true, 'writer')
  assert.equal(data.csdniaSettings.username, 'writer')
  await assert.rejects(ctx.saveCsdnTaskSetting('broadcast', true, 'other'), /核对/)
  await assert.rejects(ctx.saveCsdnTaskSetting('broadcast', true, ''), /核对/)
  assert.equal(data.csdniaSettings.username, 'writer')
  assert.equal(data.csdniaState.broadcast.nextAt, 0)
  assert.equal(data.csdniaState.broadcast.total, 4)
})

function fixture() {
  function node(tag) {
    const classes = new Set()
    return {
      tag, value: '', children: [], dataset: {}, attrs: {},
      classList: { add(name) { classes.add(name) }, toggle(name, on) { on ? classes.add(name) : classes.delete(name) }, contains: name => classes.has(name) },
      setAttribute(key, value) { this.attrs[key] = value },
      append(...items) { this.children.push(...items) },
      replaceChildren(...items) { this.children = items },
      addEventListener() {}, focus() {}
    }
  }
  const ctx = vm.createContext({ document: { createElement: node } })
  vm.runInContext(read('platformBoard.js'), ctx)
  vm.runInContext(read('panelShell.js'), ctx)
  return ctx
}

test('共用月历能跨年、切日、回到今天，自动刷新保留日期与累计展开状态', async () => {
  const ctx = fixture()
  vm.runInContext('Date.now = () => Date.parse("2027-01-01T05:00:00Z")', ctx)
  const board = ctx.PlatformBoard.create({ metrics: [['pin', '沸点']] })
  Object.assign(ctx, { core: jj, ui: { board, boardHint: {} }, task: '', modelReady: true })
  const source = read('juejin/content.js')
  vm.runInContext(source.slice(source.indexOf('  async function renderBoardData'), source.indexOf('  async function renderTaskCards')), ctx)
  const snapshot = { settings: { enabled: { checkin: true } }, state: { pinDaily: { day: '2026-12-19', count: 2 } } }
  await ctx.renderBoardData(snapshot)
  const [head, pop, , daily, hint, totals] = board.element.children
  const [, date, today, toggle] = head.children
  const [month, grid] = pop.children
  const value = target => target.children[0].children[1].textContent
  assert.equal(date.textContent, '2027-01-01')
  toggle.onclick()
  assert.equal(month.children[2].disabled, true)
  assert.equal(grid.children.at(-1).disabled, true)
  month.children[0].onclick()
  const cell = grid.children.find(item => item.textContent === '19')
  assert.ok(cell.classList.contains('has-report'))
  cell.onclick()
  assert.ok(pop.hidden)
  assert.equal(value(daily), '2')
  totals.open = true
  snapshot.state.pinDaily.count++
  await ctx.renderBoardData(snapshot)
  assert.equal(date.textContent, '2026-12-19')
  assert.equal(value(daily), '3')
  assert.ok(totals.open)
  today.onclick()
  assert.equal(value(daily), '—')
  assert.equal(value(totals.children[1]), '3')
  assert.match(hint.textContent, /暂无本机记录/)
})

test('各平台共用看板入口，导航、任务分组与运行中禁用开关可用', () => {
  const { PlatformBoard, XrcPanelShell } = fixture()
  const entries = JSON.parse(read('manifest.json')).content_scripts.filter(entry => entry.js.includes('panelShell.js'))
  assert.equal(entries.length, 5)
  for (const entry of entries) {
    assert.ok(entry.js.includes('platformBoard.js'))
    assert.ok(entry.js.some(file => read(file).includes('PlatformBoard.create(')))
  }
  for (const prefix of ['jjia', 'csdnia', 'xhsia']) {
    let view
    const nav = XrcPanelShell.navigation(prefix, '测试', next => { view = next })
    assert.deepEqual(nav.children.map(tab => tab.textContent), ['对话', '看板', '我的'])
    nav.children[1].onclick()
    assert.equal(view, 'board')
    const tasks = [...PlatformBoard.groupedTasks(nav, [{ id: 'a' }, { id: 'b' }], { b: true })]
    assert.deepEqual(tasks.map(item => item.id), ['b', 'a'])
    const { checkbox, card } = PlatformBoard.taskCard(prefix, tasks[0], '执行中', true, true)
    assert.ok(checkbox.disabled && checkbox.checked)
    assert.equal(card.dataset.taskCard, 'b')
  }
})

test('CSDN 跨北京时间零点按账号记录提交和异常，重复完成不增加旧累计', async () => {
  const ctx = fixture()
  const data = { csdniaState: { broadcast: { total: 17 } } }
  ctx.CsdnInteractionCore = csdn
  ctx.setTimeout = () => {}
  ctx.chrome = { storage: { local: {
    get: async () => structuredClone(data), set: async patch => Object.assign(data, structuredClone(patch))
  } } }
  vm.runInContext(read('csdn/background.js'), ctx)
  const event = { task: 'broadcast', result: 'success', username: 'a', eventId: 'a1', occurredAt: Date.parse('2026-12-20T15:59:00Z') }
  await ctx.completeCsdnTaskCycle(event)
  await ctx.completeCsdnTaskCycle(event)
  await ctx.completeCsdnTaskCycle({ ...event, eventId: 'b1', username: 'b', result: 'failed', occurredAt: event.occurredAt + 120000 })
  const { total, history } = csdn.normalizeState(data.csdniaState).broadcast
  assert.equal(total, 18)
  assert.equal(history.days['2026-12-20'].success, 1)
  assert.equal(history.days['2026-12-21'].failed, 1)
  const metrics = [['success'], ['failed']]
  const row = ctx.PlatformBoard.report(history.days, '2026-12-21', metrics, '@a')
  assert.equal(row.day, null)
  assert.equal(row.total.success, 1)
  assert.equal(row.total.failed, 0)
})

test('小红书回执与本地记账分离，可见性调整不发网络回执', () => {
  const ctx = fixture()
  const messages = []
  ctx.chrome = { runtime: { sendMessage: message => messages.push(message) } }
  ctx.XhsInteractionNote = { currentUserId: () => 'writer' }
  vm.runInContext(read('xhs/receipt.js'), ctx)
  ctx.XhsCommunityReceipt.report({ task: 'recommend-comment', result: 'success' })
  ctx.XhsCommunityReceipt.recordLocal('visibility')
  assert.deepEqual(messages.map(m => m.type), ['xhsia-board-record', 'xhsia-community-event', 'xhsia-board-record'])
  assert.equal(messages[0].id, messages[1].event.id)
  assert.equal(messages[0].account, 'writer')
  assert.equal(messages[1].event.accountHandle, '')
  assert.equal(messages[2].metric, 'visibility')
})

test('掘金旧数据只归本机，新签到和补签按账号去重', () => {
  const ctx = fixture()
  vm.runInContext(read('juejin/core.js'), ctx)
  const core = ctx.JuejinInteractionCore
  const state = { pinDaily: { day: '2026-12-18', count: 5 } }
  const now = Date.parse('2026-12-19T04:00:00Z')
  for (const user of ['alice', 'alice', 'bob']) {
    state.reportDays = core.recordDay(state, 'checkin', now, '', user)
    state.reportDays = core.recordDay(state, 'makeup', now, '2026-12-16', user)
  }
  const metrics = [['checkin'], ['pin'], ['makeup']]
  const all = ctx.PlatformBoard.report(state.reportDays, '2026-12-19', metrics)
  assert.equal(all.total.pin, 5)
  assert.equal(all.day.checkin, 2)
  assert.equal(all.day.makeup, 2)
  const alice = ctx.PlatformBoard.report(state.reportDays, '2026-12-18', metrics, '@alice')
  assert.equal(alice.day, null)
  assert.equal(alice.total.checkin, 1)
  assert.equal(alice.total.makeup, 1)
})

test('X 看板按当前账号显示，保留回关、紧凑累计和同步状态', () => {
  const ctx = fixture()
  const date = ctx.PlatformBoard.dayKey()
  const source = read('content.js')
  const metrics = source.match(/  const REPORT_METRICS = .*;/)[0]
  const functions = ['sumDailyCounts', 'formatCompactCount', 'showDailyReport', 'showUploadState']
    .map(name => source.match(new RegExp('  function ' + name + '\\([^]*?\\n  }'))[0]).join('\n')
  const container = ctx.document.createElement('section')
  const status = {}
  const panel = { querySelector: selector => selector === '.xrc-board-data' ? container : status }
  Object.assign(ctx, {
    dailyReports: [
      { accountHandle: 'first', date, counts: { follows: 10, followBacks: 2, comments: 1234 }, uploadedAt: 100 },
      { accountHandle: 'second', date, counts: { comments: 2 } }
    ],
    currentAccountHandle: () => '@First', reportBoards: new WeakMap()
  })
  vm.runInContext(metrics + '\n' + functions, ctx)
  ctx.showDailyReport(panel)
  const [, , , daily, , totals] = container.children
  assert.equal(daily.children[2].children[1].textContent, '12')
  assert.equal(totals.children[1].children[0].children[1].textContent, '1.2k')
  assert.match(status.textContent, /已自动同步/)
  ctx.currentAccountHandle = () => 'second'
  ctx.showDailyReport(panel)
  assert.equal(daily.children[0].children[1].textContent, '2')
  assert.equal(daily.children[2].children[1].textContent, '0')
  assert.match(status.textContent, /待自动同步/)
})

test('CSDN 未配置时回显登录账号，旧账号须明确切换，保留文案、对象和历史并取消排班', async () => {
  const data = { csdniaState: { broadcast: { total: 17 } } }
  const ctx = {
    CsdnInteractionCore: csdn,
    document: { cookie: 'UserName=aifs2025', readyState: 'loading', addEventListener() {} },
    chrome: { storage: { local: {
      get: async () => structuredClone(data), set: async patch => Object.assign(data, structuredClone(patch))
    } } }
  }
  const source = read('csdn/content.js').replace('  if (document.readyState', `
    Object.assign(globalThis, { ui, loadState, renderSettingsFields, useCurrentLogin, saveSettingsFromForm, checkAccount })
    if (document.readyState`)
  vm.runInNewContext(source, ctx)
  const ui = ctx.ui
  Object.assign(ui, { usernameInput: {}, accountHint: {}, useLogin: { dataset: {} }, audienceSelect: {}, contentInput: {}, statusLine: {} })
  await ctx.loadState()
  ctx.renderSettingsFields()
  assert.equal(ui.usernameInput.value, 'aifs2025')
  assert.equal(data.csdniaSettings, undefined)
  data.csdniaSettings = { enabled: { broadcast: true }, username: '2503_91389547', audience: 'active', content: '原文案' }
  await ctx.loadState()
  ctx.renderSettingsFields()
  assert.match(ui.accountHint.textContent, /aifs2025.*2503_91389547/)
  assert.equal(ui.useLogin.hidden, false)
  await ctx.saveSettingsFromForm()
  assert.match(ui.statusLine.textContent, /aifs2025.*2503_91389547/)
  assert.equal(data.csdniaSettings.username, '2503_91389547')
  ctx.document.cookie = 'UserName=another'
  await ctx.useCurrentLogin()
  assert.equal(data.csdniaSettings.username, '2503_91389547')
  ctx.document.cookie = 'UserName=aifs2025'
  ctx.renderSettingsFields()
  await ctx.useCurrentLogin()
  assert.equal(data.csdniaSettings.username, 'aifs2025')
  assert.equal(data.csdniaSettings.enabled.broadcast, false)
  assert.equal(data.csdniaSettings.content, '原文案')
  assert.equal(data.csdniaSettings.audience, 'active')
  assert.equal(data.csdniaState.broadcast.total, 17)
  ctx.renderSettingsFields()
  assert.equal(ui.useLogin.hidden, true)
  ctx.document.cookie = ''
  assert.throws(() => ctx.checkAccount('aifs2025'), /未识别登录账号/)
})
