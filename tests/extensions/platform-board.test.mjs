import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const dir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const jj = require('../../tools/x-reply-clipboard-extension/juejin/core.js')
const csdn = require('../../tools/x-reply-clipboard-extension/csdn/core.js')
const taxonomy = require('../../tools/x-reply-clipboard-extension/actionTaxonomy.js')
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
  const storage = { csdniaSettings: { username: 'writer', enabled: { broadcast: true }, content: csdn.DEFAULT_CONTENT } }
  const ctx = {
    CsdnInteractionCore: csdn, AbortSignal,
    document: { cookie, readyState: 'loading', addEventListener() {} },
    chrome: {
      storage: { local: { get: async () => structuredClone(storage) } },
      runtime: { sendMessage(message, done) {
        calls.push(message)
        if (message.type === 'csdnia-articles') {
          assert.equal(message.username, 'writer')
          return done({ ok: true, articles: fail === 'list' ? [] : [1, 2].map(id => 'https://blog.csdn.net/writer/article/details/' + id) })
        }
        if (message.type === 'csdnia-reserve') storage.reserved = true
        done({ ok: true })
      } }
    },
    async fetch(url, opts) {
      const action = url.split('?')[0].split('/').at(-1)
      calls.push(action)
      assert.equal(opts.credentials, 'include')
      if (action === 'create') {
        assert.equal(storage.csdniaSettings.enabled.broadcast, true)
        assert.ok(storage.reserved)
        const payload = JSON.parse(opts.body)
        assert.equal(payload.username, 'writer')
        assert.match(payload.content, /writer\/article\/details\/2/)
        assert.ok(!payload.content.includes(csdn.ARTICLE_SLOT))
        if (fail === 'quota') return { ok: false, status: 429, json: async () => ({ code: 429, message: '次数用完' }) }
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
  assert.ok(!results[0].disable)
  if (results[0].result === 'success' || results[0].needsReview) assert.equal(results[0].nextAt, 0)
  else assert.ok(results[0].nextAt > Date.now())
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

test('CSDN 以接口结果核对会话，提交前持久化防重标记，结果不明不重复提交', async () => {
  for (const fail of ['', 'create']) {
    const { result, requests } = await broadcast({ fail })
    assert.deepEqual(requests, ['reminds', 'counts', 'create'])
    if (fail) { assert.match(result.error, /提交未确认/); assert.ok(result.needsReview) }
    else assert.equal(result.result, 'success')
  }
})

test('CSDN 旧版结果不明时，恢复排班保留待核对记录，核对后仍须等待冷却并重新准备', async () => {
  const data = { csdniaSettings: { enabled: { broadcast: true, 'article-like': false, 'article-comment': false, follow: false } }, csdniaState: { broadcast: { lastResult: 'failed', nextAt: Date.now() + 900000, total: 4 } } }
  const ctx = { CsdnInteractionCore: csdn, chrome: { storage: { local: {
    get: async () => structuredClone(data),
    set: async patch => Object.assign(data, patch)
  } } } }
  vm.runInNewContext(read('platformScheduler.js') + read('csdn/background.js'), ctx)
  const blocked = await ctx.kickCsdnScheduler()
  assert.equal(blocked.task, '')
  assert.equal(data.csdniaSettings.enabled.broadcast, true)
  assert.equal(data.csdniaState.broadcast.total, 4)
  const nextAt = data.csdniaState.broadcast.nextAt
  await ctx.setCsdnSchedule(true, 'writer')
  assert.equal(data.csdniaSettings.username, 'writer')
  assert.equal(csdn.normalizeState(data.csdniaState).broadcast.needsReview, true)
  await assert.rejects(ctx.setCsdnSchedule(true, 'other'), /核对/)
  await assert.rejects(ctx.setCsdnSchedule(true, ''), /核对/)
  assert.equal(data.csdniaSettings.username, 'writer')
  await ctx.reviewCsdnTask('broadcast', 'writer')
  assert.equal(data.csdniaState.broadcast.needsReview, false)
  assert.equal(data.csdniaSettings.broadcastNeedsPreparation, true)
  assert.equal(data.csdniaState.broadcast.nextAt, nextAt)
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
      removeChild(child) { const index = this.children.indexOf(child); if (index >= 0) this.children.splice(index, 1); return child },
      replaceChildren(...items) { this.children = items },
      get firstChild() { return this.children[0] || null },
      addEventListener(type, fn) { this[type] = fn }, focus() {}
    }
  }
  const ctx = vm.createContext({ document: { createElement: node } })
  vm.runInContext(read('actionTaxonomy.js'), ctx)
  vm.runInContext(read('platformBoard.js'), ctx)
  vm.runInContext(read('panelShell.js'), ctx)
  return ctx
}

test('共用月历能跨年、切日、回到今天，自动刷新保留日期与累计视图', async () => {
  const ctx = fixture()
  vm.runInContext('Date.now = () => Date.parse("2027-01-01T05:00:00Z")', ctx)
  const board = ctx.PlatformBoard.create({ metrics: [['pin', '沸点']] })
  Object.assign(ctx, { core: jj, accountHandle: () => "123", ui: { board, boardHint: {} }, task: '', modelReady: true })
  const source = read('juejin/content.js')
  vm.runInContext(source.slice(source.indexOf('  async function renderBoardData'), source.indexOf('  function renderTaskCards')), ctx)
  const snapshot = { settings: { enabled: { checkin: true } }, state: { reportDays: { '2026-12-19': { accounts: { '@123': { pin: 2 }, '@456': { pin: 7 } } } } } }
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
  head.children[4].onclick()
  assert.equal(totals.hidden, false)
  assert.equal(daily.hidden, true)
  snapshot.state.reportDays['2026-12-19'].accounts['@123'].pin++
  await ctx.renderBoardData(snapshot)
  assert.equal(date.textContent, '2026-12-19')
  assert.equal(value(daily), '3')
  assert.equal(totals.hidden, false)
  assert.equal(board.total.pin, 3)
  today.onclick()
  assert.equal(totals.hidden, true)
  assert.equal(value(daily), '—')
  assert.equal(value(totals.children[1]), '3')
  assert.match(hint.textContent, /暂无本机记录/)
  toggle.onclick()
  board.update(snapshot.state.reportDays, '@456')
  assert.equal(board.total.pin, 7)
  assert.ok(pop.hidden)
  board.update(snapshot.state.reportDays, '')
  assert.equal(board.total, null)
  assert.equal(snapshot.state.reportDays['2026-12-19'].accounts['@123'].pin, 3)
})

test('各平台共用看板入口和导航可用', () => {
  const { PlatformBoard, XrcPanelShell } = fixture()
  const entries = JSON.parse(read('manifest.json')).content_scripts.filter(entry => entry.js.includes('panelShell.js'))
  assert.equal(entries.length, 8)
  for (const entry of entries) {
    assert.ok(entry.js.includes('platformBoard.js'))
    assert.ok(entry.js.some(file => read(file).includes('PlatformBoard.create(')))
  }
  for (const prefix of ['jjia', 'csdnia', 'xhsia', 'ghia', 'zhia', 'tia']) {
    let view
    const nav = XrcPanelShell.navigation(prefix, '测试', next => { view = next })
    assert.deepEqual(nav.children.map(tab => tab.textContent), ['对话', '看板', '我的'])
    nav.children[1].onclick()
    assert.equal(view, 'board')
  }
})

test('共享任务卡按排班分组，保留展开、频率、执行限制和最新回调', async () => {
  const { document, PlatformBoard } = fixture()
  const list = document.createElement('div')
  const tasks = [{ id: 'a', label: '签到' }, { id: 'b', label: '发布', category: '发帖', hasPace: true }]
  const events = []
  const enabled = { b: true }
  function render(locked) {
    PlatformBoard.taskCards(list, tasks, enabled, task => ({
      status: locked ? '执行中' : '待执行', disabled: locked, pace: 'slow',
      onRun: () => events.push([task.id, locked]),
      onPace: (value, label) => events.push([value, label]),
      onToggle(value) { enabled[task.id] = value; render(false) }
    }))
  }
  render(true)
  const [heading, card, other, plain] = list.children
  assert.equal(heading.textContent, '已排班 · 1')
  assert.equal(other.textContent, '未排班 · 1')
  assert.equal(card.dataset.taskCard, 'b')
  assert.equal(plain.children[1].children[2].children.length, 1)
  const [toggle, details] = card.children
  const checkbox = toggle.children[0]
  const [pace, run] = details.children[2].children
  assert.ok(checkbox.checked && checkbox.disabled && run.disabled)
  assert.equal(details.children[0].children[0].children[1].textContent, '发帖')
  details.open = true
  render(false)
  assert.equal(list.children[1], card)
  assert.ok(details.open && !run.disabled && !checkbox.disabled)
  const select = pace.children[0]
  assert.equal(select.value, 'slow')
  select.value = 'fast'
  select.onchange()
  run.onclick()
  assert.deepEqual(events, [['fast', '快'], ['b', false]])
  checkbox.checked = false
  await checkbox.onchange()
  assert.equal(list.children[0].textContent, '未排班 · 2')
  assert.equal(list.children[2], card)
  assert.ok(details.open && !checkbox.checked)
})

test('X 和标准任务卡共用尺寸，平台适配层不再组装独立操作栏', () => {
  const frame = read('panelFrame.css')
  for (const key of ['columns', 'gap', 'padding', 'radius', 'height']) {
    const token = 'var(--ia-task-' + key + ')'
    assert.ok(frame.includes(token) && read('content.css').includes(token))
  }
  for (const file of ['juejin/content', 'xhs/studio', 'csdn/content']) {
    assert.match(read(file + '.js'), /PlatformBoard\.taskCards\(/)
    assert.doesNotMatch(read(file + '.css'), /-task-(card|switch|run|pace)/)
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
  vm.runInContext(read('platformScheduler.js') + read('csdn/background.js'), ctx)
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
  vm.runInContext(read('platformReceipt.js') + read('xhs/receipt.js'), ctx)
  ctx.XhsCommunityReceipt.report({ task: 'recommend-comment', result: 'success' })
  ctx.XhsCommunityReceipt.recordLocal('visibility')
  assert.deepEqual(messages.map(m => m.type), ['xhsia-board-record', 'xhsia-community-event', 'xhsia-board-record'])
  assert.equal(messages[0].id, messages[1].event.id)
  assert.equal(messages[0].account, 'writer')
  assert.equal(messages[1].event.accountHandle, 'writer')
  assert.equal(messages[2].metric, 'visibility')
})

test('掘金旧数据只归本机，新签到和补签按账号去重', () => {
  const ctx = fixture()
  vm.runInContext(read('actionTaxonomy.js') + read('juejin/core.js'), ctx)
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
  const daily = container.children.find(node => node.className.startsWith('ia-counts'))
  const totals = container.children.find(node => node.className === 'ia-totals')
  assert.equal(daily.children[2].children[1].textContent, '12')
  assert.equal(totals.children[1].children[0].children[1].textContent, '1.2k')
  assert.match(status.textContent, /已自动同步/)
  ctx.currentAccountHandle = () => 'second'
  ctx.showDailyReport(panel)
  assert.equal(daily.children[0].children[1].textContent, '2')
  assert.equal(daily.children[2].children[1].textContent, '0')
  assert.match(status.textContent, /待自动同步/)
  ctx.currentAccountHandle = () => ''
  ctx.showDailyReport(panel)
  assert.equal(daily.children[0].children[1].textContent, '—')
  assert.equal(ctx.dailyReports.length, 2)
  assert.doesNotMatch(read('platformBoard.js'), /统计账号|本机全部账号/)
})

test('CSDN 未配置时回显登录账号，切号后仅显示当前会话，保留文案、对象和历史并取消排班', async () => {
  const data = { csdniaState: { broadcast: { total: 17 } } }
  const ctx = {
    CsdnInteractionCore: csdn,
    document: { cookie: 'UserName=aifs2025', readyState: 'loading', addEventListener() {} },
    chrome: { storage: { local: {
      get: async () => structuredClone(data), set: async patch => Object.assign(data, structuredClone(patch))
    } } }
  }
  const source = read('csdn/content.js').replace('  if (document.readyState', `
    Object.assign(globalThis, { ui, loadState, pausePreviousSchedule, renderSettingsFields, saveSettingsFromForm, checkAccount, prepareBroadcast })
    if (document.readyState`)
  vm.runInNewContext(source, ctx)
  const ui = ctx.ui
  Object.assign(ui, { accountHint: {}, audienceSelect: {}, statusLine: {} })
  await ctx.loadState()
  ctx.renderSettingsFields()
  assert.equal(ui.accountHint.textContent, '当前登录：aifs2025')
  assert.equal(data.csdniaSettings, undefined)
  data.csdniaSettings = { enabled: { broadcast: true }, username: '2503_91389547', audience: 'active', content: '原文案' }
  await ctx.loadState()
  ctx.renderSettingsFields()
  assert.match(ui.accountHint.textContent, /aifs2025.*重新排班/)
  assert.doesNotMatch(ui.accountHint.textContent, /2503_91389547/)
  assert.doesNotMatch(source, /usernameInput|useCurrentLogin/)
  ctx.chrome.runtime = { sendMessage(message, respond) {
    assert.equal(message.type, 'csdnia-pause-previous')
    assert.equal(message.previous, '2503_91389547')
    data.csdniaSettings = csdn.normalizeSettings({ ...data.csdniaSettings, scheduleEnabled: false, broadcastNeedsPreparation: true })
    respond({ ok: true })
  } }
  await ctx.pausePreviousSchedule()
  assert.equal(data.csdniaSettings.enabled.broadcast, false)
  assert.equal(data.csdniaSettings.username, '2503_91389547')
  await ctx.saveSettingsFromForm()
  assert.equal(data.csdniaSettings.username, 'aifs2025')
  assert.equal(data.csdniaSettings.scheduleEnabled, false)
  assert.equal(data.csdniaSettings.broadcastNeedsPreparation, true)
  assert.equal(data.csdniaSettings.enabled.broadcast, false)
  assert.equal(data.csdniaSettings.content, '原文案')
  assert.equal(data.csdniaSettings.audience, 'active')
  assert.equal(data.csdniaState.broadcast.total, 17)
  ctx.renderSettingsFields()
  assert.equal(ui.accountHint.textContent, '当前登录：aifs2025')
  ctx.chrome.runtime = { sendMessage(message, respond) {
    assert.equal(message.type, 'csdnia-articles')
    assert.equal(message.username, 'aifs2025')
    ctx.document.cookie = 'UserName=another'
    respond({ ok: true, articles: [] })
  } }
  await assert.rejects(ctx.prepareBroadcast({ username: 'aifs2025', content: csdn.DEFAULT_CONTENT }), /不一致/)
  ctx.document.cookie = ''
  assert.throws(() => ctx.checkAccount('aifs2025'), /未识别登录账号/)
})

test('CSDN 排班读不到文章时暂停且不提交', async () => {
  const { result, requests } = await broadcast({ fail: 'list' })
  assert.match(result.error, /不足两篇/)
  assert.deepEqual(requests, [])
})

test('平台共用对话组件，消息按内容排布，输入与发送等高', () => {
  const { document, XrcPanelShell } = fixture()
  const view = document.createElement('div')
  const values = []
  const { thread, chips, input, send } = XrcPanelShell.chat(view, '输入', value => values.push(value))
  input.value = '你好'
  input.keydown({ key: 'Enter', isComposing: true })
  input.keydown({ key: 'Enter', shiftKey: true })
  assert.deepEqual(values, [])
  input.keydown({ key: 'Enter', preventDefault() {} })
  assert.deepEqual(values, ['你好'])
  assert.equal(input.value, '')
  assert.ok(view.classList.contains('ia-chat'))
  assert.equal(thread.attrs.role, 'log')
  assert.equal(view.children[0], thread)
  assert.equal(view.children[1], chips)
  assert.deepEqual(view.children[2].children, [input, send])
  assert.equal(send.type, 'button')
  assert.equal(input.placeholder, '输入')
  for (const path of ['xhs/studio.js', 'csdn/content.js', 'juejin/content.js']) assert.ok(read(path).includes('XrcPanelShell.chat('))
  const css = read('panelFrame.css')
  assert.match(css, /ia-chat-log \{[^}]*grid-auto-rows: max-content/)
  assert.match(css, /ia-chat-compose > :is\(button, textarea\) \{ height: 52px/)
  assert.match(css, /ia-chat-actions button \{[^}]*height: 28px/)
  assert.doesNotMatch(read('xhs/studio.css'), /\n  height: min\(620px/)
})

test('CSDN 列表请求被拦截后只读取当前账号已打开的博客主页', async () => {
  const sent = []
  const home = csdn.blogUrl('writer')
  const ctx = {
    CsdnInteractionCore: csdn, AbortSignal,
    fetch: async () => ({ ok: false, status: 521 }),
    chrome: { tabs: {
      query: async () => [{ id: 1, url: home + '2' }, { id: 2, url: home + '/article/details/1' }, { id: 3, url: home + '?spm=test' }],
      sendMessage: async (id, message) => {
        sent.push([id, message.username])
        return { articles: [home + '/article/details/2'] }
      }
    } }
  }
  vm.runInNewContext(read('platformScheduler.js') + read('csdn/background.js'), ctx)
  assert.deepEqual(await ctx.readCsdnArticles('writer'), [home + '/article/details/2'])
  assert.deepEqual(sent, [[3, 'writer']])
  await assert.rejects(ctx.readCsdnArticles('other'), /打开/)
})

test('掘金接入共享任务卡，运行中、每日上限和中断反馈随看板刷新', () => {
  const ctx = fixture()
  const list = ctx.document.createElement('div')
  Object.assign(ctx, { core: jj, running: false, ui: { taskCards: list } })
  const source = read('juejin/content.js')
  vm.runInContext(source.slice(source.indexOf('  function taskStatusText'), source.indexOf('  // 整框状态边')), ctx)
  const settings = jj.normalizeSettings({ enabled: { articleLike: true } })
  const writing = { enabled: { pin: true, article: true } }
  const today = jj.dayKey()
  assert.match(ctx.taskStatusText('pin', writing, { pinDaily: { day: today, count: 1 } }), /今日已发布 1\/2 · 待执行/)
  assert.match(ctx.taskStatusText('article', writing, { articleDaily: { day: today, count: 1 } }), /今日已存草稿 1\/1 · 今日已达上限/)
  const state = { feedRun: { task: 'articleLike', dispatch: Date.now() } }
  ctx.renderTaskCards({ settings, state })
  const card = list.children.find(node => node.dataset.taskCard === 'articleLike')
  const details = card.children.find(node => node.className === 'ia-task-body')
  const run = details.children[2].children.find(node => node.dataset.taskRun === 'articleLike')
  assert.equal(card.dataset.running, 'true')
  assert.equal(run.disabled, true)
  state.feedRun.dispatch -= 121000
  state.articleLikeDaily = { day: jj.dayKey(), count: 10 }
  ctx.renderTaskCards({ settings, state })
  assert.equal(card.dataset.running, 'false')
  assert.match(details.children[0].children[1].textContent, /今日已达上限/)
  assert.match(details.children[0].children[2].textContent, /中断/)
  assert.equal(run.disabled, true)
})

test('CSDN 额度不足延后检查，明确未提交的旧失败可恢复，整站暂停后不会重启', async () => {
  for (const input of [{ remain: 0 }, { fail: 'quota' }]) {
    const { result } = await broadcast(input)
    assert.equal(result.needsReview, false)
    assert.equal(result.result, 'limited')
    assert.ok(result.nextAt > Date.now() + 5 * 3600000)
  }
  const failed = { broadcast: { lastResult: 'failed', lastError: '未提交：文章列表不可用' } }
  const off = { enabled: { broadcast: false }, username: 'writer' }
  const migrated = csdn.normalizeSettings(off, failed)
  assert.equal(migrated.enabled.broadcast, true)
  migrated.scheduleEnabled = false
  assert.equal(csdn.normalizeSettings(migrated, failed).enabled.broadcast, false)
  assert.equal(csdn.normalizeSettings(off, {}).enabled.broadcast, true)
})

test('CSDN 调度遵守重试时间，结果不明或已提交都不能自动重复群发', async () => {
  const ctx = fixture()
  const data = { csdniaSettings: { username: 'writer', enabled: { broadcast: true, 'article-like': false, 'article-comment': false, follow: false } } }
  ctx.CsdnInteractionCore = csdn
  ctx.setTimeout = () => {}
  ctx.chrome = { storage: { local: { get: async () => structuredClone(data), set: async patch => Object.assign(data, patch) } } }
  vm.runInContext(read('platformScheduler.js') + read('csdn/background.js'), ctx)
  const nextAt = Date.now() + 900000
  await ctx.completeCsdnTaskCycle({ task: 'broadcast', result: 'failed', nextAt, error: '未提交：读取失败' })
  const due = now => csdn.shouldRun('broadcast', data.csdniaSettings, data.csdniaState, now)
  assert.equal(data.csdniaSettings.enabled.broadcast, true)
  assert.equal(due(nextAt - 1), false)
  assert.equal(due(nextAt), true)
  await ctx.updateCsdnTaskActivity({ task: 'broadcast', running: true })
  const request = { username: 'writer', content: csdn.DEFAULT_CONTENT, audience: 'all', manual: true }
  await assert.rejects(ctx.reserveCsdnSubmission(request), /核对/)
  data.csdniaState.broadcast.nextAt = 0
  await ctx.reserveCsdnSubmission(request)
  assert.equal(due(nextAt), false)
  await ctx.completeCsdnTaskCycle({ task: 'broadcast', result: 'failed', needsReview: true })
  assert.ok(data.csdniaSettings.enabled.broadcast)
  assert.equal(due(nextAt + 10000000), false)
  await ctx.reviewCsdnTask('broadcast', 'writer')
  assert.equal(due(nextAt), false)
  await ctx.reviewCsdnTask('broadcast', 'writer', { ...request, prepare: true })
  assert.equal(due(nextAt), true)
  await ctx.completeCsdnTaskCycle({ task: 'broadcast', result: 'success' })
  assert.equal(due(nextAt), false)
  assert.equal(csdn.shouldRun('article-like', data.csdniaSettings, data.csdniaState, nextAt), true)
})

test('新平台配置默认全量排班，旧单项关闭失效，旧整站停止保留，掘金旧高频配置也只写草稿', () => {
  const xhs = require('../../tools/x-reply-clipboard-extension/xhs/tasks.js')
  for (const core of [jj, xhs, csdn]) {
    const first = core.TASKS[0].id
    for (const task of core.TASKS) assert.equal(core.normalizeSettings().enabled[task.id], true)
    assert.equal(core.normalizeSettings({ enabled: { [first]: false } }).enabled[first], true)
    const enabled = Object.fromEntries(core.TASKS.map(task => [task.id, false]))
    assert.equal(core.normalizeSettings({ enabled }).scheduleEnabled, false)
    assert.equal(core.normalizeSettings({ enabled, scheduleEnabled: true }).enabled[first], true)
  }
  const settings = jj.normalizeSettings({ mode: 'classic' })
  assert.equal(settings.mode, undefined)
  assert.equal(jj.shouldRun('article', settings, { articleDaily: { day: jj.dayKey(), count: 3 } }), false)
  const content = read('juejin/content.js')
  assert.doesNotMatch(content, /运行模式|publishArticle|确定并发布|publish-popup|jjia-mode-choice/)
  assert.match(content, /core.draftSavedStatus/)
})

test('掘金文章先等编辑器就绪并写入正文再填标题，Markdown 与富文本均可保存', async () => {
  const source = read('juejin/content.js')
  const code = source.slice(source.indexOf('  function escapeArticleHtml('), source.indexOf('  async function finishTask('))
  for (const mode of ['markdown', 'rich']) {
    for (const saved of [false, true]) {
      const events = []
      let markdownValue = ''
      let richHtml = ''
      const rich = {
        isContentEditable: true,
        getAttribute: () => '',
        get textContent() { return richHtml.replace(/<[^>]*>/g, '').trim() },
        set innerHTML(value) { richHtml = value },
        dispatchEvent() {}
      }
      const markdown = { getValue: () => markdownValue, setValue: value => { markdownValue = value } }
      const ctx = vm.createContext({
        core: jj,
        status() {},
        wait: async () => {},
        isSiteActive: async () => true,
        title: { value: '' },
        generate: async () => ({ title: '测试标题', body: '正文 **加粗**', sourceId: 'source' }),
        load: async () => ({ settings: { enabled: { article: true } } }),
        setInput(node, value) { events.push('title'); node.value = value },
        setMarkdown: async value => {
          if (mode !== 'markdown') return false
          events.push('body')
          markdown.setValue(value)
          return true
        },
        q(selector) {
          if (selector.startsWith('input.title-input')) return ctx.title
          if (selector === '.CodeMirror') return mode === 'markdown' ? { CodeMirror: markdown } : null
          if (selector === '.rich-text-editor-content') return mode === 'rich' ? rich : null
          if (selector === '.editor-header .status-text') return { textContent: saved ? '保存成功' : '保存中...' }
          return null
        },
        updateBackground(message) { events.push(message.type) },
        finishTask(task, target) { events.push(target); events.push('finish') },
        location: { assign(url) { events.push(url) } },
        Event: class { constructor(type, opts) { this.type = type; this.opts = opts } },
        InputEvent: class { constructor(type, opts) { this.type = type; this.opts = opts } }
      })
      vm.runInContext(code, ctx)
      await ctx.articlePost('claim')
      if (mode === 'markdown') assert.equal(markdownValue, '正文 **加粗**')
      else assert.match(richHtml, /<p>正文 <strong>加粗<\/strong><\/p>/)
      assert.equal(ctx.title.value, '测试标题')
      assert.ok(events.indexOf('jjia-mark-pending') < events.indexOf('title'))
      assert.ok(events.indexOf('body') < events.indexOf('title') || mode === 'rich')
      const writtenEvents = mode === 'markdown' ? ['body'] : []
      const savedEvents = saved ? ['saved-draft', 'finish', 'https://juejin.cn/editor/drafts?v=2'] : []
      assert.deepEqual(events, [...writtenEvents, 'jjia-mark-pending', 'title', ...savedEvents])
    }
  }
})

test('掘金文章编辑器未就绪或正文写入失败时不动标题，避免产生空草稿', async () => {
  const source = read('juejin/content.js')
  const code = source.slice(source.indexOf('  function escapeArticleHtml('), source.indexOf('  async function finishTask('))
  for (const scenario of ['not-ready', 'write-failed']) {
    const events = []
    const title = { value: '' }
    let markdownEmpty = true
    const markdown = { getValue: () => markdownEmpty ? '' : '正文', setValue: () => {} }
    const markdownObject = { CodeMirror: markdown }
    const ctx = vm.createContext({
      core: jj,
      status() {},
      wait: async () => {},
      isSiteActive: async () => true,
      generate: async () => ({ title: '测试标题', body: '正文', sourceId: 'source' }),
      load: async () => ({ settings: { enabled: { article: true } } }),
      setInput(node, value) { events.push('title'); node.value = value },
      setMarkdown: async () => { events.push('body'); return false },
      q(selector) {
        if (selector.startsWith('input.title-input')) return scenario === 'not-ready' ? null : title
        if (selector === '.CodeMirror') return scenario === 'not-ready' ? null : markdownObject
        if (selector === '.rich-text-editor-content') return null
        return null
      },
      updateBackground(message) { events.push(message.type) },
      finishTask() { events.push('finish') },
      location: { assign() {} },
      Event: class {},
      InputEvent: class {}
    })
    vm.runInContext(code, ctx)
    await assert.rejects(ctx.articlePost('claim'), scenario === 'not-ready' ? /编辑器尚未就绪/ : /编辑器未写入/)
    assert.equal(title.value, '')
    assert.ok(!events.includes('title'))
    assert.ok(!events.includes('jjia-mark-pending'))
    assert.deepEqual(events, scenario === 'not-ready' ? [] : ['body'])
  }
})

test('掘金 Markdown 转富文本保留标题、列表、加粗、行内代码和链接', () => {
  const source = read('juejin/content.js')
  const ctx = vm.createContext({})
  vm.runInContext(source.slice(source.indexOf('  function escapeArticleHtml('), source.indexOf('  async function articlePost(')), ctx)
  const html = ctx.markdownToHtml('## 小标题\n\n第一段 **加粗** 和 `代码`，见 [链接](https://example.com/a)。\n\n- 第一项\n- 第二项\n\n> 引用\n\n```js\nlet a = 1\n```')
  assert.match(html, /<h2>小标题<\/h2>/)
  assert.match(html, /<p>第一段 <strong>加粗<\/strong> 和 <code>代码<\/code>，见 <a href="https:\/\/example\.com\/a">链接<\/a>。<\/p>/)
  assert.match(html, /<ul><li>第一项<\/li><li>第二项<\/li><\/ul>/)
  assert.match(html, /<blockquote><p>引用<\/p><\/blockquote>/)
  assert.match(html, /<pre><code>let a = 1<\/code><\/pre>/)
})

test('运行动态只从共享调度与任务状态推导，不因标签页本地状态来回写入', () => {
  const juejin = read('juejin/content.js')
  const juejinNote = juejin.slice(juejin.indexOf('  function noteJuejinActivity('), juejin.indexOf('  async function refreshPanel('))
  assert.doesNotMatch(juejinNote, /statusNode|statusLine|running && task/)
  assert.match(juejinNote, /scheduler\?\.activeTask && scheduler\?\.running/)
  const xhs = read('xhs/studio.js')
  const xhsNote = xhs.match(/^    function noteActivity\(\) \{[^]*?^    \}/m)[0]
  assert.doesNotMatch(xhsNote, /facts/)
  assert.match(xhsNote, /data\.scheduler\?\.activeTask && data\.scheduler\?\.running/)
  const github = read('github/content.js')
  const githubNote = github.slice(github.indexOf('  function noteActivity('), github.indexOf('  async function refresh('))
  assert.doesNotMatch(githubNote, /busy\.size|selected/)
  const csdn = read('csdn/content.js')
  const csdnNote = csdn.slice(csdn.indexOf('  function noteCsdnActivity('), csdn.indexOf('  async function refreshPanel('))
  assert.doesNotMatch(csdnNote, /running \|\||pendingConfirm/)
  assert.match(csdnNote, /scheduler\?\.running && scheduler\?\.activeTask === TASK_ID/)
})

for (const [platform, name] of [['juejin', 'Juejin'], ['xhs', 'Xhs'], ['csdn', 'Csdn']]) {
  test(platform + ' 不用缓存账号续期，切换登录后只发当前账号', async () => {
    const requests = []
    const cleared = []
    const ctx = vm.createContext({
      chrome: {
        runtime: { sendMessage: message => requests.push(message) },
        alarms: { clear: key => cleared.push(key) },
        storage: { local: {
          get: async key => ({ [key]: { secret: 'test', accountHandle: 'old', deviceId: 'device-001', queue: [] } }),
          set: async () => {},
        } },
      },
      fetch: async (_, options) => { requests.push(JSON.parse(options.body)); return { ok: true } },
    })
    vm.runInContext(read('platformReceipt.js') + read(platform + '/receipt.js'), ctx)
    const receipt = ctx[name + 'CommunityReceipt']
    receipt.install()
    assert.deepEqual(cleared, [receipt.HEARTBEAT_MESSAGE])
    for (const value of ['', ' ', undefined, '@default', 'unknown', 'null', '0']) {
      receipt.heartbeat(value)
      assert.equal((await receipt.heartbeatFromBackground(value)).skipped, true)
    }
    await receipt.saveSecret('test')
    assert.equal(requests.length, 0)
    await receipt.heartbeatFromBackground('writer')
    await receipt.heartbeatFromBackground('')
    await receipt.heartbeatFromBackground('@next')
    assert.deepEqual(requests.map(r => r.accountHandle), ['writer', 'next'])
  })
}

test('小红书主站和创作页延迟加载本人入口后上报，退出后上报登录失效', () => {
  for (const hostname of ['www.xiaohongshu.com', 'creator.xiaohongshu.com']) {
    let self = null
    const messages = []
    let retry, tick
    const ctx = vm.createContext({
      document: { location: { hostname }, querySelector: selector => {
        assert.match(selector, hostname.startsWith('creator') ? /user_avatar/ : /li\.user/)
        return self
      } },
      chrome: { runtime: { sendMessage: message => messages.push(message) } },
      setTimeout: fn => { retry = fn },
      setInterval: fn => { tick = fn },
    })
    vm.runInContext(read('xhs/note.js'), ctx)
    vm.runInContext(read('platformReceipt.js') + read('xhs/receipt.js'), ctx)
    ctx.XhsCommunityReceipt.startPageHeartbeat()
    assert.deepEqual(messages.map(m => [m.accountHandle, m.attention]), [['', 'login']])
    self = { closest: () => ({ getAttribute: () => '/user/profile/abc123' }) }
    retry()
    self = null
    tick()
    assert.deepEqual(messages.map(m => [m.accountHandle, m.attention]), [['', 'login'], ['abc123', ''], ['', 'login']])
  }
})

test('单个缩小按钮只收起当前面板，点击小块或工具栏恢复且保留尺寸', () => {
  const { XrcPanelShell: shell, document } = fixture()
  const panel = document.createElement('section')
  panel.querySelector = () => panel.children.find(item => item.className.includes('ia-frame-launcher'))
  shell.applyFrame(panel, { width: 422, height: 530 })
  const button = shell.sizeButton(panel, 'icon')
  assert.equal(button.attrs['aria-label'], '缩小面板')
  button.onclick()
  assert.equal(panel.dataset.iaMinimized, 'true')
  const launcher = panel.children[0]
  assert.equal(launcher.attrs['aria-label'], '展开大互动智能体')
  launcher.onclick()
  assert.equal(panel.dataset.iaMinimized, undefined)
  button.onclick()
  assert.equal(panel.children.length, 1)
  assert.equal(shell.restore(panel), true)
  assert.equal(panel.dataset.xrcAgentWidth, '422')
  assert.equal(panel.dataset.xrcAgentHeight, '530')
  for (const file of ['juejin/content.js', 'csdn/content.js', 'xhs/studio.js']) {
    assert.match(read(file), /\.sizeButton\(/)
    assert.doesNotMatch(read(file), /ui\.collapse/)
  }
})

test('首页状态气泡随任务原位更新，不重复追加或改变历史阅读位置', () => {
  const { XrcPanelShell: shell } = fixture()
  let count = 0
  const thread = {
    scrollTop: 30, scrollHeight: 400, clientHeight: 120,
    querySelector() { return this.lastElementChild },
    append(row) { this.lastElementChild = row; count++ },
  }
  const labels = { checkin: '每日签到' }
  const running = shell.taskSentence({ running: true, activeTask: 'checkin' }, labels, true)
  assert.match(running, /正在执行.*每日签到/)
  shell.liveMessage(thread, running)
  shell.liveMessage(thread, running)
  shell.liveMessage(thread, shell.taskSentence({ waiting: '等待登录' }, labels, true))
  assert.match(thread.lastElementChild.textContent, /等待登录/)
  assert.equal(count, 1)
  assert.equal(thread.scrollTop, 30)
  assert.match(shell.taskSentence({}, labels, false), /待命/)
})

test('回复私信归入对话类候选任务卡，保留风险提示与排序', () => {
  const src = read('content.js')
  assert.equal(taxonomy.categoryOf('x', 'reply-dm').id, 'talk')
  assert.match(src, /\["reply-dm", "回复私信"\]/)
  assert.match(src, /每轮最多检查 10 个个人会话.*打开会话可能标为已读/)
  assert.doesNotMatch(src, /manualOnly: true/)
  assert.match(src, /row\.draggable = phase !== "now"/)
  assert.doesNotMatch(src, /xrcScheduleEnabled|xrcLibraryEnable/)
  assert.doesNotMatch(src, /<h4>单独启动|✉/)
})

test('任务边框只跟随所属任务，派发、排队、运行、超时、冷却、完成切换保留节点', () => {
  const { document, PlatformBoard } = fixture()
  const list = document.createElement('div')
  const scheduler = { activeTask: 'a', dispatchedAt: Date.now() }
  const model = { scheduler, status: '待执行' }
  const render = () => PlatformBoard.taskCards(list, [{ id: 'a' }, { id: 'b' }], { a: true, b: true }, () => model)
  render()
  const [, a, b] = list.children
  const [, details, orbit, dots] = a.children
  const status = card => card.children[1].children[0].children[1].textContent
  const run = details.children[2].children[0]
  assert.equal(dots.children.length, 6)
  assert.equal(a.dataset.pulse, 'waiting')
  assert.equal(status(a), '等待页面响应')
  assert.equal(run.disabled, true)
  assert.match(status(b), /排队中/)
  scheduler.running = true
  render()
  assert.equal(a.dataset.pulse, 'running')
  assert.equal(b.dataset.pulse, 'waiting')
  scheduler.running = false
  scheduler.dispatchedAt -= 121000
  render()
  assert.equal(a.dataset.pulse, 'stopped')
  assert.match(status(a), /超时/)
  assert.equal(run.disabled, false)
  scheduler.activeTask = ''
  scheduler.waiting = '未打开页面'
  render()
  assert.match(status(a), /未打开页面/)
  model.nextAt = Date.now() + 60000
  model.status = '下次 1 分钟'
  render()
  assert.equal(status(a), '下次 1 分钟')
  model.completed = true
  render()
  assert.equal(a.dataset.pulse, 'idle')
  assert.equal(list.children[1].children[2], orbit)
  assert.equal(list.children[1].children[3], dots)
})

test('小红书发布失败、限流和成功分别显示，评论进度不串到其他卡', () => {
  const ctx = fixture()
  for (const file of ['actionTaxonomy.js', 'xhs/tasks.js', 'xhs/poster.js']) vm.runInContext(read(file), ctx)
  const source = read('xhs/studio.js')
  vm.runInContext(source.slice(source.indexOf('  function timeLeft'), source.indexOf('  function statusSentence')), ctx)
  const api = ctx.XhsInteractionTasks
  const list = ctx.document.createElement('div')
  const data = { settings: api.defaultSettings(), state: api.normalizeState({}), scheduler: {}, facts: { task: 'comment', running: true, status: '正在读取正文' } }
  for (const [result, pulse, label] of [['login', 'stopped', '登录'], ['rate-limit', 'waiting', '频繁'], ['published', 'waiting', '已发布']]) {
    Object.assign(data.state.poster, { lastRunAt: Date.now(), lastResult: result, nextAt: Date.now() + 60000 })
    ctx.PlatformBoard.taskCards(list, api.TASKS, data.settings.enabled, task => ctx.cardState(task, data))
    const [, comment, poster] = list.children
    assert.equal(comment.dataset.pulse, 'running')
    assert.equal(comment.children[1].children[0].children[2].textContent, '正在读取正文')
    assert.equal(poster.dataset.pulse, pulse)
    assert.ok(poster.children[1].children[0].children[2].textContent.includes(label))
  }
})

test('CSDN 全部任务进入候选，群发冷却、待核对和成功后不能重发', () => {
  const ctx = fixture()
  const list = ctx.document.createElement('div')
  const settings = csdn.normalizeSettings({ username: 'writer', enabled: { broadcast: true } })
  const broadcast = { lastRunAt: Date.now(), nextAt: Date.now() + 60000 }
  Object.assign(ctx, { core: csdn, loginName: () => 'writer', TASK_ID: csdn.TASK_ID, ui: { taskCards: list }, settings, pendingConfirm: null, running: false, scheduler: {}, taskState: { broadcast } })
  const source = read('csdn/content.js')
  for (const [start, end] of [['formatTime', 'statusSentence'], ['renderTaskCard', 'renderSettingsFields']]) {
    vm.runInContext(source.slice(source.indexOf('  function ' + start), source.indexOf('  function ' + end)), ctx)
  }
  const findCard = (node, id) => {
    if (node.dataset?.taskCard === id) return node
    for (const child of node.children || []) {
      const found = findCard(child, id)
      if (found) return found
    }
    return null
  }
  for (const [lastResult, needsReview, pulse] of [['failed', false, 'stopped'], ['limited', false, 'waiting'], ['failed', true, 'stopped'], ['success', false, 'idle']]) {
    Object.assign(broadcast, { lastResult, needsReview })
    settings.broadcastNeedsPreparation = lastResult === 'success'
    ctx.renderTaskCard()
    const card = findCard(list, 'broadcast')
    assert.equal(card.dataset.pulse, pulse)
    assert.equal(card.children.some(child => child.tag === 'label'), false)
    assert.equal(card.children[0].children[2].children[0].disabled, true)
  }
})

test('任务规则逐项直达站点，X 原地展开和收起均不启动任务、切换页签或重建控件', () => {
  const ctx = fixture()
  const manual = readFileSync(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx', import.meta.url), 'utf8')
  const content = read('content.js')
  const operations = []
  ctx.openTaskSubpage = mode => operations.push(mode)
  vm.runInContext(content.slice(content.indexOf('  const TASK_MODE_LABELS ='), content.indexOf('  const STORAGE_KEY =')) +
    content.slice(content.indexOf('  function setTaskDisclosure'), content.indexOf('  function focusScheduleDeskTask')) +
    '\nglobalThis.modes = Object.keys(TASK_MODE_LABELS)', ctx)
  const seen = new Set()
  function verify(link) {
    assert.equal(link.tag, 'a')
    assert.equal(link.target, '_blank')
    assert.equal(link.rel, 'noopener noreferrer')
    const url = new URL(link.href)
    assert.equal(url.origin + url.pathname, 'https://x.2aran.com/theory')
    assert.equal(url.searchParams.get('task'), url.hash.slice(1))
    assert.notEqual(url.hash, '#tasks')
    assert.ok(!seen.has(url.hash), url.hash)
    seen.add(url.hash)
    assert.equal(manual.split('id="' + url.hash.slice(1) + '"').length, 2, link.href)
  }
  for (const mode of ctx.modes) {
    const main = ctx.document.createElement('div')
    const button = ctx.document.createElement('button')
    button.dataset.xrcInspectTask = mode
    const row = ctx.document.createElement('li')
    row.querySelector = selector => selector === '.ia-task-actions' ? main.children[0] : main
    ctx.setTaskDisclosure(row, button, true)
    const actions = main.children[0]
    assert.equal(button.attrs['aria-controls'], actions.id)
    assert.equal(button.attrs['aria-expanded'], 'true')
    assert.equal(button.textContent, '收起')
    verify(actions.children[0])
    ctx.setTaskDisclosure(row, button, false)
    assert.equal(actions.hidden, true)
    assert.equal(button.textContent, '查看')
    ctx.setTaskDisclosure(row, button, true)
    assert.equal(main.children.length, 1)
    assert.equal(actions.hidden, false)
    assert.deepEqual(operations, [])
    actions.children[1].click()
    assert.equal(operations.pop(), mode)
  }
  const xhs = require('../../tools/x-reply-clipboard-extension/xhs/tasks.js')
  for (const platform of [jj, xhs, csdn]) {
    const list = ctx.document.createElement('div')
    ctx.PlatformBoard.taskCards(list, platform.TASKS, {}, () => ({}))
    for (const card of list.children.slice(1)) verify(card.children[1].children[1])
  }
})

test('X、掘金、小红书与 CSDN 独立保存面板尺寸，宽窄屏均可调宽、调高与斜拖，取消不写入', async () => {
  const ctx = fixture()
  const shell = ctx.XrcPanelShell
  const writes = []
  const saved = { [shell.FRAME_KEY]: { width: 360, height: 490 } }
  ctx.chrome = { storage: {
    local: {
      async get(keys) { return Object.fromEntries(keys.map(key => [key, saved[key]])) },
      async set(patch) {
        writes.push(patch)
        Object.assign(saved, patch)
      }
    }
  } }
  ctx.innerWidth = 1400
  ctx.innerHeight = 810
  function mount(id) {
    const panel = ctx.document.createElement('section')
    panel.id = id
    panel.style = { setProperty(name, value) { this[name] = value } }
    panel.getBoundingClientRect = () => ({
      width: Number(panel.dataset.xrcAgentWidth),
      height: Number(panel.dataset.xrcAgentHeight)
    })
    shell.bindFrame(panel, id)
    shell.bindFrame(panel, id)
    assert.deepEqual(panel.children.map(el => el.attrs['data-xrc-agent-resize']), ['left', 'top', 'corner'])
    return panel
  }
  const platforms = ['x', 'juejin', 'xhs', 'csdn']
  const panels = platforms.map(mount)
  const otherTab = mount('juejin')
  await new Promise(resolve => setImmediate(resolve))
  const drag = (handle, dx, dy, end = 'pointerup') => {
    const point = { pointerId: 5, button: 0, clientX: 400, clientY: 350, preventDefault() {}, stopPropagation() {} }
    handle.setPointerCapture = id => assert.equal(id, 5)
    handle.pointerdown(point)
    handle.pointermove({ ...point, pointerId: 6, clientX: 0 })
    handle.pointermove({ ...point, clientX: 400 - dx, clientY: 350 - dy })
    handle[end]({ ...point, type: end })
    handle.lostpointercapture({ ...point, type: 'lostpointercapture' })
  }
  drag(panels[1].children[0], 80, 150)
  const size = panel => [panel.style['--ia-frame-width'], panel.style['--ia-frame-height']]
  assert.deepEqual(size(panels[1]), ['440px', '490px'])
  for (const panel of [panels[0], panels[2], panels[3], otherTab]) {
    assert.deepEqual(size(panel), ['360px', '490px'])
  }
  drag(panels[0].children[1], 100, 60)
  assert.deepEqual(size(panels[0]), ['360px', '550px'])
  drag(panels[1].children[2], 35, 45)
  ctx.innerWidth = 800
  drag(panels[2].children[1], 90, -40)
  drag(panels[3].children[2], 1000, 1000)
  drag(panels[0].children[2], -900, -900)
  drag(panels[1].children[2], 75, 65, 'pointercancel')
  const expected = [['280px', '300px'], ['475px', '535px'], ['360px', '450px'], ['776px', '786px']]
  assert.deepEqual(panels.map(size), expected)
  assert.equal(writes.length, 6)
  assert.deepEqual(saved[shell.FRAME_KEY], { width: 360, height: 490 })
  const reopened = platforms.map(mount)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(reopened.map(size), expected)
  assert.deepEqual({ ...shell.clampFrame(saved[shell.FRAME_KEY], { width: 250, height: 260 }) }, { width: 226, height: 236 })
  for (const [index, file] of ['agentChat.js', 'juejin/content.js', 'xhs/studio.js', 'csdn/content.js'].entries()) {
    assert.ok(read(file).includes(`.bindFrame(panel, "${platforms[index]}"`), file)
  }
  const css = read('panelFrame.css')
  assert.match(css, /inset: auto 18px 18px auto/)
  assert.doesNotMatch(css, /height: 100vh !important|is-top, \.is-corner\) \{ display: none/)
  assert.match(css, /data-ia-minimized="true"[\s\S]*width: 48px !important/)
  assert.match(css, /cursor: ew-resize[\s\S]*cursor: ns-resize[\s\S]*cursor: nwse-resize/)
  assert.match(css, /touch-action: none/)
})

test('GitHub 自动发现候选，公共面板展示可编辑的 Issue，不要求手填仓库', async () => {
  const ctx = fixture()
  const { document } = ctx
  document.body = document.createElement('body')
  document.querySelector = key => ({ content: key.includes('user-login') ? 'alice' : 'other/demo' })
  document.addEventListener = () => {}
  ctx.window = { addEventListener() {} }
  ctx.setInterval = () => {}
  const requests = []
  ctx.chrome = {
    runtime: { getManifest: () => ({ version: '5.46.0' }), sendMessage: async msg => { requests.push(msg); return { jobs: [] } } },
    storage: { onChanged: { addListener() {} }, local: { get: async () => ({
      'ghiaDiscover:alice:issue-create': { candidate: { repo: 'someone/project', stars: 0, title: 'Broken link', body: 'Steps' } }
    }) } }
  }
  ctx.XrcStatusLight = { paintFrame() {} }
  Object.assign(ctx.XrcPanelShell, {
    modelCard: () => ({ element: document.createElement('div') }), liveMessage() {}, bindFrame(panel, platform) { assert.equal(platform, 'github') }
  })
  vm.runInContext(read('github/content.js'), ctx)
  const [panel] = document.body.children
  assert.equal(panel.id, 'ghia-panel')
  const [, chat, board] = panel.children
  chat.children[1].children[1].onclick()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(panel.dataset.view, 'chat')
  assert.equal(board.children[0].attrs['aria-label'], '数据统计')
  assert.ok(!board.children.some(el => el.tag === 'form'))
  const form = chat.children[0].children.find(el => el.tag === 'form')
  assert.equal(form.children[1].href, 'https://github.com/someone/project')
  const byLabel = label => form.children.find(el => el.attrs?.['aria-label'] === label)
  const issueTitle = byLabel('Issue 标题')
  const issueBody = byLabel('Issue 正文')
  assert.equal(issueTitle.value, 'Broken link')
  assert.equal(issueBody.value, 'Steps')
  assert.equal(issueBody.required, true)
  assert.deepEqual(requests.filter(r => r.type === 'ghia-discover').map(r => r.task), ['repo-star', 'issue-create'])
  assert.ok(!requests.some(r => r.type === 'ghia-add'))
  assert.match(read('github/content.css'), /\.ia-chat, \.ghia-scroll\) \{ flex: 1 1 0/)
  assert.doesNotMatch(read('github/content.css'), /> div:not\(\.ia-chat\)/)
})

test('GitHub 确认失败保留候选，后台刷新不会误报成功或重新倒计时', async () => {
  const ctx = fixture()
  const { document } = ctx
  document.body = document.createElement('body')
  document.querySelector = key => ({ content: key.includes('user-login') ? 'alice' : 'other/demo' })
  document.addEventListener = () => {}
  ctx.window = { addEventListener() {} }
  ctx.setInterval = () => {}
  const requests = [], timers = new Set(), live = []
  ctx.setTimeout = fn => { timers.add(fn); return fn }
  ctx.clearTimeout = fn => timers.delete(fn)
  let changed
  ctx.chrome = {
    runtime: { getManifest: () => ({ version: '5.46.0' }), sendMessage: async msg => { requests.push(msg); return msg.type === 'ghia-star' ? { error: '账号不一致' } : { jobs: [] } } },
    storage: { onChanged: { addListener(fn) { changed = fn } }, local: { get: async () => ({
      'ghiaDiscover:alice:repo-star': { candidate: { repo: 'someone/project', stars: 0, title: 'Broken link', body: 'Steps' } }
    }) } }
  }
  ctx.XrcStatusLight = { paintFrame() {} }
  Object.assign(ctx.XrcPanelShell, {
    modelCard: () => ({ element: document.createElement('div') }), liveMessage(_thread, text) { live.push(text) },
    bindFrame(panel, platform) { assert.equal(platform, 'github') }
  })
  vm.runInContext(read('github/content.js'), ctx)
  const [panel] = document.body.children
  assert.equal(panel.id, 'ghia-panel')
  const [, chat, board] = panel.children
  const flush = () => new Promise(resolve => setImmediate(resolve))
  await flush()
  assert.equal(timers.size, 1)
  assert.equal(board.children[0].attrs['aria-label'], '数据统计')
  const form = chat.children[0].children.find(el => el.tag === 'form')
  const [confirm, pause] = form.children.at(-1).children
  assert.equal(timers.size, 1)
  pause.onclick({ isTrusted: true })
  assert.equal(timers.size, 0)
  confirm.onclick({ isTrusted: true })
  confirm.onclick({ isTrusted: true })
  await flush()
  changed({ ghiaHistory: {} })
  await flush()
  assert.equal(requests.filter(msg => msg.type === 'ghia-star').length, 1)
  assert.match(live.at(-1), /账号不一致/)
  assert.doesNotMatch(live.at(-1), /已完成/)
  assert.equal(form.hidden, false)
  assert.equal(confirm.disabled, false)
  assert.equal(timers.size, 0)
})

test('共用运行动态持久化、合并更新、未读和清空，对话确认卡完成确认和取消', async () => {
  const ctx = fixture()
  const { document, XrcPanelShell: shell } = ctx
  document.body = document.createElement('body')
  const saved = {}
  let listener
  let clock = 1000
  ctx.chrome = {
    storage: {
      local: {
        get: async key => ({ [key]: saved[key] === undefined ? undefined : structuredClone(saved[key]) }),
        set: async patch => {
          Object.assign(saved, structuredClone(patch))
          listener?.(Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, { newValue: structuredClone(value) }])), 'local')
        }
      },
      onChanged: { addListener(fn) { listener = fn } }
    }
  }
  const panel = document.createElement('section')
  const feed = shell.createActivity(panel, 'juejin', { now: () => clock })
  await feed.ready
  assert.ok(panel.children.includes(feed.element))
  assert.equal(feed.button.attrs['aria-label'], '运行动态')
  assert.equal(await feed.note({ key: 'run:pin', state: 'running', task: 'pin', text: '正在执行「发布沸点」' }), true)
  assert.equal(feed.entries.length, 1)
  assert.equal(feed.button.children[0].hidden, false)
  assert.equal(feed.button.children[0].textContent, '1')
  assert.equal(await feed.note({ key: 'run:pin', state: 'running', task: 'pin', text: '正在执行「发布沸点」' }), false)
  clock = 2000
  await feed.note({ key: 'run:pin', state: 'running', task: 'pin', text: '正在执行「发布沸点」· 第 2 轮' })
  assert.equal(feed.entries.length, 1)
  assert.equal(feed.entries[0].updates, 2)
  assert.equal(feed.button.children[0].textContent, '1')
  await feed.open(true)
  assert.equal(feed.element.hidden, false)
  assert.equal(saved['iaActivityV1:juejin'].seenAt, 2000)
  assert.equal(feed.button.children[0].hidden, true)
  clock = 3000
  await feed.note({ key: 'run:comment', state: 'running', task: 'comment', text: '正在执行「评论推荐页」' })
  assert.equal(feed.entries.length, 2)
  assert.equal(feed.button.children[0].textContent, '1')
  const latest = feed.element.children[1].children[0]
  assert.match(latest.children[1].children[0].textContent, /评论推荐页/)
  await feed.clear()
  assert.equal(feed.entries.length, 0)
  assert.equal(saved['iaActivityV1:juejin'].entries.length, 0)
  assert.match(feed.element.children[1].children[0].textContent, /任务开始、暂停/)

  const thread = document.createElement('div')
  const events = []
  const card = shell.chatConfirm(thread, {
    title: '需要你确认', text: '向全部粉丝发送私信？', confirmLabel: '确认群发', cancelLabel: '先不',
    onConfirm: async () => { events.push('ok'); return { message: '已提交群发。' } },
    onCancel: async () => events.push('cancel')
  })
  assert.ok(thread.children.includes(card.element))
  const [actions, stateLine] = card.element.children.slice(-2)
  assert.equal(actions.children[0].textContent, '确认群发')
  assert.equal(actions.children[1].textContent, '先不')
  await actions.children[0].onclick({ isTrusted: true })
  assert.deepEqual(events, ['ok'])
  assert.equal(actions.hidden, true)
  assert.equal(stateLine.textContent, '已提交群发。')
  assert.ok(card.element.classList.contains('is-resolved'))

  const thread2 = document.createElement('div')
  const events2 = []
  const card2 = shell.chatConfirm(thread2, { text: '确认？', onCancel: async () => events2.push('cancel') })
  const actions2 = card2.element.children.at(-2)
  await actions2.children[1].onclick({ isTrusted: true })
  assert.deepEqual(events2, ['cancel'])
  assert.equal(actions2.hidden, true)
  assert.equal(card2.element.children.at(-1).textContent, '已取消。')
})

test('四个平台接入共用运行动态，确认请求进入对话而不使用原生确认框', () => {
  const shell = read('panelShell.js')
  assert.match(shell, /function createActivity/)
  assert.match(shell, /function chatConfirm/)
  for (const file of ['github/content.js', 'juejin/content.js', 'csdn/content.js', 'xhs/studio.js']) {
    assert.match(read(file), /createActivity\(/, file)
  }
  for (const file of ['github/content.js', 'juejin/content.js', 'csdn/content.js']) {
    assert.doesNotMatch(read(file), /window\.confirm/, file)
  }
  assert.match(read('csdn/content.js'), /chatConfirm/)
  assert.match(read('juejin/content.js'), /chatConfirm/)
  assert.match(read('github/content.js'), /thread\.append\(form\)/)
  assert.match(read('github/content.js'), /views\.board\.append\(board\.element, more, jobs, cards\)/)
  const css = read('panelFrame.css')
  assert.match(css, /\.ia-activity-drawer/)
  assert.match(css, /\.ia-chat-confirm/)
})
