import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = name => readFileSync(new URL('../../tools/x-reply-clipboard-extension/' + name, import.meta.url), 'utf8')

function page({ placeholder = "What's happening?", submit = 'Post', draft = '', confirm = true, permit = true, workbench = false, failSave = false, loading = 0 } = {}) {
  let now = 1000
  const clicks = [], writes = [], notices = []
  const body = { tagName: 'MAIN' }
  const container = { tagName: 'DIV', parentElement: body, querySelector: () => null,
    querySelectorAll: selector => selector === 'button' ? [button] : [] }
  class Field {
    tagName = 'TEXTAREA'
    parentElement = container
    getAttribute(name) { return name === 'placeholder' ? placeholder : '' }
    get value() { return draft }
    set value(text) { draft = text }
    closest() { return null }
    dispatchEvent() {}
  }
  const editor = new Field()
  const button = { innerText: submit, closest: () => null, getAttribute: () => null,
    click() {
      clicks.push(editor.value)
      editor.value = ''
      if (confirm) notices.push({ textContent: 'Your post was sent.' })
    }
  }
  const ctx = vm.createContext({
    Event, HTMLTextAreaElement: Field, URL,
    document: { body, querySelectorAll(selector) {
      if (selector === 'main textarea') return [editor]
      if (selector.includes('[role="status"]')) return notices
      return []
    } },
    chrome: { storage: { local: { set: async patch => {
      if (failSave) throw Error('storage full')
      writes.push(structuredClone(patch))
    } } },
      runtime: { sendMessage: async msg => loading-- > 0 ? { ok: false, reason: 'loading' } : ({
        ok: permit && msg.type === 'xrc-post-preflight' && msg.workbench === workbench && msg.kind === (workbench ? 'normal' : 'mutual'),
        accountHandle: 'owner'
      }) } },
    clock: () => now, location: { pathname: '/home' },
    setTimeout: fn => queueMicrotask(fn),
    XInteractionTimer: { wait(ms) {
      if (ms === 3500) return new Promise(() => {})
      now += ms
      return Promise.resolve()
    } }
  })
  vm.runInContext(`
    Date.now = clock
    globalThis.window = globalThis
    const listeners = new Set()
    window.addEventListener = (_, fn) => listeners.add(fn)
    window.removeEventListener = (_, fn) => listeners.delete(fn)
    window.postMessage = data => { for (const fn of listeners) fn({ source: window, data }) }
  `, ctx)
  vm.runInContext(source('draftFill.js'), ctx)
  vm.runInContext(source('poster.js'), ctx)
  const poster = ctx.XInteractionPoster
  poster.setPostKind('mutual')
  return { poster, clicks, writes, editor }
}

test('X 首页普通 textarea 仅匹配独立发帖框，核对原稿并在发送前留下待核对标记', async () => {
  for (const options of [{}, { placeholder: '有什么新鲜事？', submit: '发布' }]) {
    const { poster, clicks, writes } = page(options)
    assert.equal(await poster.publishPost('第一段\n\n第二段'), 'ok')
    assert.deepEqual(clicks, ['第一段\n\n第二段'])
    assert.equal(writes[0].xrcPosterPublishListMutual.needsReview, true)
  }
})

test('X 的回复框、非发布按钮、账号核验失败及用户草稿均不能触发发布', async () => {
  for (const options of [{ placeholder: 'Post your reply' }, { submit: 'Reply' }, { permit: false }, { draft: '手工草稿' }, { failSave: true }]) {
    const { poster, clicks, editor } = page(options)
    assert.notEqual(await poster.publishPost('候选文案'), 'ok')
    assert.equal(clicks.length, 0)
    if (options.draft) assert.equal(editor.value, options.draft)
  }
})

test('发帖页加载时只重试校验，仍未就绪不发送，恢复后也只点击一次', async () => {
  const ready = page({ loading: 2 })
  assert.equal(await ready.poster.publishPost('候选文案'), 'ok')
  assert.deepEqual(ready.clicks, ['候选文案'])
  const stalled = page({ loading: 20 })
  assert.equal(await stalled.poster.publishPost('候选文案'), 'preflight-failed')
  assert.deepEqual(stalled.clicks, [])
})

test('仅清空输入框不能确认发送成功，待核对时不能再次发送', async () => {
  const { poster, clicks } = page({ confirm: false })
  assert.equal(await poster.publishPost('候选文案'), 'send-unconfirmed')
  assert.notEqual(await poster.publishPost('候选文案'), 'ok')
  assert.equal(clicks.length, 1)
})

test('互关帖卡片、面板操作区和页面接力都使用互关帖执行器', () => {
  const content = source('content.js')
  const ctx = vm.createContext({ postApi: {}, isEnglishMarketAccount: () => false })
  const names = ['validAssistantMode', 'validTaskKey', 'isPosterMode', 'assistantModeForTask',
    'resolvePosterTaskMode', 'posterKindFromMode', 'posterTaskKey', 'launchFromMode']
  vm.runInContext([content.match(/const ASSISTANT_MODES = .+;/)[0], ...names.map(name =>
    content.match(new RegExp('  function ' + name + '\\([^]*?\\n  \\}'))[0])].join('\n'), ctx)
  const mode = ctx.assistantModeForTask('poster-mutual')
  assert.equal(mode, 'poster-mutual')
  assert.equal(ctx.launchFromMode(mode, true).assistantMode, mode)
  assert.equal(ctx.posterTaskKey(mode), mode)
  assert.equal(ctx.posterKindFromMode(mode), 'mutual')
})

test('工作台用普通帖复核，沿用独立预占，不能污染互关帖列表和当前草稿', async () => {
  const { poster, clicks, writes, editor } = page({ workbench: true })
  assert.equal(poster.findInlineComposer().editor, editor)
  assert.equal(await poster.publishPost('排期正文', null, { workbench: true }), 'ok')
  assert.deepEqual(clicks, ['排期正文'])
  assert.deepEqual(writes, [])
  assert.equal(poster.snapshot().postKind, 'mutual')
  assert.equal(poster.snapshot().currentPost, '')
})

test('图片帖接力允许整点后 15 分钟内开始，已保存的下一档和发完后的间隔仍有效', () => {
  const { poster } = page()
  const start = Date.parse('2027-01-02T08:00:00+08:00')
  const next = Date.parse('2027-01-02T14:00:00+08:00')
  assert.equal(poster.premiumStartAt(start + 1, 3), start + 1)
  assert.equal(poster.premiumStartAt(start + 899999, 3), start + 899999)
  assert.equal(poster.premiumStartAt(start + 900000, 3), next)
  assert.equal(poster.premiumStartAt(start + 1, 3, next), next)
  assert.equal(poster.nextPremiumPostAt(start + 1, 3), next)
})
