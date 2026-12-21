import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const script = readFileSync(new URL('../public/monitor.js', import.meta.url), 'utf8')
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
function render(rows) {
  const nodes = {}
  const document = {
    getElementById(id) {
      assert.ok(html.includes('id="' + id + '"'))
      return (nodes[id] ||= {
        value: id === 'hours' ? '24' : '',
        innerHTML: '',
        add() {},
        replaceChildren(...options) {
          this.options = options
          this.value = options[0]?.value || ''
        },
      })
    },
  }
  const scope = {
    document,
    window: { addEventListener() {} },
    AbortController,
    setInterval() {},
    Option: class {
      constructor(label, value) {
        this.value = String(value)
        this.label = label
      }
    },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    fetch: async () => ({ ok: true, json: async () => rows }),
  }
  vm.runInNewContext(script, scope)
  return nodes
}

test('empty, incomplete and same-hour runs remain distinct', async () => {
  const now = Date.now()
  const empty = render([])
  const ui = render([
    { started: now, finished: null, report: {} },
    {
      started: now - 1,
      source: 'local',
      finished: now,
      report: { image: { status: 'ok', ms: 145 }, model: { status: 'fail', code: 'auth', ms: 315 } },
    },
  ])
  await new Promise((resolve) => setImmediate(resolve))
  assert.match(empty.coverage.textContent, /12 个时段/)
  assert.match(empty.freshness.textContent, /暂无/)
  assert.match(ui.freshness.textContent, /正在执行/)
  assert.equal(ui.round.options.length, 2)
  assert.match(ui.round.options[1].label, /本地首测/)
  ui.round.value = String(now - 1)
  ui.round.onchange()
  assert.match(ui.matrix.innerHTML, /上游鉴权失败/)
  assert.match(ui.matrix.innerHTML, /145 ms/)
  assert.equal((ui.matrix.innerHTML.match(/class="probe"/g) || []).length, 15)
})

test('environment switch clears UAT results and changes the metric list', async () => {
  const ui = render([{ started: Date.now(), report: { model: { status: 'fail', code: 'auth' } } }])
  await new Promise((resolve) => setImmediate(resolve))
  ui.environment.value = 'production'
  const loading = ui.environment.onchange()
  assert.doesNotMatch(ui.matrix.innerHTML, /上游鉴权失败/)
  await loading
  assert.equal(ui.metric.value, 'portal')
  assert.equal(ui.metric.options.length, 3)
  assert.match(ui.scope.textContent, /业务能力未测/)
  assert.match(ui.matrix.innerHTML, /平台首页/)
  ui.environment.value = 'uat'
  await ui.environment.onchange()
  assert.equal(ui.metric.value, 'model')
})
