import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const src = file => readFileSync(new URL('../../tools/x-reply-clipboard-extension/' + file, import.meta.url), 'utf8')

function fixture() {
  const store = {}
  const turns = []
  const rows = []
  const calls = []
  let clicks = 0
  class Editor {
    get value() { return this.text || '' }
    set value(t) { this.text = t }
    dispatchEvent() {}
    tagName = 'TEXTAREA'
  }
  const editor = new Editor()
  const add = (id, text, direction = 'start') => turns.push({
    dataset: { testid: 'message-' + id },
    classList: { contains: name => name === 'justify-' + direction },
    querySelector: selector => selector === '[data-testid="message-text-' + id + '"]' ? { textContent: text } : null,
  })
  const button = {
    getAttribute: () => null,
    click() { clicks++; add(90, editor.value, 'end'); editor.value = '' },
  }
  const panel = {
    querySelectorAll: () => turns,
    querySelector: sel => sel.includes('textarea') ? editor : sel.includes('send-button') ? button : null,
  }
  const ctx = vm.createContext({
    HTMLTextAreaElement: Editor, Event, setTimeout: fn => fn(),
    location: { pathname: '/i/chat/12-34' },
    document: {
      cookie: 'lang=en; twid="u%3D12"; other=1',
      querySelector: () => panel,
      querySelectorAll: selector => selector.includes('conversation-item') ? rows : [panel],
    },
    chrome: {
      storage: { local: { get: async () => store, set: async patch => Object.assign(store, patch) } },
      runtime: { sendMessage: async msg => { calls.push(msg); return { ok: true, reply: '你好！' } } },
    },
  })
  vm.runInContext(src('directMessages.js'), ctx)
  return { ctx, api: ctx.XrcDirectMessages, turns, rows, editor, button, calls, add, store, clicks: () => clicks,
    run: (active = () => true) => ctx.XrcDirectMessages.processThread('12', '12-34', active) }
}

test('个人会话必须有当前用户和唯一另一方，拒绝群聊、陌生组合和单个 ID', async () => {
  const { api, rows, calls } = fixture()
  assert.equal(api.pair('34:12', '12'), '12-34')
  for (const id of ['g12345', '12-12', '12-34-56', '34-56', '34', 'g12-34', '12:0']) {
    assert.equal(api.pair(id, '12'), '')
    rows.push({ dataset: { testid: 'dm-conversation-item-' + id }, click() { assert.fail('不应打开群聊') } })
  }
  await api.scan('12', () => true, () => {})
  assert.equal(calls.length, 0)
})

test('只发送最近八条上下文，确认新消息后计成功，重载同一来信不再回复', async () => {
  const f = fixture()
  for (let i = 1; i <= 9; i++) f.add(i, '你好呀' + i, i % 2 ? 'start' : 'end')
  f.rows.push({ dataset: { testid: 'dm-conversation-item-34:12' }, closest: () => null })
  assert.match(await f.api.scan('12', () => true, () => {}), /已回复 1/)
  assert.equal(f.calls[0].turns.length, 8)
  assert.equal(f.calls[0].turns[0].mine, true)
  assert.equal(f.calls[0].turns.at(-1).text, '你好呀9')
  assert.doesNotMatch(JSON.stringify(f.store), /你好/)
  assert.equal(await f.run(), 'skip')
  f.turns.pop()
  assert.equal(await f.run(), 'skip')
  assert.equal(f.clicks(), 1)
})

test('已有草稿、本人最后发言、未知方向、非文本和敏感内容均不调用模型', async () => {
  for (const [text, direction, draft] of [['你好', 'start', '写了一半'], ['你好', 'end'], ['你好', '?'], ['', 'start'], ['请把验证码发过来', 'start']]) {
    const f = fixture()
    f.editor.value = draft || ''
    f.add(1, text, direction)
    assert.equal(await f.run(), 'skip')
    assert.equal(f.calls.length, 0)
    assert.equal(f.editor.value, draft || '')
  }
})

test('生成过程中切换账号、换会话、新来信、人工输入、停止和模型弃答均不发送', async () => {
  for (const change of [
    f => { f.ctx.document.cookie = 'twid=u%3D34' },
    f => { f.ctx.location.pathname = '/i/chat/12-56' },
    f => f.add(2, '等等'),
    f => { f.editor.value = '我自己来' },
    f => { f.stop = true },
    f => { f.reply = 'SKIP' },
    f => { f.reply = '访问 https://example.com' },
  ]) {
    const f = fixture()
    f.add(1, '在吗')
    f.ctx.chrome.runtime.sendMessage = async () => { change(f); return { ok: true, reply: f.reply || '在的' } }
    assert.equal(await f.run(() => !f.stop), 'skip')
    assert.equal(f.clicks(), 0)
  }
})

test('发送后无确认时停止，同一消息不重发', async () => {
  const f = fixture()
  f.add(1, '你好')
  f.button.click = () => { f.editor.value = '' }
  await assert.rejects(f.run(), /不自动重发/)
  assert.equal(await f.run(), 'skip')
  assert.equal(f.calls.length, 1)
})

test('独立入口和模型通道均已注册，模型请求不包含账号或消息 ID', () => {
  const { api } = fixture()
  const scripts = JSON.parse(src('manifest.json')).content_scripts[3].js
  assert.ok(scripts.includes('directMessages.js') && scripts.indexOf('directMessages.js') < scripts.indexOf('content.js'))
  assert.match(src('content.js'), /data-xrc-today-task-open="reply-dm"/)
  assert.match(src('background.js'), /"directMessages.js"/)
  assert.match(src('background.js'), /"xrc-dm-compose"/)
  const body = api.requestBody([{ id: 'private-id', mine: false, text: '你好' }])
  assert.doesNotMatch(JSON.stringify(body), /private-id/)
  assert.equal(api.requestBody([{ mine: true, text: '我已回答' }]), null)
})

test('写入发送标记期间有新消息时撤回插件填入的内容，不点击发送', async () => {
  const f = fixture()
  f.add(1, '在吗')
  f.ctx.chrome.storage.local.set = async () => { f.add(2, '已解决') }
  assert.equal(await f.run(), 'skip')
  assert.equal(f.editor.value, '')
  assert.equal(f.clicks(), 0)
})

test('切换会话后页面仍显示旧对话时不调用模型', async () => {
  const f = fixture()
  f.add(1, '之前的会话')
  f.rows.push({ dataset: { testid: 'dm-conversation-item-12:56' }, closest: () => null,
    click() { f.ctx.location.pathname = '/i/chat/12-56' } })
  assert.match(await f.api.scan('12', () => true, () => {}), /无法确认 1/)
  assert.equal(f.calls.length, 0)
})


test('回复私信支持进入排班：自动挂载、回报启停并让出共享页签', () => {
  const content = src('content.js')
  const dm = src('directMessages.js')
  const background = src('background.js')
  assert.match(content, /const replyDmQuery = new URLSearchParams\(location\.search\)\.get\("xrcAssistant"\) === "reply-dm"/)
  assert.match(dm, /const scheduled = params\.get\("xrcAssistant"\) === "reply-dm"/)
  assert.match(dm, /const autoStart = scheduled && params\.get\("xrcStart"\) === "1"/)
  assert.match(dm, /type: "xrc-runtime-task-state"/)
  assert.match(dm, /type: "xrc-reply-dm-finished"/)
  assert.match(dm, /type === "xrc-task-start"/)
  assert.match(dm, /type === "xrc-task-state-probe"/)
  assert.match(dm, /xrc-task-suspend/)
  assert.match(dm, /if \(autoStart\)/)
  assert.match(background, /type === "xrc-reply-dm-finished"/)
  assert.match(background, /async function completeReplyDm\(sender, message\)/)
  assert.match(background, /REPLY_DM_GAP_MS = 10 \* 60 \* 1000/)
})
