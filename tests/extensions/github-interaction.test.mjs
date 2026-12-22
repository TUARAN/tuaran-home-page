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

async function page(task, { login = 'alice', starred = false, draft = '' } = {}) {
  const clicks = []
  const location = { pathname: '/other/project' + (task === 'repo-star' ? '' : '/issues/new') }
  class Field {
    constructor(tagName, value = '') { this.tagName = tagName; this.value = value }
    set value(text) { this.text = text }
    get value() { return this.text }
    dispatchEvent() {}
    getClientRects() { return [1] }
    getAttribute() { return null }
  }
  const title = new Field('INPUT'), body = new Field('TEXTAREA', draft)
  const star = Object.assign(new Field(), { click() { clicks.push('star'); starred = true } })
  const submit = Object.assign(new Field(), { textContent: 'Create issue', click() { clicks.push(title.value, body.value); location.pathname = '/other/project/issues/12' } })
  const document = {
    querySelector: selector => ({ content: selector.includes('user-login') ? login : selector.includes('nwo') ? info.repo : 'true' }),
    querySelectorAll(selector) {
      if (selector.includes('/unstar')) return starred ? [star] : []
      if (selector.includes('/star')) return starred ? [] : [star]
      if (selector.startsWith('input')) return [title]
      if (selector.startsWith('textarea')) return [body]
      if (selector === 'main button') return [submit]
      if (selector.includes('issue-title')) return [Object.assign(new Field(), { textContent: info.title })]
      return []
    }
  }
  let done
  const chrome = { runtime: { async sendMessage(msg) {
    if (msg.type === 'ghia-ready') return { job: { ...info, task } }
    if (msg.type === 'ghia-done') done = msg
    return { ok: true }
  } } }
  await vm.runInNewContext(read('github/execute.js'), { chrome, document, location, HTMLInputElement: Field, HTMLTextAreaElement: Field, Event })
  return { clicks, done }
}

test('Star only clicks an unstarred repo once, never reverses a star or acts as another login', async () => {
  assert.deepEqual((await page('repo-star')).clicks, ['star'])
  assert.deepEqual((await page('repo-star', { starred: true })).clicks, [])
  assert.equal((await page('repo-star', { login: 'bob' })).done.ok, false)
})
test('Issue uses the browser form, verifies the issue page and leaves existing drafts alone', async () => {
  const { clicks, done } = await page('issue-create')
  assert.deepEqual(clicks, ['Repro', 'Steps'])
  assert.equal(done.status, '已创建 #12')
  assert.deepEqual((await page('issue-create', { draft: 'template' })).clicks, [])
})
