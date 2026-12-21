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
  const report = jj.boardReport(state, '2026-12-21')
  assert.equal(report.coverage, 3)
  assert.deepEqual(report.day, { article: 1 })
  assert.deepEqual(report.total, { checkin: 2, makeup: 1, pin: 3, article: 1, draft: 1, legacy: 3 })
  assert.equal(jj.boardReport(state, '2026-12-20').day.draft, 1)
  assert.equal(jj.boardReport(state, '2026-12-18').day, null)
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
  await ctx.saveCsdnTaskSetting('broadcast', true)
  assert.equal(data.csdniaState.broadcast.nextAt, 0)
  assert.equal(data.csdniaState.broadcast.total, 4)
})

test('掘金看板按所选日期取值，累计保留，缺失日期显示空状态', () => {
  const source = read('juejin/content.js')
  const node = () => ({ children: [], append(...items) { this.children.push(...items) }, replaceChildren(...items) { this.children = items } })
  const ui = { boardSummary: node(), totals: node(), coverage: {}, date: { value: '2026-12-19' }, reportNote: {}, boardHint: {}, today: {} }
  const ctx = { core: jj, ui, task: '', modelReady: true, element: (tag, cls, text) => ({ ...node(), text }) }
  vm.runInNewContext(source.slice(source.indexOf('  function paintMetrics'), source.indexOf('  async function renderTaskCards')), ctx)
  const snapshot = { settings: { enabled: { checkin: true } }, state: { pinDaily: { day: '2026-12-19', count: 2 } } }
  return ctx.renderBoardData(snapshot).then(async () => {
    assert.equal(ui.boardSummary.children[2].children[1].text, '2')
    ui.date.value = '2026-12-18'
    await ctx.renderBoardData(snapshot)
    assert.equal(ui.boardSummary.children[2].children[1].text, '—')
    assert.equal(ui.totals.children[2].children[1].text, '2')
    assert.match(ui.reportNote.textContent, /暂无本机记录/)
  })
})
