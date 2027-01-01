import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { BOOK_GROUPS, BOOK_ITEMS } from '../../lib/interaction/interactionBook.mjs'

const require = createRequire(import.meta.url)
const source = new URL('../../app/(x)/x-workbench/CreatorLetter.jsx', import.meta.url)
const { code } = await require('next/dist/build/swc').transform(await readFile(source, 'utf8'), {
  filename: source.pathname,
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } }, target: 'es2022' },
  module: { type: 'commonjs' },
})

function mount({ hash = '', search = '', sessionStorage } = {}) {
  let effect
  const exports = {}
  vm.runInNewContext(code, {
    exports, URLSearchParams, window: { location: { hash, search }, sessionStorage },
    require(name) {
      if (name === 'react') return { useRef: current => ({ current }), useEffect: fn => { effect = fn } }
      if (name.endsWith('.css')) return {}
      return require(name)
    },
  })
  const element = exports.default()
  const [trigger, dialog] = element.props.children
  const modal = { open: false, showModal() { this.open = true }, close() { this.open = false; dialog.props.onClose() } }
  dialog.props.ref.current = modal
  dialog.props.children[1].props.ref.current = { focus() {} }
  effect()
  return { element, modal, trigger, dialog }
}

test('首页首次打开书信，关闭和返回后可重读，指定平台和锚点不拦截', () => {
  const sessionStorage = { getItem(key) { return this[key] }, setItem(key, value) { this[key] = value } }
  const first = mount({ sessionStorage })
  assert.equal(first.modal.open, true)
  first.dialog.props.children[2].props.children[1].props.onClick()
  assert.equal(first.modal.open, false)
  const back = mount({ sessionStorage })
  assert.equal(back.modal.open, false)
  back.trigger.props.onClick()
  assert.equal(back.modal.open, true)
  assert.equal(mount({ hash: '#monitor' }).modal.open, false)
  assert.equal(mount({ search: '?platform=github' }).modal.open, false)
  assert.equal(mount().modal.open, true)
})

test('信末的四个链接对应读本的实际篇章，保留工作台入口；首页不再单列书信入口', async () => {
  const home = await readFile(new URL('./WorkbenchClient.jsx', source), 'utf8')
  assert.doesNotMatch(home, /<CreatorLetter \/>/)
  assert.doesNotMatch(home, /给创作者的一封大互动书信/)
  const html = renderToStaticMarkup(mount().element)
  assert.match(html, /<dialog[^>]*aria-labelledby="creator-letter-title"/)
  assert.match(html, /给创作者的一封大互动书信/)
  assert.match(html, /大互动智能体能帮你/)
  const ids = Array.from(html.matchAll(/href="\/theory#([^"]+)"/g), match => match[1])
  assert.deepEqual(ids, ['method', 'history', 'quick-start', 'review'])
  for (const id of ids) assert.ok([...BOOK_GROUPS, ...BOOK_ITEMS].some(item => item.id === id), id)
  assert.match(html, /进入工作台/)
})
