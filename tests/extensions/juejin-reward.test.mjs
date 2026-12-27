import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const core = require('../../tools/x-reply-clipboard-extension/juejin/core.js')
const src = readFileSync(new URL('../../tools/x-reply-clipboard-extension/juejin/content.js', import.meta.url), 'utf8')

function runPage({ recorded = false, delay = 0, noClose = false, broken = false, title = '签到成功' } = {}) {
  const actions = []
  let tick = 0, closed = false
  const visible = { getClientRects: () => [{}] }
  const lottery = { ...visible, textContent: '去抽奖', click: () => assert.fail('不应抽奖') }
  const close = { ...visible, textContent: '', matches: sel => sel.includes('.byte-modal__close'), click() { actions.push('close'); closed = true } }
  const dialog = {
    ...visible,
    textContent: title + ' 本次签到获得 +1 矿石 已连续签到 1946 天 去抽奖',
    querySelector: sel => sel.includes('h2') ? { textContent: title } : null,
    querySelectorAll: () => noClose ? [lottery] : [lottery, close],
  }
  const button = { textContent: '立即签到', click() { actions.push('click') } }
  const ctx = vm.createContext({
    core, document: { body: { querySelectorAll: () => !closed && tick >= delay ? [dialog] : [] } },
    q: selector => selector === 'button.signin.btn' ? button : null,
    load: async () => ({ state: { checkinDay: recorded ? core.dayKey() : '' } }),
    wait: async () => { tick++ }, status() {}, appendAgentMessage() {},
    updateBackground: async msg => { actions.push(msg.result); if (broken) throw new Error('Extension context invalidated') },
    report: (_, result) => actions.push(result),
    makeupCheckins: async () => actions.push('makeup'),
  })
  vm.runInContext(src.slice(src.indexOf('  async function dismissCheckinReward'), src.indexOf('  async function clearMakeupSweep')) +
    src.slice(src.indexOf('  async function checkin({'), src.indexOf('  async function autoCheckinIfNeeded')), ctx)
  return { actions, run: () => ctx.checkin() }
}

test('签到只点击一次，等待延迟弹窗关闭后才进行补签', async () => {
  const page = runPage({ delay: 17 })
  await page.run()
  assert.deepEqual(page.actions, ['click', 'close', 'done', 'success', 'makeup'])
})
test('已有签到记录时只关闭残留奖励弹窗，不重复签到或上报', async () => {
  const page = runPage({ recorded: true })
  await page.run()
  assert.deepEqual(page.actions, ['close', 'makeup'])
})
test('上下文失效前已关弹窗，不误报成功', async () => {
  const page = runPage({ broken: true })
  await assert.rejects(page.run(), /invalidated/)
  assert.deepEqual(page.actions, ['close', 'done'])
})
test('没有关闭按钮时不点击抽奖，不穿透遮罩补签', async () => {
  const page = runPage({ noClose: true })
  await page.run()
  assert.deepEqual(page.actions, ['done'])
})
test('不把补签或其他弹窗认作普通签到成功', async () => {
  for (const title of ['补签成功', '签到规则', '请先登录']) {
    const page = runPage({ title })
    await page.run()
    assert.deepEqual(page.actions, ['click', 'retry', 'failed'])
  }
})
test('Markdown 编辑器写入校验兼容 CodeMirror 的换行归一化', () => {
  const source = readFileSync(new URL('../../tools/x-reply-clipboard-extension/juejin/editor-main.js', import.meta.url), 'utf8')
  const messages = []
  let listener
  let current = ''
  const editor = {
    getValue: () => current,
    setValue(value) { current = String(value).replace(/\r\n?/g, '\n') },
  }
  const window = { addEventListener: (type, handler) => { if (type === 'message') listener = handler }, postMessage: (message) => messages.push(message) }
  vm.runInNewContext(source, {
    window,
    location: { origin: 'https://juejin.cn' },
    document: { querySelector: (selector) => selector === '.CodeMirror' ? { CodeMirror: editor } : null },
  })
  listener({ source: window, data: { type: 'jjia-set-markdown', nonce: 'n1', markdown: '## 标题\r\n\r\n正文' } })
  assert.equal(messages.length, 1)
  assert.equal(messages[0].type, 'jjia-markdown-result')
  assert.equal(messages[0].nonce, 'n1')
  assert.equal(messages[0].ok, true)
})
