import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function render(rows, open = false) {
  const script =
    readFileSync(new URL('../site/panel.js', import.meta.url), 'utf8') +
    '\n' +
    readFileSync(new URL(open ? '../site/overview.js' : '../public/monitor.js', import.meta.url), 'utf8')
  const html = readFileSync(
    new URL(open ? '../site/index.html' : '../public/index.html', import.meta.url),
    'utf8',
  )

  const nodes = {}
  const document = {
    createElement: () => ({}),
    getElementById(id) {
      assert.ok(id === 'eval-samples' || id === 'production-review' || html.includes('id="' + id + '"'))
      return (nodes[id] ||= {
        value: id === 'hours' ? html.match(/<option value="(\d+)" selected>7 天/)[1] : '',
        innerHTML: '',
        add() {},
        replaceChildren(...options) {
          if (id === 'freshness') {
            this.children = options
            this.textContent = options.map((part) => part.textContent).join(' ')
            return
          }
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
    AbortSignal,
    setInterval() {},
    Option: class {
      constructor(label, value) {
        this.value = String(value)
        this.label = label
      }
    },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    fetch: async (url) => ({
      ok: true,
      json: async () => {
        if (url === '/api/visit') return { pv: 20, uv: 5 }
        if (url.includes('environment=production')) {
          return [{ started: Date.now(), report: { portal: { status: 'ok' } } }]
        }
        return rows
      },
    }),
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
  assert.match(empty.coverage.textContent, /84 个时段/)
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
  assert.equal(ui.metric.value, 'clawReady')
  assert.equal(ui.metric.options.length, 23)
  assert.equal(ui['production-review'].hidden, false)
  assert.match(ui.scope.textContent, /共用指标待接入/)
  assert.match(ui.matrix.innerHTML, /平台首页/)
  assert.match(ui.matrix.innerHTML, /该轮未接入正式 Chatbot/)
  assert.match(ui.matrix.innerHTML, /芒果卡回调验签/)
  assert.doesNotMatch(ui.matrix.innerHTML, /上游鉴权失败/)
  ui.environment.value = 'uat'
  await ui.environment.onchange()
  assert.equal(ui.metric.value, 'model')
  assert.equal(ui["production-review"].hidden, true)
})

test('anonymous panel shows status strips and environment controls without diagnostic text', async () => {
  const ui = render(
    [{ started: Date.now(), report: { model: { status: 'fail', code: 'auth', ms: 300 } } }],
    true,
  )
  await new Promise((resolve) => setImmediate(resolve))
  assert.match(ui.visits.textContent, /PV.*20.*UV.*5/)
  assert.equal((ui.matrix.innerHTML.match(/class="probe"/g) || []).length, 14)
  assert.match(ui.matrix.innerHTML, /请登录查看详情/)
  assert.doesNotMatch(ui.matrix.innerHTML, /上游鉴权|401|GLM|Mac|MCP/)
  assert.match(ui.timing.textContent, /300 ms/)
  assert.equal(ui['production-review'].hidden, true)
  ui.environment.value = 'production'
  await ui.environment.onchange()
  assert.equal(ui.metric.options.length, 22)
  assert.equal(ui['production-review'].hidden, false)
  assert.match(ui.matrix.innerHTML, /平台首页/)
  assert.match(ui.matrix.innerHTML, /该轮未接入正式 Chatbot/)
  assert.match(ui.matrix.innerHTML, /芒果卡回调验签/)
  assert.doesNotMatch(ui.matrix.innerHTML, /上游鉴权失败/)
})

test('evaluation totals separate duplicate, failed and untested rounds without leaking between environments', async () => {
  const now = Date.now()
  const ui = render(
    [
      { started: now, report: { project: { status: 'ok' } } },
      { started: now - 1, report: { project: { status: 'partial' } } },
      { started: now - 2, report: {} },
    ],
    true,
  )
  await new Promise((resolve) => setImmediate(resolve))
  assert.match(ui['eval-samples'].innerHTML, /1 \/ 2<\/strong><span>未测 1 轮/)
  assert.match(ui['eval-samples'].innerHTML, /未测<\/strong>/)
  ui.environment.value = 'production'
  await ui.environment.onchange()
  assert.match(ui['eval-samples'].innerHTML, /正式环境/)
  assert.match(ui['eval-samples'].innerHTML, /项目记忆.*未测/)
})

test('latest run highlights only changed results on both dashboards', async () => {
  for (const open of [true, false]) {
    const started = Date.now() - 60000
    const rows = [{ started, finished: started + 32100, report: {} }]
    const ui = render(rows, open)
    await new Promise((resolve) => setImmediate(resolve))
    const box = ui.freshness
    assert.match(box.textContent, /最近启动 \d\d-\d\d \d\d:\d\d .*全程 32.1 s/)
    assert.match(box.textContent, open ? /自动巡检/ : /Mac 本地/)
    const first = box.children
    await ui.reload.onclick()
    assert.equal(box.children, first)
    rows.unshift({ started: Date.now(), finished: null, report: {} })
    await ui.reload.onclick()
    assert.notEqual(box.children, first)
    assert.match(box.textContent, /正在执行/)
    rows[0].finished = rows[0].started + 1500
    await ui.reload.onclick()
    assert.match(box.textContent, /全程 1.5 s/)
    rows.splice(0, rows.length, { started: started - 9000000, finished: started - 8900000, report: {} })
    await ui.reload.onclick()
    assert.equal(box.className, 'warn')
    assert.match(box.textContent, /尚无近期完整记录/)
  }
})

test('both views default to a complete week and support shorter and longer ranges', async () => {
  for (const open of [true, false]) {
    const ui = render([], open)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(ui.hours.value, '168')
    for (const hours of ['168', '24', '720']) {
      if (hours !== '168') {
        ui.hours.value = hours
        await ui.hours.onchange()
      }
      const strip = ui.matrix.innerHTML.match(/class="strip"[^>]*>(.*?)<\/div>/)[1]
      assert.equal((strip.match(/<i /g) || []).length, Number(hours) / 2)
    }
  }
})
