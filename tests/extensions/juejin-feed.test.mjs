import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import vm from 'node:vm'

const root = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = file => readFileSync(new URL(file, root), 'utf8')
function fixture() {
  const clock = { now: Date.parse('2026-12-21T02:00:00Z') }
  const storage = { jjiaSettings: { enabled: {} }, jjiaState: {}, jjiaScheduler: {} }
  const listeners = []
  const event = { addListener() {} }
  let updated
  const chrome = {
    runtime: { onMessage: { addListener: handler => listeners.push(handler) } },
    storage: { local: {
      get: async () => structuredClone(storage),
      set: async patch => Object.assign(storage, structuredClone(patch))
    } },
    tabs: { onRemoved: event, onUpdated: { addListener(fn) { updated = fn } }, query: async () => [{ id: 1, url: 'https://juejin.cn/' }] },
    alarms: { create() {}, onAlarm: event }
  }
  const ctx = vm.createContext({ chrome, URL, clock, crypto: { randomUUID }, clearTimeout, setTimeout() {}, JuejinCommunityReceipt: { install() {} } })
  vm.runInContext('Date.now = () => clock.now', ctx)
  for (const file of ['platformBoard.js', 'actionTaxonomy.js', 'platformScheduler.js', 'juejin/core.js', 'juejin/background.js']) vm.runInContext(read(file), ctx)
  const core = ctx.JuejinInteractionCore
  storage.jjiaSettings.enabled = Object.fromEntries(core.TASKS.map(t => [t.id, false]))
  const sender = { tab: { id: 1 }, url: 'https://juejin.cn/' }
  function dispatch(task) {
    storage.jjiaSettings.enabled[task] = true
    storage.jjiaScheduler = { activeTask: task, tabId: 1, dispatchedAt: clock.now }
    sender.url = core.PATHS[task]
  }
  const step = (step, data) => new Promise(resolve => listeners[0]({ type: 'jjia-feed', step, ...data }, sender, resolve))
  return { ctx, core, sender, storage, clock, step, dispatch, updated }
}

test('沸点两条、文章草稿一篇独立限额，手动执行不清空排班或历史，北京时间次日恢复', async () => {
  const { ctx, core, clock, storage } = fixture()
  const settings = storage.jjiaSettings
  Object.assign(settings.enabled, { pin: true, article: true })
  for (const [task, limit] of [['pin', 2], ['article', 1]]) {
    for (let i = 0; i < limit; i++) {
      assert.equal(core.shouldRun(task, settings, storage.jjiaState), true)
      storage.jjiaState = core.completedState(task, storage.jjiaState, 'medium', clock.now)
      clock.now = storage.jjiaState[task + 'NextAt']
    }
    const before = structuredClone(storage)
    assert.equal(core.shouldRun(task, settings, storage.jjiaState), false)
    assert.notEqual(core.nextDueTask(settings, storage.jjiaState, { prefer: task }), task)
    assert.equal((await ctx.runJuejinTaskNow(task)).error, '今日已达上限')
    assert.deepEqual(structuredClone(storage), before)
  }
  assert.equal(core.nextDueTask(settings, storage.jjiaState), '')
  storage.jjiaState.pinDaily.count = 3
  clock.now = Date.parse('2026-12-21T15:59:59Z')
  assert.equal(core.nextDueTask(settings, storage.jjiaState), '')
  clock.now += 1000
  for (const task of ['pin', 'article']) assert.equal(core.shouldRun(task, settings, storage.jjiaState), true)
})

test('掘金五张首页任务卡独立限频，发文模式及北京时间零点不会绕过冷却', () => {
  const { core, clock, storage } = fixture()
  const settings = storage.jjiaSettings
  assert.deepEqual(Array.from(core.FEED_TASKS, t => t.label), ['首页文章点赞', '首页文章评论', '首页沸点点赞', '首页沸点评论', '关注作者'])
  for (const { id } of core.FEED_TASKS) {
    assert.equal(core.shouldRun(id, settings, {}), false)
    settings.enabled[id] = true
  }
  for (const { id } of core.FEED_TASKS) {
    const limit = id === core.FOLLOW_TASK ? core.FOLLOW_LIMIT : core.FEED_LIMIT
    assert.equal(core.dailyLimit(id), limit)
    const midnight = Date.parse('2026-12-21T16:00:00Z')
    const late = id === core.FOLLOW_TASK ? 1800000 : 600000
    const state = { [id + 'Daily']: { day: core.dayKey(clock.now), count: limit }, [id + 'NextAt']: midnight + late }
    for (const mode of ['classic', 'daily']) {
      settings.mode = mode
      assert.equal(core.shouldRun(id, settings, { ...state, [id + 'NextAt']: 0 }, clock.now), false)
      assert.equal(core.shouldRun(id, settings, state, midnight + late - 1), false)
      assert.equal(core.shouldRun(id, settings, state, midnight + late), true)
      assert.ok(core.nextDueTask(settings, state, { now: clock.now, prefer: id }) !== id)
    }
  }
  assert.equal(core.FOLLOW_LIMIT, 5)
  assert.equal(core.feedInterval(core.FOLLOW_TASK), 30 * 60000)
  assert.equal(core.feedInterval('pinComment'), 10 * 60000)
})

test('选材排除广告、自己、已赞和重复动作，点赞评论可分开也可同条', () => {
  const { core } = fixture()
  const rows = ['1', '2', '3', '4', '5', '6'].map(id => ({ id, author: '22' }))
  rows[0].ad = true
  rows[1].author = '11'
  rows[2].liked = true
  const state = { feedSeen: { 11: { articleLike: ['4'], articleComment: ['5'] } } }
  const pick = random => core.pickFeedTarget(core.feedTask('articleLike'), rows, state, '11', random)
  assert.equal(pick(() => 0).id, '6')
  const values = [0.95, 0]
  assert.equal(pick(() => values.shift()).id, '5')
  assert.equal(core.pickFeedTarget(core.feedTask('articleComment'), rows, state, '11', () => 0).id, '3')
})

test('后台串行占位，跨页核验账号和目标，只有确认成功才计入日报，手动执行不能清零', async () => {
  const { ctx, core, sender, storage, clock, step, dispatch } = fixture()
  for (const { id, action, kind } of core.FEED_TASKS) {
    dispatch(id)
    const starts = await Promise.all([step('start'), step('start')])
    assert.equal(starts.filter(r => r.ok).length, 1)
    const args = { token: starts[0].run.token, account: '12', target: '34' }
    assert.equal((await step('select', { ...args, candidates: [{ id: '34', author: '56' }] })).target, '34')
    if (action === 'comment') {
      sender.url = 'https://juejin.cn/' + kind + '/35'
      assert.equal((await step('start')).ok, false)
      sender.url = 'https://juejin.cn/' + kind + '/34#comment'
      assert.equal((await step('start')).run.phase, 'detail')
      args.text = '两个请求同时检查到数据库里没有记录，然后都插入了同一行。'
      let prompt, reviewPrompt
      for (const comment of ['这里如何避免并发写入？', '这难道不会重复写入吗', '大家怎么看。', '写得不错。欢迎交流。', '写'.repeat(31), '第一句。第二句。', '']) {
        ctx.xrcChatCompletion = async () => ({ content: JSON.stringify({ comment }) })
        assert.match((await step('draft', args)).error, /本轮跳过/)
      }
      ctx.xrcChatCompletion = async ({ messages }) => {
        if (JSON.parse(messages[1].content).comment) {
          reviewPrompt = messages[0].content
          return { content: '{"approve":true}' }
        }
        prompt = messages[0].content
        return { content: '{"comment":"唯一索引能防止并发重复写入。"}' }
      }
      assert.equal((await step('draft', args)).comment, '唯一索引能防止并发重复写入。')
      assert.match(prompt, /不提问、不反问/)
      assert.match(prompt, kind === 'pin' ? /掘金沸点/ : /掘金文章/)
      assert.match(prompt, /可以只有几个字或一个短句/)
      assert.match(prompt, /不要固定写成“先一句判断，逗号后再补一句”的两段式/)
      assert.doesNotMatch(prompt, /围绕一个具体做法补充正文没讲的适用条件/)
      assert.match(prompt, /这次/)
      assert.match(reviewPrompt, /简短的一个短句或随口反应也可以/)
      assert.match(reviewPrompt, /不要强求补充条件、影响、边界或凑成两段/)
      assert.match(reviewPrompt, /机械结构/)
    }
    assert.equal((await step('reserve', { ...args, account: '99' })).ok, false)
    storage.jjiaSettings.scheduleEnabled = false
    assert.equal((await step('reserve', args)).ok, false)
    storage.jjiaSettings.scheduleEnabled = true
    assert.equal((await step('reserve', args)).ok, true)
    assert.equal((await step('reserve', args)).ok, false)
    const confirmed = id !== 'pinLike'
    assert.equal((await step('finish', { ...args, confirmed })).ok, true)
    assert.equal((await step('finish', { ...args, confirmed })).ok, false)
    const state = storage.jjiaState
    assert.equal(core.dailyCount(id, state), 1)
    assert.equal(state[id + 'NextAt'], clock.now + (id === core.FOLLOW_TASK ? 1800000 : 600000))
    assert.equal(state.reportDays[core.dayKey()].accounts['@12'][id], confirmed ? 1 : undefined)
    assert.equal((await ctx.runJuejinTaskNow(id)).ok, false)
  }
})


test('掘金关注作者走后台关注阶段，30 分钟一次，成功后计入日报', async () => {
  const { core, storage, clock, step, dispatch, sender } = fixture()
  dispatch(core.FOLLOW_TASK)
  const { run } = await step('start')
  assert.equal(storage.jjiaState.followNextAt, clock.now + 30 * 60000)
  assert.equal((await step('select', { token: run.token, account: '12', candidates: [{ id: '56', author: '56' }] })).target, '56')
  assert.equal(storage.jjiaState.feedRun.phase, 'follow')
  assert.equal((await step('reserve', { token: run.token, account: '12', target: '56' })).ok, true)
  assert.equal(storage.jjiaState.followNextAt, clock.now + 30 * 60000)
  assert.equal((await step('finish', { token: run.token, confirmed: true })).ok, true)
  assert.equal(core.dailyCount(core.FOLLOW_TASK, storage.jjiaState), 1)
  assert.equal(storage.jjiaState.reportDays[core.dayKey()].accounts['@12'][core.FOLLOW_TASK], 1)
  for (let index = 1; index < 5; index += 1) {
    clock.now += core.feedInterval(core.FOLLOW_TASK)
    dispatch(core.FOLLOW_TASK)
    const next = (await step('start')).run
    const target = String(56 + index)
    assert.equal((await step('select', { token: next.token, account: '12', candidates: [{ id: target, author: target }] })).target, target)
    assert.equal((await step('reserve', { token: next.token, account: '12', target })).ok, true)
    assert.equal((await step('finish', { token: next.token, confirmed: true })).ok, true)
  }
  assert.equal(core.dailyCount(core.FOLLOW_TASK, storage.jjiaState), 5)
  assert.equal(core.shouldRun(core.FOLLOW_TASK, { enabled: { [core.FOLLOW_TASK]: true } }, storage.jjiaState), false)
  assert.equal(sender.url, 'https://juejin.cn/')
})

test('掘金关注接口读取已关注状态、取得校验令牌并提交关注', async () => {
  const source = read('juejin/feed.js')
  const calls = []
  const ctx = vm.createContext({
    URL, AbortSignal,
    async fetch(url, options = {}) {
      calls.push([String(url), options.method || 'GET', options])
      if (options.method === 'HEAD') return { ok: true, headers: new Map([['x-ware-csrf-token', '0,token-123,60000,ok']]) }
      if (String(url).includes('/follow/isfollowed')) return { ok: true, json: async () => ({ err_no: 0, data: { '56': true } }) }
      if (String(url).includes('/follow/do')) return { ok: true, json: async () => ({ err_no: 0, data: true }) }
      throw new Error('unexpected')
    }
  })
  vm.runInContext(source.slice(source.indexOf('  function followStatus('), source.indexOf('  function candidates(')), ctx)
  assert.deepEqual(Array.from(await ctx.followedSet(['56', '57'])), ['56'])
  await ctx.followAuthor('56')
  assert.equal(calls[0][0], 'https://api.juejin.cn/user_api/v1/follow/isfollowed?type=1&ids=56&ids=57')
  assert.equal(calls[1][1], 'HEAD')
  assert.equal(calls[2][0], 'https://api.juejin.cn/interact_api/v1/follow/do')
  assert.equal(calls[2][2].headers['x-secsdk-csrf-token'], 'token-123')
  assert.deepEqual(JSON.parse(calls[2][2].body), { id: '56', type: 1 })
})

test('沸点拦截原帖摘要，独立审核语境，只有明确通过才进入预览', async () => {
  const { ctx, dispatch, sender, step, storage, core } = fixture()
  dispatch('pinComment')
  const { run } = await step('start')
  const text = '回顾了几篇我之前写的技术贴，发现我是个内心有着文人情怀的技术人'
  const args = { token: run.token, account: '12', target: '34', text }
  await step('select', { ...args, candidates: [{ id: '34', author: '56' }] })
  sender.url = 'https://juejin.cn/pin/34'
  await step('start')
  let reviews = 0, approve, comment
  ctx.xrcChatCompletion = async ({ messages }) => {
    const input = JSON.parse(messages[1].content)
    assert.equal(input.text, text)
    if (!input.comment) return { content: JSON.stringify({ comment }) }
    assert.equal(input.comment, comment)
    reviews++
    return { content: JSON.stringify({ approve }) }
  }
  for (comment of ['作者自认是内心有文人情怀的技术人。', '内心有文人情怀的技术人。', '感谢分享！', '文人情怀的技术人']) {
    assert.match((await step('draft', args)).error, /本轮跳过/)
  }
  assert.equal(reviews, 0)
  comment = '搞技术的人也有一颗文艺的心。'
  for (approve of [false, 'true', undefined]) assert.match((await step('draft', args)).error, /本轮跳过/)
  assert.equal(reviews, 3)
  assert.equal(core.dailyCount('pinComment', storage.jjiaState), 0)
  approve = true
  comment = '下次试试给报错信息写首诗。'
  assert.equal((await step('draft', args)).comment, comment)
  assert.equal(reviews, 4)
  ctx.xrcChatCompletion = async ({ messages }) => ({
    content: JSON.parse(messages[1].content).comment ? 'invalid' : JSON.stringify({ comment })
  })
  const rejected = await step('draft', args)
  assert.equal(rejected.ok, false)
  assert.match(rejected.error, /本轮跳过/)
  await step('finish', { token: run.token, note: rejected.error })
  assert.equal(core.dailyCount('pinComment', storage.jjiaState), 0)
  assert.equal(storage.jjiaState.feedRun, undefined)
})

test('评论跳过不扣次数，过期页面不能继续提交', async () => {
  const { dispatch, step, storage, clock, core } = fixture()
  dispatch('pinComment')
  const { run } = await step('start')
  await step('finish', { token: run.token, note: '本轮跳过' })
  assert.equal(core.dailyCount('pinComment', storage.jjiaState), 0)
  assert.equal(storage.jjiaState.pinCommentNote, '本轮跳过')
  clock.now += 600000
  dispatch('pinComment')
  const next = await step('start')
  clock.now += 120000
  assert.equal((await step('select', { token: next.run.token, account: '12', candidates: [{ id: '99', author: '21' }] })).ok, false)
})

test('模拟掘金文章与沸点列表、详情页、评论预览和页面成功反馈', async () => {
  for (const name of ['articleLike', 'pinLike', 'articleComment', 'pinComment']) {
    const { ctx, step, dispatch, core, sender, storage } = fixture()
    dispatch(name)
    const spec = core.feedTask(name)
    const pin = spec.kind === 'pin'
    const receipts = []
    const comments = []
    let liked = false
    let clicked = 0
    let previews = 0, elapsed = 0
    const shown = { getClientRects: () => [{}] }
    const like = { ...shown, classList: { contains: () => liked }, click() { liked = true; clicked++ } }
    const row = {
      ...shown, dataset: pin ? { pinId: '77' } : { entryId: '77' }, closest: () => null,
      querySelector(selector) {
        if (selector.includes('/user/')) return { href: 'https://juejin.cn/user/33' }
        if (selector.includes('like')) return like
        return { textContent: '性能与并发', href: 'https://juejin.cn/post/77' }
      }
    }
    const editor = { isConnected: true, textContent: '', focus() {}, dispatchEvent() {} }
    const button = { ...shown, isConnected: true, click() {
      clicked++
      comments.push({ querySelector: selector => selector.includes('/user/')
        ? { href: 'https://juejin.cn/user/88' } : { textContent: editor.textContent } })
    } }
    const document = {
      querySelectorAll(selector) {
        if (selector === '.comment-item') return comments
        return selector.startsWith(pin ? '.pin-list' : '.entry-list') ? [row] : []
      },
      querySelector(selector) {
        if (selector.startsWith('.comment-form')) return { querySelector: key => key.startsWith('button') ? button : editor }
        if (selector.startsWith(pin ? '.pin-view-detail' : 'article ')) return { textContent: '.markdown-body{color:red}', innerText: '如何在并发写入时保证数据的一致性，本文用事务实现。' }
        return null
      },
      createElement() { return { children: [], append() {}, remove() {}, close() {} } },
      body: { append() {} }
    }
    ctx.xrcChatCompletion = async ({ messages }) => ({
      content: JSON.parse(messages[1].content).comment ? '{"approve":true}' : '{"comment":"事务隔离级别会影响读取结果。"}'
    })
    const location = new URL(sender.url)
    location.assign = route => { location.href = new URL(route, location).href; sender.url = location.href }
    const page = vm.createContext({
      location, document, URL, AbortSignal, InputEvent: class {}, console,
      JuejinInteractionCore: core, JuejinCommunityReceipt: { report: payload => receipts.push(payload) },
      JuejinAgentConfirmComment: async ({ body, wait }) => {
        previews++
        assert.match(body, /^如何在并发写入/)
        assert.equal(clicked, 0)
        assert.equal(editor.textContent, '')
        if (pin) elapsed += wait
        return true
      },
      chrome: { runtime: { onMessage: { addListener() {} }, sendMessage: msg => step(msg.step, msg) } },
      fetch: async () => ({ ok: true, json: async () => ({ err_no: 0, data: { user_id: '88' } }) }),
      Date: { now: () => elapsed },
      setTimeout(fn, ms) { elapsed += ms; fn() }, clearTimeout() {}
    })
    vm.runInContext(read('juejin/feed.js'), page)
    await page.JuejinFeed.resume()
    if (spec.action === 'comment') {
      assert.equal(location.pathname, '/' + spec.kind + '/77')
      assert.equal(clicked, 0)
      await page.JuejinFeed.resume()
      assert.equal(previews, 1)
      assert.equal(elapsed, pin ? 10000 : 0)
    }
    assert.equal(clicked, 1, name)
    assert.equal(receipts[0].task, spec.receipt)
    assert.equal(receipts[0].result, 'success')
    assert.equal(storage.jjiaState.reportDays[core.dayKey()][name], 1)
  }
})

test('签到已完成但运行标记残留两小时，定时和手动调度都能恢复首页互动且不改历史', async () => {
  for (const manual of [true, false]) {
    const { ctx, core, storage, clock } = fixture()
    Object.assign(storage.jjiaSettings.enabled, { checkin: true, articleLike: true })
    const day = core.dayKey(clock.now)
    storage.jjiaState = { checkinDay: day, makeupSweepDay: day, pinPending: { marker: '待确认' }, articleDaily: { day, count: 1 }, articleLikeDaily: { day, count: 3 } }
    const before = structuredClone(storage.jjiaState)
    storage.jjiaScheduler = { running: true, activeTask: 'checkin', activeAt: clock.now - 7200000, dispatchedAt: clock.now - 1700000, tabId: 1 }
    const calls = []
    ctx.chrome.tabs.get = async () => ({ id: 1, url: core.PATHS.articleLike })
    ctx.chrome.tabs.sendMessage = async (_, msg) => { calls.push(msg.type); return { running: false } }
    const result = manual ? await ctx.runJuejinTaskNow('articleLike') : await ctx.kickJuejinScheduler()
    assert.equal(result.task, 'articleLike')
    assert.deepEqual(calls, ['jjia-activity-probe', 'jjia-feed-run'])
    assert.equal(storage.jjiaScheduler.running, false)
    assert.deepEqual(storage.jjiaState, before)
  }
})

test('执行页回报也要进入调度队列，加载完成通知不能持有队列等待回报', async () => {
  const { ctx, core, storage, dispatch, updated, sender } = fixture()
  dispatch('checkin')
  sender.documentId = 'current'
  ctx.chrome.tabs.get = async () => ({ id: 1, url: core.PATHS.checkin })
  let ack
  ctx.chrome.tabs.sendMessage = (_, message) => {
    assert.equal(message.type, 'jjia-run-now')
    ack = ctx.serializeScheduler(() => ctx.updateJuejinActivity({ task: 'checkin', running: true }, sender))
    return ack
  }
  updated(1, { status: 'complete' })
  await ctx.serializeScheduler(() => {})
  assert.equal((await ack).ok, true)
  const end = { task: 'checkin', running: false }
  assert.equal((await ctx.updateJuejinActivity(end, { ...sender, documentId: 'old' })).ok, false)
  assert.equal((await ctx.updateJuejinActivity(end, { ...sender, tab: { id: 2 } })).ok, false)
  assert.equal(storage.jjiaScheduler.running, true)
  assert.equal((await ctx.updateJuejinActivity(end, sender)).ok, true)
  assert.equal(storage.jjiaScheduler.activeTask, '')
})

test('长任务仍有执行页确认时保护占用，失联超时才释放，等待阶段显示任务名', async () => {
  const { ctx, storage, core, clock, dispatch } = fixture()
  dispatch('checkin')
  ctx.chrome.tabs.get = async () => ({ id: 1, url: core.PATHS.checkin })
  assert.match((await ctx.runJuejinTaskNow('articleLike')).error, /签到补签.*页面响应/)
  Object.assign(storage.jjiaScheduler, { running: true, activeAt: clock.now - 7200000 })
  ctx.chrome.tabs.sendMessage = async () => ({ running: true, task: 'checkin' })
  assert.match((await ctx.runJuejinTaskNow('articleLike')).error, /签到补签.*执行/)
  assert.equal(storage.jjiaScheduler.activeAt, clock.now)
  ctx.chrome.tabs.sendMessage = async () => { throw Error('no receiver') }
  clock.now += 130000
  assert.equal((await ctx.kickJuejinScheduler()).skipped, 'running')
  storage.jjiaSettings.enabled.checkin = false
  clock.now += 480000
  await ctx.kickJuejinScheduler()
  assert.equal(storage.jjiaScheduler.running, false)
})

test('发文派发超时后轮到首页互动，旧发文页不能抢占', async () => {
  const { ctx, core, clock, storage, dispatch, sender } = fixture()
  dispatch('article')
  storage.jjiaSettings.enabled.articleLike = true
  clock.now += 121000
  ctx.chrome.tabs.get = async () => ({ id: 1, url: core.PATHS.articleLike })
  ctx.chrome.tabs.sendMessage = async () => {}
  assert.equal((await ctx.kickJuejinScheduler()).task, 'articleLike')
  assert.equal((await ctx.updateJuejinActivity({ task: 'article', running: true }, sender)).ok, false)
  assert.equal(storage.jjiaScheduler.activeTask, 'articleLike')
})

test('评论确认交给首页对话确认卡，缺失面板时不自动发送', async () => {
  const source = read('juejin/feed.js')
  const calls = []
  const ctx = vm.createContext({
    JuejinAgentConfirmComment: async input => { calls.push(input); return input.comment === '发送'; }
  })
  vm.runInContext(source.slice(source.indexOf('  async function preview('), source.indexOf('  function hasComment(')), ctx)
  assert.equal(await ctx.preview('掘金文章正文', '发送'), true)
  assert.equal(await ctx.preview('掘金文章正文', '跳过'), false)
  assert.deepEqual(calls.map(item => item.comment), ['发送', '跳过'])
  assert.equal(calls[0].wait, 10000)
  const missing = vm.createContext({ wait: async () => {} })
  vm.runInContext(source.slice(source.indexOf('  async function preview('), source.indexOf('  function hasComment(')), missing)
  await assert.rejects(missing.preview('正文', '评论'), /打开大互动面板/)
})

test('掘金评论确认卡 10 秒自动发送，确认、跳过和卡片移除均正确收口', async () => {
  const source = read('juejin/content.js')
  const chunk = source.slice(source.indexOf('  function commentConfirm('), source.indexOf('  function report('))
  for (const action of ['timeout', 'confirm', 'skip', 'remove']) {
    let now = 0, tick, cleared = false, resolved, target, fakeCard
    const ctx = vm.createContext({
      XrcPanelShell: { chatConfirm(_thread, input) {
        if (!target) target = input
        const cardElement = { isConnected: true, children: [], append(node) { this.children.push(node) } }
        fakeCard = { element: cardElement, auto: async () => input.onConfirm() }
        return fakeCard
      } },
      ui: { agentThread: {} }, showView() {},
      element: (tag, className, text = '') => ({ tag, className, textContent: text }),
      Date: { now: () => now },
      setInterval(fn) { tick = fn; return 1 },
      clearInterval() { cleared = true },
      Promise, Number, Math, String, Boolean
    })
    vm.runInContext(chunk, ctx)
    const done = ctx.commentConfirm({ body: '掘金文章正文', comment: '问题', wait: 10000 }).then(value => { resolved = value })
    assert.equal(fakeCard.element.children[0].textContent, '10 秒后自动发送')
    assert.equal(fakeCard.element.children.length, 1)
    now = 9999
    tick()
    assert.equal(fakeCard.element.children[0].textContent, '1 秒后自动发送')
    assert.equal(resolved, undefined)
    if (action === 'confirm') await target.onConfirm()
    if (action === 'skip') await target.onCancel()
    if (action === 'remove') { fakeCard.element.isConnected = false; tick() }
    if (action === 'timeout') { now = 10000; tick() }
    await done
    assert.equal(resolved, action === 'timeout' || action === 'confirm')
    assert.equal(cleared, true)
  }
})
