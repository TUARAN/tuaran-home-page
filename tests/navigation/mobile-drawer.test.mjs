import test from 'node:test'
import assert from 'node:assert/strict'
import { bindDrawer } from '../../lib/site/mobileDrawer.mjs'

test('导航打开、双向循环、嵌套搜索、退出、恢复焦点和滚动', () => {
  const doc = new EventTarget()
  doc.body = { style: { overflow: 'auto' } }
  const desktop = new EventTarget()
  const item = () => ({ tabIndex: 0, getClientRects: () => [1], focus() { doc.activeElement = this } })
  const opener = { ...item(), isConnected: true }, first = item(), last = item()
  const drawer = { ...item(), tabIndex: -1, querySelectorAll: () => [{ ...item(), disabled: true }, first, last] }
  let closed = 0
  const release = bindDrawer(drawer, opener, () => closed++, doc, desktop)
  const press = (key, shiftKey = false, handled = false) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key, shiftKey })
    if (handled) event.preventDefault()
    doc.dispatchEvent(event)
  }
  assert.equal(doc.activeElement, drawer)
  press('Tab')
  assert.equal(doc.activeElement, first)
  assert.equal(doc.body.style.overflow, 'hidden')
  press('Tab', true)
  assert.equal(doc.activeElement, last)
  press('Tab')
  assert.equal(doc.activeElement, first)
  press('Escape', false, true)
  assert.equal(closed, 0)
  press('Escape')
  assert.equal(closed, 1)
  release()
  assert.equal(doc.activeElement, opener)
  assert.equal(doc.body.style.overflow, 'auto')
  press('Escape')
  assert.equal(closed, 1)
})
