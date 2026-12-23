import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
const read = file => readFileSync(new URL('../../tools/x-reply-clipboard-extension/' + file, import.meta.url), 'utf8')
const info = { login: 'alice', repo: 'other/project', task: 'issue-create', title: 'Repro', body: 'Steps' }

test('GitHub uses one managed tab, binds the session and never resubmits an uncertain issue', async () => {
  let onMessage, alarm, url, now = 0
  const store = {}
  const storage = { get: async k => ({ [k]: structuredClone(store[k]) }), set: async patch => Object.assign(store, structuredClone(patch)) }
  const chrome = {
    storage: { session: storage, local: storage },
    alarms: { onAlarm: { addListener(fn) { alarm = fn } }, get() {}, create() {}, clear() {} },
    runtime: { onMessage: { addListener(fn) { onMessage = fn } } },
    tabs: { create: async () => ({ id: 5 }), update: async (_, opts) => { url = opts.url } }
  }
  const ctx = vm.createContext({ chrome, URL, crypto, Date: class extends Date { static now() { return now } },
    createPlatformReceipt: () => ({ heartbeatFromBackground: async () => {}, accept: async () => {} }) })
  vm.runInContext(read('platformBoard.js'), ctx)
  vm.runInContext(read('github/discovery.js'), ctx)
  vm.runInContext(read('github/background.js'), ctx)
  const send = (type, data = {}, id = 5) => new Promise(resolve => onMessage({ type: 'ghia-' + type, ...data }, { url: url || 'https://github.com/', frameId: 0, tab: { id } }, resolve))
  assert.ok((await send('add', { ...info, repo: 'bad/..' })).error)
  assert.ok((await send('add', { ...info, repo: 'alice/self' })).error)
  const { jobs: [job] } = await send('add', info)
  assert.equal(job.body, undefined)
  assert.ok((await send('add', info)).error)
  now = 60001
  await alarm({ name: 'ghia-run' })
  assert.equal(url, 'https://github.com/other/project/issues/new')
  assert.equal((await send('ready', {}, 6)).job, undefined)
  assert.equal((await send('ready')).job.body, 'Steps')
  assert.ok((await send('before-click', { ...job, login: 'bob' })).error)
  assert.ok((await send('before-click', { ...job, login: 'alice' })).ok)
  assert.ok((await send('before-click', { ...job, login: 'alice' })).error)
  assert.equal((await send('ready')).verify, true)
  now += 120000
  await alarm({ name: 'ghia-run' })
  await send('remove', { ...job, login: 'alice' })
  assert.ok((await send('add', info)).error)
  assert.equal(store.ghiaQueueV1.jobs.length, 0)
})

test('Issue 支持 immediate 立即打开新建页，不再固定等待一分钟', async () => {
  let onMessage, alarm, url
  const store = {}
  const storage = { get: async k => ({ [k]: structuredClone(store[k]) }), set: async patch => Object.assign(store, structuredClone(patch)) }
  const chrome = {
    storage: { session: storage, local: storage },
    alarms: { onAlarm: { addListener(fn) { alarm = fn } }, get() {}, create() {}, clear() {} },
    runtime: { onMessage: { addListener(fn) { onMessage = fn } } },
    tabs: { create: async () => ({ id: 9 }), update: async (_, opts) => { url = opts.url } }
  }
  const ctx = vm.createContext({ chrome, URL, crypto, Date,
    createPlatformReceipt: () => ({ heartbeatFromBackground: async () => {}, accept: async () => {} }),
    GhiaDiscovery: { keyFor: (login, task) => `ghiaDiscover:${login}:${task}` } })
  vm.runInContext(read('platformBoard.js'), ctx)
  vm.runInContext(read('github/background.js'), ctx)
  const send = (type, data = {}) => new Promise(resolve => onMessage({ type: 'ghia-' + type, ...data }, { url: 'https://github.com/', frameId: 0, tab: { id: 9 } }, resolve))
  const payload = { ...info, immediate: true }
  const { jobs: [job] } = await send('add', payload)
  assert.ok(job.due <= Date.now())
  assert.equal(url, 'https://github.com/other/project/issues/new')
  assert.equal(store.ghiaQueueV1.jobs[0].tabId, 9)
})

async function page(task, { login = 'alice', starred = false, draft = '', verify = false } = {}) {
  const calls = []
  const location = { pathname: '/other/project' + (task === 'repo-star' ? '' : '/issues/new') }
  location.href = 'https://github.com' + location.pathname
  class Field {
    constructor(tagName, value = '') { this.tagName = tagName; this.value = value }
    set value(text) { this.text = text }
    get value() { return this.text }
    dispatchEvent() {}
    getClientRects() { return [1] }
    getAttribute() { return null }
  }
  const title = new Field('INPUT'), body = new Field('TEXTAREA', draft)
  const submit = Object.assign(new Field(), { textContent: 'Create issue', click() { calls.push(title.value, body.value); location.pathname = '/other/project/issues/12' } })
  const starForm = {
    getAttribute: name => name === 'action' ? '/other/project/star' : null,
    submit() { calls.push('star'); starred = true }
  }
  const unstarForm = {
    getAttribute: name => name === 'action' ? '/other/project/unstar' : null,
    submit() { calls.push('unstar') }
  }
  const document = {
    querySelector: selector => ({ content: selector.includes('user-login') ? login : selector.includes('nwo') ? info.repo : 'true' }),
    querySelectorAll(selector) {
      if (selector === 'form[action]') return starred ? [unstarForm] : [starForm]
      if (selector.startsWith('input')) return [title]
      if (selector.startsWith('textarea')) return [body]
      if (selector === 'main button') return [submit]
      if (selector.includes('issue-title')) return [Object.assign(new Field(), { textContent: info.title })]
      return []
    }
  }
  let done
  const chrome = { runtime: { async sendMessage(msg) {
    if (msg.type === 'ghia-ready') return { verify, job: { ...info, task } }
    if (msg.type === 'ghia-done') done = msg
    return { ok: true }
  } } }
  await vm.runInNewContext(read('github/execute.js'), { chrome, document, location, URL, HTMLInputElement: Field, HTMLTextAreaElement: Field, Event })
  return { calls, done }
}

test('Star 提交仓库 Star 表单，不合成点击 React 按钮，并核对跳转后的状态', async () => {
  const submitted = await page('repo-star')
  assert.deepEqual(submitted.calls, ['star'])
  assert.equal(submitted.done.status, '已 Star')
  const already = await page('repo-star', { starred: true })
  assert.deepEqual(already.calls, [])
  assert.equal(already.done.status, '此前已 Star')
  const verified = await page('repo-star', { starred: true, verify: true })
  assert.deepEqual(verified.calls, [])
  assert.equal(verified.done.status, '已 Star')
  assert.equal((await page('repo-star', { login: 'bob' })).done.ok, false)
})
test('Issue 用浏览器表单创建，核对页面后成功，保留已有草稿且拒绝切换账号', async () => {
  const { calls, done } = await page('issue-create')
  assert.deepEqual(calls, ['Repro', 'Steps'])
  assert.equal(done.status, '已创建 #12')
  assert.deepEqual((await page('issue-create', { draft: 'template' })).calls, [])
  assert.equal((await page('issue-create', { login: 'bob' })).done.ok, false)
})

function discoveryFixture(rows, { duplicate = false, found = false, limited = false } = {}) {
  const calls = [], store = {}
  const local = {
    async get(key) { return { [key]: structuredClone(store[key]) } },
    async set(data) { Object.assign(store, structuredClone(data)) }
  }
  const ctx = vm.createContext({ TextDecoder, atob, AbortSignal, chrome: { storage: { local } },
    async fetch(url, options) {
      assert.equal(options.credentials, 'omit')
      assert.equal(options.method, undefined)
      const { origin, pathname, searchParams } = new URL(url)
      assert.equal(origin, 'https://api.github.com')
      calls.push(pathname)
      const ok = data => ({ status: 200, ok: true, json: async () => data })
      if (limited) return { status: 403, headers: { get() { return '0' } } }
      if (pathname === '/search/repositories') {
        assert.match(searchParams.get('q'), /stars:0\.\.100/)
        return ok({ items: rows })
      }
      if (pathname.endsWith('/readme')) return ok({ path: 'README.md', encoding: 'base64',
        content: Buffer.from('[Guide](./docs/setup.md#config)').toString('base64') })
      if (pathname.endsWith('/contents/docs/setup.md')) return found ? ok({ type: 'file' }) : { status: 404 }
      assert.equal(pathname, '/search/issues')
      assert.match(searchParams.get('q'), /repo:other\/demo is:issue in:title,body "docs\/setup.md"/)
      return ok({ total_count: duplicate ? 1 : 0, incomplete_results: false })
    } })
  vm.runInContext(read('github/discovery.js'), ctx)
  return { ...ctx.GhiaDiscovery, calls, store }
}

const sample = { full_name: 'other/demo', private: false, language: 'JS', description: 'Demo', stargazers_count: 0, has_issues: true }
test('GitHub 双任务按账号独立发现，含 0 和 100，排除本人、私有、归档、禁用、Fork、超限和关闭 Issue 的仓库', async () => {
  const { eligible, discover, calls, store, keyFor } = discoveryFixture([sample, { ...sample, full_name: 'other/next', stargazers_count: 100 }])
  for (const changes of [{ private: true }, { archived: true }, { disabled: true }, { fork: true }, { stargazers_count: 101 },
    { stargazers_count: -1 }, { full_name: 'Alice/demo' }, { has_issues: false }]) {
    assert.equal(eligible({ ...sample, ...changes }, 'alice', 'issue-create'), false)
  }
  const request = { login: 'alice', task: 'repo-star' }
  const key = keyFor('alice', request.task)
  await Promise.all([discover(request), discover(request)])
  const first = store[key].candidate
  await discover(request)
  await discover({ ...request, force: true })
  assert.notEqual(store[key].candidate.repo, first.repo)
  assert.equal(store[key].candidate.stars + first.stars, 100)
  assert.equal(calls.length, 1)
  await discover({ ...request, login: 'bob', enabled: false })
  await discover({ ...request, login: 'bob' })
  assert.equal(calls.length, 1)
  assert.equal(store[keyFor('bob', request.task)].enabled, false)
  assert.equal(store[key].enabled, true)
})

test('GitHub Issue 只对本仓 README 失效文档链接生成草稿，跳过有效、重复和限流结果', async () => {
  const request = { login: 'alice', task: 'issue-create' }
  for (const options of [{}, { found: true }, { duplicate: true }, { limited: true }]) {
    const { discover, store, keyFor, documentLink } = discoveryFixture([sample], options)
    assert.equal(documentLink('[x](https://example.org/a.md) ![x](a.md) [x](../foo.md)'), undefined)
    await discover(request)
    const result = store[keyFor(request.login, request.task)]
    if (options.limited) assert.match(result.error, /限流/)
    if (Object.keys(options).length) assert.ok(!result.candidate)
    else {
      assert.match(result.candidate.title, /docs\/setup.md/)
      assert.match(result.candidate.body, /404/)
      assert.equal(result.candidate.repo, 'other/demo')
    }
  }
})

test('GitHub Star 经 gh CLI 桥执行，核对账号与回查，并拒绝旧版排班 Star', async () => {
  let onMessage
  const store = {}
  let url = ''
  const storage = { get: async k => ({ [k]: structuredClone(store[k]) }), set: async patch => Object.assign(store, structuredClone(patch)) }
  const chrome = {
    storage: { session: storage, local: storage },
    alarms: { onAlarm: { addListener() {} }, get() {}, create() {}, clear() {} },
    runtime: { onMessage: { addListener(fn) { onMessage = fn } } },
    tabs: { create: async () => ({ id: 5 }), update: async (_, opts) => { url = opts.url }, get: async () => null, remove: async () => {} }
  }
  const calls = []
  let starred = true
  const ctx = vm.createContext({
    chrome, URL, crypto, Date,
    createPlatformReceipt: () => ({ heartbeatFromBackground: async () => {}, accept: async () => {} }),
    GhiaGhCli: {
      async whoami() { return 'alice' },
      async isStarred(repo) { calls.push(['is', repo]); return starred },
      async star(repo, login) { calls.push(['star', repo, login]); starred = true }
    },
    GhiaDiscovery: { keyFor: (login, task) => `ghiaDiscover:${login}:${task}` }
  })
  vm.runInContext(read('platformBoard.js'), ctx)
  vm.runInContext(read('github/background.js'), ctx)
  const send = (type, data = {}, id = 5) => new Promise(resolve => onMessage({ type: 'ghia-' + type, ...data }, { url: url || 'https://github.com/', frameId: 0, tab: { id } }, resolve))
  assert.ok((await send('add', { login: 'alice', repo: 'other/demo', task: 'repo-star' })).error)
  const key = 'ghiaDiscover:alice:repo-star'
  const candidate = { repo: 'other/demo' }
  store[key] = { candidate }
  const duplicate = await send('star', { login: 'alice', repo: 'other/demo', confirmed: true })
  assert.equal(duplicate.status, '此前已 Star')
  assert.equal(store[key].candidate, null)
  store[key] = { candidate }
  starred = false
  calls.length = 0
  const ok = await send('star', { login: 'alice', repo: 'other/demo', confirmed: true })
  assert.equal(ok.status, '已 Star')
  assert.deepEqual(calls, [['is', 'other/demo'], ['star', 'other/demo', 'alice'], ['is', 'other/demo']])
  const day = store.ghiaHistory.days[Object.keys(store.ghiaHistory.days)[0]]
  assert.equal(day['repo-star'], 1)
  assert.equal(day['star-confirmed'], 1)
  assert.equal(store[key].candidate, null)
  assert.ok((await send('star', { login: 'alice', repo: candidate.repo, confirmed: true })).error)
  store['ghiaDiscover:bob:repo-star'] = { candidate }
  assert.match((await send('star', { login: 'bob', repo: 'other/demo' })).error, /不一致/)
  assert.equal(store.ghiaQueueV1, undefined)
  ctx.GhiaGhCli.whoami = async () => { throw new Error('native host missing') }
  store[key] = { candidate }
  const msg = { login: 'alice', repo: candidate.repo }
  const auto = await send('star', msg)
  assert.equal(auto.pending, true)
  assert.match(auto.status, /网页/)
  assert.equal(store.ghiaQueueV1.jobs[0].repo, candidate.repo)
  assert.ok((await send('star', msg)).error)
  assert.ok((await send('star', { ...msg, confirmed: true })).error)
  const job = store.ghiaQueueV1.jobs[0]
  assert.equal(job.tabId, 5)
  assert.equal(job.repo, candidate.repo)
  assert.equal((await send('ready', {}, 5)).job.id, job.id)
  assert.equal((await send('before-click', { id: job.id, login: 'alice' }, 5)).ok, true)
  const verify = await send('ready', {}, 5)
  assert.equal(verify.verify, true)
  assert.equal(verify.job.id, job.id)
  assert.ok((await send('star', { ...msg, confirmed: true })).error)
  assert.equal(store.ghiaQueueV1.jobs.length, 1)
  await send('done', { id: job.id, login: 'alice', ok: true, status: '已 Star' })
  assert.equal(store[key].candidate, null)
  assert.equal(Object.values(store.ghiaHistory.days)[0]['repo-star'], 2)
})

test('gh CLI 桥把 connectNative 请求映射为消息', async () => {
  const messages = []
  const chrome = { runtime: { connectNative() {
    const port = {
      onMessage: { addListener(fn) { port._fn = fn } },
      onDisconnect: { addListener() {} },
      postMessage(msg) {
        messages.push(msg)
        const response = msg.cmd === 'whoami' ? { ok: true, login: 'alice' }
          : msg.cmd === 'is_starred' ? { ok: true, starred: true } : { ok: true }
        queueMicrotask(() => port._fn(response))
      },
      disconnect() {}
    }
    return port
  }, lastError: null } }
  const ctx = vm.createContext({ chrome, setTimeout, clearTimeout, queueMicrotask })
  vm.runInContext(read('github/ghCli.js'), ctx)
  const cli = ctx.GhiaGhCli
  assert.equal(await cli.whoami(), 'alice')
  assert.equal(await cli.isStarred('o/r'), true)
  await cli.star('o/r', 'alice')
  assert.deepEqual(messages.map(m => m.cmd), ['whoami', 'is_starred', 'star', 'is_starred'])
})

test('GitHub 发现可排除 gh 已 Star 的仓库', async () => {
  const rows = [{ full_name: 'other/old', private: false, language: 'JS', description: 'A', stargazers_count: 1, has_issues: true },
    { full_name: 'other/fresh', private: false, language: 'JS', description: 'B', stargazers_count: 2, has_issues: true }]
  const { find } = discoveryFixture(rows)
  const result = await find('alice', 'repo-star', [], { isStarred: async repo => repo.toLowerCase() === 'other/old' })
  assert.equal(result.candidate.repo, 'other/fresh')
})

test('GitHub 同时查找两类候选只搜索一次，暂停和查重记录互相独立', async () => {
  const { discover, store, keyFor, calls } = discoveryFixture([sample])
  const login = 'alice'
  await Promise.all(['repo-star', 'issue-create'].map(task => discover({ login, task })))
  assert.equal(calls.filter(path => path === '/search/repositories').length, 1)
  await discover({ login, task: 'repo-star', enabled: false })
  assert.equal(store[keyFor(login, 'repo-star')].enabled, false)
  assert.equal(store[keyFor(login, 'issue-create')].enabled, true)
  assert.equal(store[keyFor(login, 'repo-star')].candidate.title, undefined)
  assert.match(store[keyFor(login, 'issue-create')].candidate.title, /setup.md/)
})
