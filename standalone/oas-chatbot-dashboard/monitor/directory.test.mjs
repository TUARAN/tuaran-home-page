import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { renderDashboard } from '../lib/render-dashboard.mjs'

const source = name => readFileSync(new URL('../site/' + name, import.meta.url), 'utf8')
const html = renderDashboard(source('index.html'), false)
const nav = html.match(/<nav id="directory-links"[^>]*>([\s\S]*?)<\/nav>/)[1]
const ids = Array.from(nav.matchAll(/href="#([^"]+)"/g), match => match[1])

test('overview directory contains only the two project links in reading order', () => {
  assert.deepEqual(ids, ['chatbot-heading', 'mango-heading'])
  assert.match(html, /class="brand"[^>]*>.*OAS 智能体联调<small>智能消息<\/small>/)
  assert.match(html, /id="visits"/)
  assert.deepEqual([...nav.matchAll(/<a [^>]+>([^<]+)<\/a>/g)].map(m => m[1]), [
    'OAS × Chatbot', 'OAS × 芒果卡',
  ])
  assert.match(html, /<footer>\s*<a href="#iterations"/)
  let previous = -1
  for (const id of ids) {
    const marker = 'id="' + id + '"'
    assert.equal(html.split(marker).length, 2)
    assert.ok(html.indexOf(marker) > previous)
    previous = html.indexOf(marker)
  }
  assert.match(html, /href="\/details"/)
})

test('directory highlights only the visible project, closes on selection and Escape', () => {
  const handlers = {}
  function node() {
    return {
      setAttribute(key, value) { this[key] = value },
      removeAttribute(key) { delete this[key] },
      getAttribute(key) { return this[key] },
      addEventListener(key, fn) { this[key] = fn },
    }
  }
  const links = ids.map(id => ({ ...node(), hash: '#' + id }))
  const current = () => links.filter(link => link['aria-current']).map(link => link.hash)
  const menu = { ...node(), querySelectorAll: () => links }
  const toggle = { ...node(), focus() { this.focused = true } }
  const window = {
    scrollY: 0, innerHeight: 800, location: { hash: '' },
    addEventListener(name, fn) { handlers[name] = fn },
    mountMonitor() {},
  }
  const document = {
    ...node(), documentElement: { scrollHeight: 2600 },
    querySelector: () => menu,
    getElementById: id => id === 'menu-toggle' ? toggle : {
      closest: () => ({
        getBoundingClientRect() {
          const top = 400 + ids.indexOf(id) * 600 - window.scrollY
          return { top, bottom: top + 600 }
        },
      }),
    },
  }
  vm.runInNewContext(source('overview.js'), {
    window, document, AbortSignal, fetch: async () => ({ ok: false }),
    matchMedia: () => ({ ...node(), matches: true }),
    requestAnimationFrame: fn => fn(), ResizeObserver: class { observe() {} },
  })
  handlers.DOMContentLoaded()
  assert.deepEqual(current(), [])
  window.scrollY = 360
  handlers.scroll()
  assert.deepEqual(current(), ['#chatbot-heading'])
  window.scrollY = 950
  window.location.hash = '#mango-heading'
  handlers.hashchange()
  assert.deepEqual(current(), ['#mango-heading'])
  window.scrollY = 1800
  handlers.scroll()
  assert.deepEqual(current(), [])
  toggle.click()
  assert.equal(toggle['aria-expanded'], 'true')
  menu.click({ target: { closest: () => links[1] } })
  assert.equal(toggle['aria-expanded'], 'false')
  toggle.click()
  document.keydown({ key: 'Escape' })
  assert.equal(toggle['aria-expanded'], 'false')
  assert.ok(toggle.focused)
})

test('introduction groups four destinations by project and keeps the service snapshot under Mango', () => {
  assert.match(html, /<h1>OAS 智能体联调介绍<\/h1>/)
  assert.match(html, /本联调平台承载两项联调，分别是 OAS × Chatbot 和 OAS × 芒果卡。/)
  const projects = [...html.matchAll(/<nav aria-label="(OAS × [^"]+)">([\s\S]*?)<\/nav>/g)]
  assert.deepEqual(projects.map(([, name, content]) => [
    name, ...Array.from(content.matchAll(/href="#([^"]+)"/g), m => m[1]),
  ]), [
    ['OAS × Chatbot', 'monitor', 'evaluation'],
    ['OAS × 芒果卡', 'mango-services', 'openclaw-demo'],
  ])
  assert.ok(html.indexOf('id="mango-heading"') > html.indexOf('id="evaluation"'))
  assert.ok(html.indexOf('id="mango-services"') > html.indexOf('id="mango-heading"'))
})

test('芒果卡目录按正文位置更新，兼容反向滚动、嵌套档案、页底和工作区切换', () => {
  const script = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8')
  const ids = ['mango-services', 'mango-auto-test', 'mango-versions', 'mango-requirements',
    'demo-title', 'mango-architecture', 'mango-harness']
  const links = ids.map(id => ({
    hash: '#' + id,
    hasAttribute(key) { return !!this[key] },
    setAttribute(key, value) { this[key] = value },
    removeAttribute(key) { delete this[key] },
  }))
  const events = {}
  const window = { scrollY: 0, innerHeight: 800, addEventListener(k, fn) { events[k] = fn } }
  const pane = { addEventListener(k, fn) { events[k] = fn } }
  const menu = { querySelectorAll: () => links }
  const sections = {}
  for (const [i, id] of [...ids, 'mango-inventory'].entries()) {
    const y = [0, 4200, 1300, 500, 1800, 2300, 3300, 1100][i]
    sections[id] = { id, getBoundingClientRect() {
      const top = y - window.scrollY, height = id === 'mango-versions' ? 150 : 500
      return { top, height, bottom: top + height }
    } }
  }
  vm.runInNewContext(script.slice(script.indexOf('function initMangoScroll'), script.indexOf('function showWorkspace')) + 'initMangoScroll()', {
    window, document: { documentElement: { scrollHeight: 4600 }, getElementById: id => sections[id] },
    $: selector => selector === '#mango-menu' ? menu : selector === '.workspace-bar'
      ? { getBoundingClientRect: () => ({ bottom: 68 }) } : pane,
    requestAnimationFrame: fn => fn(), getComputedStyle: () => ({ scrollPaddingTop: '68px' }),
  })
  const check = (y, id) => {
    window.scrollY = y
    events.scroll()
    assert.deepEqual(links.filter(link => link['aria-current']).map(link => link.hash), ['#' + id])
  }
  check(0, 'mango-services')
  check(3250, 'mango-harness')
  check(2700, 'mango-architecture')
  check(1200, 'mango-versions')
  check(1450, 'mango-requirements')
  check(3800, 'mango-auto-test')
  pane.hidden = true
  check(0, 'mango-auto-test')
})
