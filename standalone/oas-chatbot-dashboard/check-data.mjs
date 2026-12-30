import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const root = path.dirname(new URL(import.meta.url).pathname)
const dataSource = fs.readFileSync(path.join(root, 'public/data.js'), 'utf8')
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8')
const headers = fs.readFileSync(path.join(root, 'public/_headers'), 'utf8')
const robots = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf8')

const context = { window: {} }
vm.createContext(context)
vm.runInContext(dataSource, context)
const data = context.window.OAS_DASHBOARD_DATA

assert.ok(data && data.meta, 'missing dashboard data')
assert.equal(data.meta.updatedAt, data.timeline.at(-1).date)
const sections = data.chapters.find(c => c.id === 'chapter-8').sections
for (const [date, id] of [['2026-12-18', 'meeting-1218'], ['2026-12-21', 'retest-1221'], ['2026-12-22', 'retest-1222'], ['2026-12-23', 'retest-1223'], ['2026-12-25', 'retest-1225']]) {
  assert.ok(data.timeline.some(item => item.date === date))
  assert.ok(sections.some(section => section.id === id))
  assert.ok(html.includes('href="#' + id + '"'))
}
assert.equal(sections.find(section => section.id === 'meeting-1218').bullets.length, 4)
assert.ok(!data.versions.some(item => item.date === '2026-12-18'))
assert.equal(data.tests.filter(item => item.group.startsWith('12 月 21 日')).length, 4)
assert.equal(data.services.find(item => item.id === 'gateway').status, 'passed')
assert.equal(data.versions.find(item => item.status === 'current').version, '1.0.10')
assert.equal(data.timeline.at(-1).date, '2026-12-25')
assert.equal(data.services.find(item => item.id === 'llm').status, 'passed')
assert.equal(data.checklist.length, 10)
assert.equal(data.chapters.length, 9)
assert.equal(data.risks.length, 2)
assert.equal(data.services.length, 8)
assert.ok(data.timeline.length >= 6)

const allowedStatuses = new Set(Object.keys(data.statusMeta))
const allowedPriorities = new Set(['P0', 'P1', 'P2'])
const ids = new Set()
for (const item of data.checklist) {
  assert.ok(!ids.has(item.id), `duplicate id ${item.id}`)
  ids.add(item.id)
  assert.ok(allowedStatuses.has(item.status), `bad status ${item.status}`)
  assert.ok(allowedPriorities.has(item.priority), `bad priority ${item.priority}`)
  assert.ok(item.title && item.summary && item.nextAction && item.evidence.length > 0)
}
for (const chapter of data.chapters) {
  assert.ok(!ids.has(chapter.id), `duplicate id ${chapter.id}`)
  ids.add(chapter.id)
  assert.ok(chapter.title && chapter.sections.length > 0)
}
for (const test of data.tests) {
  assert.ok(allowedStatuses.has(test.result), `bad test result ${test.result}`)
}

const serialized = JSON.stringify(data)
const sensitivePatterns = [
  /mb_[a-zA-Z0-9]{8,}/,
  /2132\d{10,}/,
  /oasrt-[a-z0-9]{8,}/,
  /oas-[a-z0-9]{8,}/,
  /vctest\.cmccsign/,
  /oasrt-789p2j67as/,
  /oas-jipnro3e/,
]
for (const pattern of sensitivePatterns) {
  assert.ok(!pattern.test(serialized), `sensitive pattern found: ${pattern}`)
}

assert.match(html, /name="robots" content="noindex, nofollow, noarchive"/)
assert.match(headers, /X-Robots-Tag: noindex, nofollow, noarchive/)
assert.match(robots, /Disallow: \//)

console.log('oas-chatbot-dashboard data check passed', {
  checklist: data.checklist.length,
  chapters: data.chapters.length,
  timeline: data.timeline.length,
})

// Follow the links into the collapsed chapter using the real rendering code.
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8')
const views = [...html.matchAll(/data-view="([^"]+)"/g)].map(match => match[1])
assert.deepEqual(views, ['monitor', 'openclaw-demo', 'evaluation', 'overview', 'versions', 'iterations'])
// Section shortcuts belong to the document, outside the two-level header.
const header = html.match(/<header class="workspace-bar">([\s\S]*?)<\/header>/)[1]
assert.equal(header.match(/class="workspace-nav"/g)?.length, 1)
assert.equal(header.match(/class="project-menu"/g)?.length, 2)
assert.doesNotMatch(header, /section-links|#risks|#chapters/)
const shortcuts = new Map()
for (const match of html.matchAll(/<div data-view="(overview|versions)">([\s\S]*?)<nav class="section-links"[^>]*>([\s\S]*?)<\/nav>/g)) {
  assert.match(match[2], /<h2[^>]*>/)
  for (const [, target] of match[3].matchAll(/href="#([^"]+)"/g)) {
    assert.ok(html.includes('id="' + target + '"'))
    shortcuts.set(target, match[1])
  }
}
assert.deepEqual([...shortcuts.keys()], ['risks', 'checklist', 'topology', 'tests', 'chapters'])
for (const id of ['meeting-1218', 'retest-1221', 'retest-1222', 'retest-1223', 'retest-1225']) {
  const panes = views.map(view => ({ dataset: { view } }))
  const navLinks = className => [...html.matchAll(/<nav class="([^"]+)"[^>]*>([\s\S]*?)<\/nav>/g)]
    .filter(match => match[1].split(' ').includes(className))
    .flatMap(match => [...match[2].matchAll(/href="(#[^"]+)">([^<]+)/g)])
    .map(([, hash, textContent]) => ({
      hash, textContent,
      setAttribute(key, value) { this[key] = value },
      removeAttribute(key) { delete this[key] },
    }))
  const links = navLinks('workspace-nav')
  const menu = navLinks('project-menu')
  assert.deepEqual(links.map(link => link.textContent), ['Chatbot 智能体', '芒果卡智能体'])
  assert.deepEqual(menu.filter(link => link.textContent === '镜像档案').map(link => link.hash), ['#versions', '#mango-versions'])
  const location = { hash: '#' + id }
  const handlers = {}
  const nodes = {}
  const chapter = { open: false }
  let scrolled = false
  const document = {
    addEventListener(name, handler) { handlers[name] = handler },
    querySelector: key => nodes[key] ??= {
      querySelectorAll: () => key === '#mango-menu' ? menu.filter(link => link.hash.startsWith('#mango-') || link.hash === '#demo-title') : [],
      addEventListener(name, handler) { this[name] = handler },
      scrollIntoView() {},
      getAttribute(name) { return this[name] },
      setAttribute(name, value) { this[name] = value },
      focus() { this.focused = true },
    },
    querySelectorAll: selector => {
      if (selector === '[data-view]') return panes
      if (selector === '.workspace-nav a') return links
      if (selector === '.project-menu a') return menu
      return []
    },
    getElementById(key) {
      if (!key) return null
      if (key === id) assert.ok(nodes['#chapter-list'].innerHTML.includes('id="' + key + '"'))
      const group = shortcuts.get(key) ?? (key === id ? 'versions' : key.startsWith('mango-') || key === 'message-access' ? 'openclaw-demo' : key)
      return {
        id: key,
        closest(selector) {
          if (selector === 'details') return key === id || key === 'mango-versions' ? chapter : null
          if (selector.startsWith('#mango-')) return key.startsWith('mango-') ? this : null
          return panes[views.indexOf(group)]
        },
        scrollIntoView() { scrolled = true },
      }
    },
  }
  const requests = []
  const fetch = async (url, options) => {
    requests.push([url, options.method])
    return { ok: true, json: async () => ({ pv: 5, uv: 2 }) }
  }
  const charts = new Map()
  const echarts = { init: node => ({ resize() {}, setOption: option => charts.set(node, option) }) }
  vm.runInNewContext(app, { document, fetch, Event, requestAnimationFrame() {}, window: {
    echarts,
    OAS_DASHBOARD_DATA: data, location,
    addEventListener(name, handler) { handlers[name] = handler },
    dispatchEvent(event) { handlers[event.type]() },
  } })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(requests, [['/api/visit', 'POST']])
  assert.match(nodes['#daily-visits'].textContent, /（PV）5 .*（UV）2/)
  assert.equal(nodes['#daily-visits'].hidden, false)
  const toggle = nodes['#directory-toggle']
  assert.equal(toggle['aria-expanded'], 'false')
  toggle.click()
  assert.equal(toggle['aria-expanded'], 'true')
  handlers.keydown({ key: 'Escape' })
  assert.equal(toggle['aria-expanded'], 'false')
  assert.ok(toggle.focused)
  assert.ok(chapter.open && scrolled)
  chapter.open = false
  handlers.click({ target: { closest: () => ({ hash: location.hash }) }, preventDefault() {} })
  assert.ok(chapter.open)
  for (const [hash, active] of [[location.hash, 'versions'], ...Array.from(shortcuts, ([key, view]) => ['#' + key, view]), ['#message-access', 'openclaw-demo'],
    ['#mango-requirements', 'openclaw-demo'], ['#mango-versions', 'openclaw-demo'], ['#mango-inventory', 'openclaw-demo'], ['#mango-architecture', 'openclaw-demo'], ['#mango-harness', 'openclaw-demo'], ['#mango-auto-test', 'openclaw-demo'],
    ['#openclaw-demo', 'openclaw-demo'], ['#iterations', 'iterations'], ['#evaluation', 'evaluation'], ['#overview', 'overview'], ['', 'monitor']]) {
    toggle.click()
    location.hash = hash
    handlers.hashchange()
    assert.equal(toggle['aria-expanded'], 'false')
    assert.equal(nodes['#project-directory'].hidden, active === 'iterations')
    assert.equal(toggle.hidden, active === 'iterations')
    assert.deepEqual(panes.filter(pane => !pane.hidden).map(pane => pane.dataset.view), [active])
    const mango = active === 'openclaw-demo'
    const log = active === 'iterations'
    assert.deepEqual(links.filter(link => link['aria-current']).map(link => link.hash), log ? [] : [mango ? '#openclaw-demo' : '#monitor'])
    assert.equal(nodes['#chatbot-menu'].hidden, mango || log)
    assert.equal(nodes['#mango-menu'].hidden, !mango)
    const selected = menu.filter(link => link['aria-current']).map(link => link.hash)
    const mangoHash = hash === '#mango-inventory' ? '#mango-requirements' : hash === '#message-access' ? '#demo-title' : hash === '#openclaw-demo' ? '#mango-services' : hash
    assert.deepEqual(selected, log ? [] : [mango ? mangoHash : '#' + active])
    if (hash === '#mango-architecture') assert.match(document.title, /架构现状 · 芒果卡智能体/)
    if (hash === '#mango-harness') assert.match(document.title, /Harness 现状 · 芒果卡智能体/)
    if (hash === '#mango-versions') {
      assert.ok(chapter.open)
      assert.match(document.title, /镜像档案 · 芒果卡智能体/)
    }
    chapter.open = false
    assert.equal(nodes['.query-bar'].hidden, !['monitor', 'evaluation'].includes(active))
    assert.equal(nodes['#back-top'].href, '#' + active)
  }
  const chart = charts.get(nodes['#timeline-chart'])
  const dates = chart.xAxis.data
  assert.equal(new Set(dates).size, dates.length)
  assert.equal(dates.at(-1), '12-25')
  assert.equal(chart.series[0].data[dates.indexOf('12-22')], 2)
  assert.match(chart.tooltip.formatter([{ dataIndex: dates.indexOf('12-22') }]), /1\.0\.9.*1\.0\.10/)
  assert.match(nodes['#timeline-list'].innerHTML, /接入端架构会议/)
  assert.match(nodes['#timeline-list'].innerHTML, /12-23[\s\S]*UAT 1\.0\.10/)
  assert.match(nodes['#version-list'].innerHTML, /version-card current[\s\S]*1\.0\.10/)
  assert.match(nodes['#test-groups'].innerHTML, /12 月 25 日｜正式环境[\s\S]*业务联调[\s\S]*阻塞/)
  assert.match(nodes['#test-groups'].innerHTML, /12 月 23 日｜正式入口/)
  assert.match(nodes['#chapter-list'].innerHTML, /300 路并发/)
  assert.match(nodes['#test-groups'].innerHTML, /自定义与事实记忆覆盖/)
}
