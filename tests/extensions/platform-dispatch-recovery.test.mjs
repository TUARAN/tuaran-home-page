import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const dir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = file => readFileSync(new URL(file, dir), 'utf8')
const run = (ctx, file) => vm.runInContext(read(file), ctx, { filename: file })

function fixture() {
  const clock = { now: Date.parse('2027-01-01T00:00:00Z') }
  const store = {}, sent = [], timers = new Set(), updates = [], reloads = [], handlers = []
  const tabs = [{ id: 8, url: 'https://www.xiaohongshu.com/explore', autoDiscardable: true }]
  const identity = { platform: 'xhs', account: 'a9bc' }
  const event = { addListener() {} }
  const chrome = {
    runtime: { onMessage: { addListener(handler) { handlers.push(handler) } } },
    storage: { local: {
      async get(keys) { return structuredClone(Object.fromEntries([].concat(keys).map(key => [key, store[key]]))) },
      async set(patch) { Object.assign(store, structuredClone(patch)) }
    } },
    alarms: { clear() {} },
    tabs: {
      onRemoved: event, onUpdated: event,
      async query() { return structuredClone(tabs) },
      async get(id) { return structuredClone(tabs.find(t => t.id === id)) },
      async update(id, patch) {
        updates.push({ id, ...patch })
        return Object.assign(tabs.find(t => t.id === id), patch)
      },
      async reload(id) { reloads.push(id) },
      async sendMessage(id, message) {
        if (message.type === 'xrc-pool-probe') return identity
        sent.push({ id, ...message })
        if (identity.error) throw Error(identity.error)
        return { ok: true }
      }
    }
  }
  const ctx = vm.createContext({
    chrome, clock, URL, console,
    setTimeout(fn, ms) { const timer = { fn, ms }; timers.add(timer); return timer },
    clearTimeout(timer) { timers.delete(timer) },
    XrcProfileCoordinator: { request() {}, manual(platform, work) { return work() } }
  })
  vm.runInContext('Date.now = () => clock.now', ctx)
  for (const file of ['actionTaxonomy.js', 'taskPool.js', 'platformScheduler.js', 'xhs/tasks.js',
    'xhs/background.js', 'csdn/core.js', 'csdn/background.js', 'taskPoolPlatforms.js']) run(ctx, file)
  const poolApi = ctx.XrcPoolPlatforms
  const source = async (platform = 'xhs', reconcile = false) =>
    (await poolApi.sources(clock.now, { reconcile })).find(src => src.platform === platform)
  const card = async (id, reconcile = false) => ctx.XrcTaskPool.buildPool([await source('xhs', reconcile)],
    { now: clock.now }).cards.find(item => item.taskId === id)
  const send = (message, documentId = 'doc') => new Promise((resolve, reject) => {
    const tab = tabs[0]
    for (const handler of handlers) if (handler(message, { tab, documentId, url: tab.url }, resolve) === true) return
    reject(Error('No handler for ' + message.type))
  })
  const retry = async () => {
    const timer = [...timers][0]
    assert.ok(timer)
    timers.delete(timer)
    await timer.fn()
  }
  return { clock, ctx, identity, store, send, source, card, tabs, sent, updates, reloads, timers, retry, dispatch: poolApi.dispatch }
}

test('已核对的长期页才保活，休眠时不改用其他同站页，暂停和看板快照不唤醒', async () => {
  const f = fixture()
  const choice = await f.card('comment', true)
  assert.deepEqual(f.updates, [])
  assert.equal((await f.dispatch(choice)).ok, true)
  assert.deepEqual(f.updates, [{ id: 8, autoDiscardable: false }])
  f.tabs.push({ id: 2, url: f.tabs[0].url, autoDiscardable: true })
  Object.assign(f.tabs[0], { discarded: true, autoDiscardable: true })
  f.clock.now += 120001
  assert.equal((await f.source()).pageStatus, 'discarded')
  assert.deepEqual(f.reloads, [])
  f.store.xhsiaTasks = { scheduleEnabled: false }
  assert.equal((await f.source('xhs', true)).scheduleEnabled, false)
  assert.deepEqual(f.reloads, [])
  f.store.xhsiaTasks.scheduleEnabled = true
  assert.equal((await f.source('xhs', true)).pageStatus, 'discarded')
  assert.deepEqual(f.reloads, [8])
  assert.equal(f.tabs[1].autoDiscardable, true)
  assert.equal(f.sent.length, 1)
  Object.assign(f.tabs[0], { discarded: false, frozen: true })
  assert.equal((await f.source('xhs', true)).pageStatus, 'frozen')
  f.tabs[0].frozen = false
  assert.match((await f.card('comment')).eligibleReason, /未认领/)
  assert.equal((await f.card('poster')).eligibleReason, '')
  f.clock.now += 60001
  assert.equal((await f.card('comment')).eligibleReason, '')
})

test('内容脚本尚未就绪只重试原派发，状态变更或回复不明不重发', async () => {
  const f = fixture()
  f.identity.error = 'Could not establish connection. Receiving end does not exist.'
  assert.equal((await f.dispatch(await f.card('comment'))).ok, true)
  assert.equal(f.sent.length, 1)
  await f.retry()
  assert.equal(f.sent.length, 2)
  await f.send({ type: 'xhsia-schedule-set', enabled: false })
  await f.retry()
  assert.equal(f.sent.length, 2)
  const unknown = fixture()
  unknown.identity.error = 'The message port closed before a response was received.'
  await unknown.dispatch(await unknown.card('comment'))
  assert.equal(unknown.timers.size, 0)
  assert.equal((await unknown.card('comment')).active, true)
  const lost = fixture()
  lost.identity.error = f.identity.error
  await lost.dispatch(await lost.card('comment'))
  for (let i = 0; i < 4; i++) await lost.retry()
  assert.equal(lost.sent.length, 4)
  assert.equal(lost.store.xhsiaScheduler.activeTask, '')
  assert.match((await lost.card('comment')).eligibleReason, /未认领/)
})

test('小红书提交前预占，换页限同一账号同一发布，结果不明须人工核对并保留冷却', async () => {
  for (const result of ['published', 'send-unconfirmed']) {
    const f = fixture()
    const account = f.identity.account
    const publishId = 'test-post-id-0001'
    const start = { type: 'xhsia-task-activity', task: 'poster', running: true, account }
    assert.equal((await f.dispatch(await f.card('poster'))).ok, true)
    assert.equal((await f.send(start)).ok, true)
    const reserve = { type: 'xhsia-poster-reserve', account, publishId }
    assert.equal((await f.send({ ...reserve, account: 'a666' })).ok, false)
    assert.equal((await f.send(reserve)).ok, true)
    assert.equal((await f.send(reserve)).ok, false)
    assert.match((await f.card('poster')).reason, /核对/)
    f.tabs[0].url = 'https://creator.xiaohongshu.com/publish/success'
    assert.equal((await f.send({ ...start, resume: true, publishId: 'other' }, 'next')).ok, false)
    assert.equal((await f.send({ ...start, resume: true, publishId }, 'next')).ok, true)
    const nextAt = f.clock.now + 60000
    const end = { type: 'xhsia-task-cycle-complete', task: 'poster', result, publishId, nextAt }
    assert.equal((await f.send(end, 'doc')).ok, false)
    assert.equal((await f.send(end, 'next')).ok, true)
    if (result !== 'published') {
      assert.match((await f.card('poster')).reason, /核对/)
      const review = { type: 'xhsia-poster-review', account, publishId }
      assert.equal((await f.send({ ...review, account: 'a666' })).ok, false)
      assert.equal((await f.send({ ...review, publishId: 'other' })).ok, false)
      assert.equal((await f.send(review)).ok, true)
      assert.equal((await f.send(review)).ok, false)
    }
    assert.equal((await f.card('poster')).eligibleReason, '冷却中')
    assert.equal(f.store.xhsiaTaskState.poster.nextAt, nextAt)
  }
})

test('CSDN 手动确认期间文章任务也让位，账号变化不读取额度', async () => {
  const f = fixture()
  f.tabs[0].url = 'https://blog.csdn.net/'
  f.store.csdniaSettings = { username: 'writer' }
  Object.assign(f.identity, { platform: 'csdn', account: 'WRITER', confirming: true })
  const source = await f.source('csdn')
  assert.ok(source.tasks.every(task => task.blocked && task.reason.includes('等待确认')))
  f.identity.confirming = false
  f.identity.account = 'other'
  assert.equal((await f.source('csdn')).pageStatus, 'mismatch')
  assert.deepEqual(f.sent, [])
})

test('账号探测排除占位值，知乎和今日头条保留大小写及用户名绑定', () => {
  const { ctx } = fixture()
  for (const platform of ['zhihu', 'toutiao']) {
    for (const name of ['default', 'UNKNOWN', 'undefined', 'null', '0', '00', '名字', 'abc@host', '']) {
      assert.equal(ctx.XrcPoolPlatforms.matches(platform, '', name), false)
    }
    const id = 'MS4wLjABAA_01-x'
    assert.equal(ctx.XrcPoolPlatforms.matches(platform, id, id), true)
    assert.equal(ctx.XrcPoolPlatforms.matches(platform, id, id.toLowerCase()), false)
    assert.equal(ctx.XrcPoolPlatforms.boundAccount(platform, { username: id }), id)
  }
})

test('掘金探测沿用登录接口超时，旧响应和心跳不覆盖当前账号或已认领的动作', async () => {
  const { ctx, timers } = fixture()
  const waiting = [], events = [], handlers = []
  ctx.JuejinCommunityReceipt = { report: event => events.push(event), install() {} }
  ctx.document = { readyState: 'loading', addEventListener() {} }
  ctx.location = { pathname: '/pins/new' }
  ctx.JuejinFeed = { currentUser: () => new Promise(resolve => waiting.push(resolve)) }
  ctx.chrome.runtime.onMessage.addListener = fn => handlers.push(fn)
  ctx.chrome.runtime.sendMessage = async () => ({ ok: true })
  run(ctx, 'juejin/core.js')
  run(ctx, 'juejin/background.js')
  vm.runInContext(read('juejin/content.js').replace('  async function start() {',
    '  globalThis.page = { notifyActivity, report, accountHandle }; async function start() {'), ctx)
  ctx.chrome.tabs.sendMessage = (_, message) => new Promise(resolve => {
    for (const handler of handlers) if (handler(message, {}, resolve) === true) return
  })
  const { scheduler } = ctx.createPlatformScheduler.platforms.get('juejin')
  const probe = () => scheduler.probe(8, { type: 'xrc-pool-probe', platform: 'juejin', fresh: true })
  const old = probe(), current = probe()
  assert.ok([...timers].every(timer => timer.ms >= 7000))
  waiting[1]('12345')
  assert.equal((await current).account, '12345')
  waiting[0]('98765')
  assert.equal((await old).account, '')
  assert.equal(ctx.page.accountHandle(), '12345')
  const claim = ctx.page.notifyActivity(true)
  waiting[2]('12345')
  assert.equal(await claim, true)
  const switched = probe()
  waiting[3]('54321')
  assert.equal((await switched).account, '54321')
  ctx.page.report('pin', 'success', 'post-id')
  assert.equal(events[0].accountHandle, '12345')
})

test('CSDN 只读本人主页资料，冲突身份和非站内文章不进入候选', () => {
  const document = {
    cookie: 'UserName=Reader', body: { innerText: '' }, readyState: 'loading', addEventListener() {},
    querySelector: key => key === '.user-profile-head-name' ? { textContent: '昵称', querySelector() { return null } } : null,
    querySelectorAll: () => []
  }
  const location = { origin: 'https://blog.csdn.net', pathname: '/other' }
  const ctx = vm.createContext({ document, location })
  run(ctx, 'actionTaxonomy.js')
  run(ctx, 'csdn/core.js')
  vm.runInContext(read('csdn/content.js').replace('  async function start() {',
    '  globalThis.page = { loginName, accountProfile, articleCandidates }; async function start() {'), ctx)
  assert.equal(ctx.page.accountProfile(), null)
  location.pathname = '/reader/'
  assert.equal(ctx.page.accountProfile().displayName, '昵称')
  document.cookie = 'UserName=Reader; UserName=other'
  assert.equal(ctx.page.loginName(), '')
  document.cookie = 'UserName=Reader; UserName=reader'
  assert.equal(ctx.page.loginName(), 'Reader')
  const card = href => ({ querySelector: selector => selector.startsWith('a.') ? { href, textContent: '文章标题' } : null })
  const home = 'https://blog.csdn.net/'
  document.querySelectorAll = selector => selector === 'article.blog-list-box' ? [
    card(home + 'Reader/article/details/8'), card('https://invalid.test/other/article/details/8'),
    card(home + 'other/article/details/9?ref=home'), card(home + 'other/article/details/9'),
    card(home + 'other/article/details/10invalid')
  ] : []
  assert.deepEqual(Array.from(ctx.page.articleCandidates(), row => row.id), ['9'])
})

test('小红书等本人入口挂载，拒绝冲突账号，回执和本机日报共用发布时的账号与事件号', async () => {
  const entry = id => ({ closest: () => ({ getAttribute: () => '/user/profile/' + id }) })
  let entries = [{}]
  const messages = []
  const document = { location: { hostname: 'creator.xiaohongshu.com' }, querySelectorAll: () => entries }
  const ctx = vm.createContext({
    document, chrome: { runtime: { sendMessage: msg => messages.push(msg) } },
    setTimeout(fn) { entries = [{}, entry('a123')]; fn() }
  })
  for (const file of ['xhs/note.js', 'platformReceipt.js', 'xhs/receipt.js']) run(ctx, file)
  assert.equal(await ctx.XhsInteractionNote.waitForCurrentUserId(document), 'a123')
  entries.push(entry('b123'))
  assert.equal(ctx.XhsInteractionNote.currentUserId(document), '')
  entries = [entry('b123')]
  ctx.XhsCommunityReceipt.report({ task: 'note-post', result: 'success', id: 'test-note-008', accountHandle: 'a123' })
  assert.equal(messages[0].account, 'a123')
  assert.equal(messages[1].event.accountHandle, 'a123')
  assert.equal(messages[0].id, messages[1].event.id)
})

test('小红书换页核对只凭明确发布成功信号，进入笔记管理页本身不算成功', async () => {
  const source = read('xhs/creator.js')
  const events = [], results = []
  const ctx = vm.createContext({
    location: { pathname: '/new/note-manager' },
    noticeText: () => '', readRateLimit: () => false,
    state: { publishId: 'test-note-009', currentNote: { sourceKey: 'story-id' } },
    posterApi: { RETRY_INTERVAL_MS: 60_000, failureLabel: () => '发布结果未知' },
    reportCommunityAction: event => events.push(event), markPublished() {},
    finishPosterCycle: (_, result) => results.push(result)
  })
  vm.runInContext(source.slice(source.indexOf('  function readPublishSuccess()'), source.indexOf('  function findField('))
    + source.slice(source.indexOf('  function confirmPublished()'), source.indexOf('  function applySession(')), ctx)
  await ctx.resolveSubmitting()
  assert.deepEqual(results, ['send-unconfirmed'])
  assert.deepEqual(events, [])
  ctx.location.pathname = '/publish/success'
  await ctx.resolveSubmitting()
  assert.deepEqual(results, ['send-unconfirmed', 'published'])
  assert.equal(events[0].id, 'test-note-009')
  assert.equal(events[0].targetId, 'story-id')
})

test('升级前的执行页只凭持久化页签编号和明确执行地址恢复，不刷新个人资料页', async () => {
  const f = fixture()
  f.store.xhsiaScheduler = { tabId: 8 }
  f.tabs[0].discarded = true
  f.tabs[0].url = 'https://www.xiaohongshu.com/user/profile/abc'
  await f.source('xhs', true)
  assert.deepEqual(f.reloads, [])
  f.tabs[0].url = 'https://www.xiaohongshu.com/explore'
  await f.source('xhs', true)
  assert.deepEqual(f.reloads, [8])
})
