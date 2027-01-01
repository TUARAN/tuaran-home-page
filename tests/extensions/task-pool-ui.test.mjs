import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const dir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = file => readFileSync(new URL(file, dir), 'utf8')
const now = Date.parse('2027-01-01T00:00:00Z')
const tree = node => [node, ...node.children.flatMap(tree)]
const text = node => tree(node).map(node => node.textContent).filter(Boolean).join(' ')

function fixture(platform = 'x') {
  function createElement(tag) {
    return {
      tag, dataset: {}, classList: { add() {}, toggle() {} }, children: [], value: '',
      setAttribute(name, value) { this[name] = value },
      addEventListener() {},
      append(...items) { this.children.push(...items) },
      replaceChildren(...items) { this.children = items }
    }
  }
  const state = { now, calls: [], response: { ok: true, pool: { cards: [], generatedAt: now } } }
  const document = { createElement }
  const chrome = { runtime: { sendMessage(message) { state.calls.push(message.type); return state.response } } }
  const ctx = vm.createContext({ document, chrome, state })
  vm.runInContext('Date.now = () => state.now', ctx)
  vm.runInContext(read('actionTaxonomy.js'), ctx)
  vm.runInContext(read('taskPool.js'), ctx)
  vm.runInContext(read('platformBoard.js'), ctx)
  const board = ctx.PlatformBoard.create({ platform, metrics: [['count', '次数']] })
  const pool = board.element.children.find(node => node.className === 'ia-pool')
  const open = () => { pool.open = true; return pool.ontoggle() }
  const update = () => board.update({}, 'alice')
  const list = pool?.children.find(node => node.className === 'ia-pool-list')
  const reload = pool && tree(pool).find(node => node.tag === 'button')
  return { state, document, pool, open, update, list, reload, taskCards: ctx.PlatformBoard.taskCards, buildPool: ctx.XrcTaskPool.buildPool }
}

function card(platform, account, action, fields = {}) {
  const label = fields.label || platform + '-' + action
  return { key: [platform, account, label].join(':'), platform, account, action, label,
    priority: 5, score: 8, enabled: true, eligibleReason: '', ...fields }
}

test('只有四个平台的看板提供统一任务池，收起、隐藏或刷新中均不重复读后台', async () => {
  for (const [platform, file] of Object.entries({ x: 'content.js', juejin: 'juejin/content.js', csdn: 'csdn/content.js', xhs: 'xhs/studio.js' })) {
    assert.match(read(file), new RegExp('PlatformBoard\\.create\\(\\{\\s*platform: "' + platform + '"'))
    assert.ok(fixture(platform).pool)
  }
  for (const other of ['github', 'zhihu', 'toutiao', 'toString', '']) assert.equal(fixture(other).pool, undefined)
  const { state, document, pool, open, update, list, reload } = fixture()
  update()
  document.hidden = true
  await open()
  document.hidden = false
  pool.checkVisibility = () => false
  update()
  assert.deepEqual(state.calls, [])
  pool.checkVisibility = () => true
  const pending = reload.onclick()
  update()
  await pending
  assert.equal(list.hidden, true)
  assert.match(text(pool), /暂无任务/)
  update()
  assert.deepEqual(state.calls, ['xrc-task-pool-snapshot'])
  state.now += 16000
  update()
  assert.equal(state.calls.length, 2)
  pool.open = false
  await pool.ontoggle()
  assert.equal(state.calls.length, 2)
})

test('任务池显示状态、额度、冷却与最近选择，组合筛选区分同名账号，不提供执行操作', async () => {
  const { state, pool, list, open, reload } = fixture('csdn')
  const x = card('x', 'alice', '对话', { label: '回复私信', quota: '2/10', active: true, eligibleReason: '正在执行' })
  const waiting = card('juejin', 'alice', '对话', { eligibleReason: '冷却中', nextAt: now + 1800000,
    lastRunAt: now - 60000, lastResult: '提交成功', reason: '等待下一轮' })
  const paused = card('xhs', '', '创作', { paused: true, eligibleReason: '排班已暂停' })
  state.response.pool.cards = [paused, waiting, card('csdn', 'writer', '表态'), x, card('x', 'alice', '传播'),
    card('github', 'secret', '创作'), card('constructor', 'secret', '未知')]
  state.response.pool.decision = { key: x.key, at: now, source: 'harness', label: x.label }
  await open()
  assert.doesNotMatch(text(pool), /secret|github|未知/)
  assert.match(text(pool), /共 5 项 · 可执行 2 · 占用中 1/)
  assert.match(text(pool), /最近调度 .* Harness .* 回复私信/)
  assert.deepEqual(list.children.map(node => node.dataset.state), ['active', 'ready', 'ready', 'waiting', 'waiting'])
  assert.match(text(list.children[0]), /回复私信 .*执行中.*优先级 5 · 动态分 8 · 额度 2\/10/)
  assert.match(text(list), /冷却中 .*冷却至 01-01 08:30 等待下一轮 最近 01-01 07:59 提交成功/)
  assert.match(text(list), /排班已暂停 小红书 · 未识别账号/)
  assert.deepEqual(tree(pool).filter(node => ['input', 'button'].includes(node.tag)), [reload])

  const [platform, account, action] = tree(pool).filter(node => node.tag === 'select')
  account.value = account.children.find(node => node.textContent === 'X · alice').value
  account.onchange()
  assert.equal(list.children.length, 2)
  action.value = '对话'
  action.onchange()
  assert.equal(list.children.length, 1)
  assert.match(text(list), /回复私信/)
  const row = list.children[0], option = account.children[1]
  state.response.pool.generatedAt += 15000
  await reload.onclick()
  assert.equal(list.children[0], row)
  assert.equal(account.children[1], option)
  platform.value = 'juejin'
  platform.onchange()
  assert.equal(account.value, '')
  assert.equal(list.children.length, 1)
  assert.match(text(list), /掘金 · alice/)
  assert.doesNotMatch(text(pool), /回复私信|Harness/)
  action.value = '传播'
  action.onchange()
  assert.match(text(pool), /没有符合筛选条件/)
  assert.equal(state.calls.length, 2)
})

test('按后台归一化结果展示动态分和执行位占用，切换账号时不显示旧调度', async () => {
  const { state, pool, list, open, reload, buildPool } = fixture('xhs')
  const sources = [
    { platform: 'x', account: 'alice', persona: { goal: '优先处理私信，内部备注不公开' }, tasks: [{ id: 'reply-dm', enabled: false, label: '回复私信', priority: 8, lastRunAt: now - 3600000 }] },
    { platform: 'xhs', account: 'alice', tasks: [{ id: 'poster', label: '笔记发布', active: true, lastResult: 'published' }] }
  ]
  const decision = { key: 'xhs:alice:poster', label: '笔记发布', source: 'fallback', at: now }
  state.response.pool = { ...buildPool(sources, { now }), decision }
  await open()
  assert.match(text(pool), /可执行 0 · 占用中 1/)
  assert.match(text(pool), /规则回退 · 小红书 · alice · 笔记发布/)
  assert.match(text(list), /笔记发布 创作 执行中 .*最近 已发布/)
  assert.match(text(list), /回复私信 对话 其他平台正在执行 .*优先级 8 · 动态分 14/)
  assert.match(text(list), /人设策略 · 私信优先 · 账号目标 · 私信 \+4/)
  assert.doesNotMatch(text(pool), /内部备注|勾选|未参与排班/)
  sources[1].tasks[0].phase = 'starting'
  state.response.pool = buildPool(sources, { now: now + 10000 })
  await reload.onclick()
  assert.match(text(list), /笔记发布 创作 等待页面启动/)
  assert.match(text(pool), /可执行 0 · 占用中 1/)
  sources[1].account = 'bob'
  sources[1].tasks = [{ id: 'poster', label: '笔记发布', accountMatched: false }]
  state.response.pool = { ...buildPool(sources, { now: now + 20000 }), decision }
  await reload.onclick()
  assert.match(text(pool), /可执行 1 · 占用中 0/)
  assert.match(text(list), /账号不匹配 小红书 · bob/)
  assert.doesNotMatch(text(pool), /小红书 · alice|规则回退|最近调度/)
})

test('读取失败可重试，刷新失败明确标记旧数据', async () => {
  const { state, pool, list, open, reload } = fixture()
  state.response = { ok: false }
  await open()
  assert.match(text(pool), /任务池读取失败/)
  assert.equal(reload.disabled, false)
  state.response = { ok: true, pool: { cards: [card('x', 'alice', '对话')], generatedAt: now } }
  await reload.onclick()
  assert.match(text(list), /可执行/)
  state.response = Promise.reject(new Error('offline'))
  await reload.onclick()
  assert.match(text(pool), /更新失败，仍显示 01-01 08:00 的记录/)
  assert.match(text(list), /可执行/)
})

test('统一排班只显示一个平台总开关，忽略旧勾选，保留频率、单次执行与核对', async () => {
  const { taskCards, document } = fixture('juejin')
  const list = document.createElement('div')
  const tasks = [{ id: 'a', label: '发布', hasPace: true }, { id: 'b', label: '签到' }]
  const calls = []
  let pending = true
  const render = scheduleEnabled => taskCards(list, tasks, { a: false, b: true }, task => ({
    status: '候选', pace: 'slow', runDisabled: task.id === 'a' && pending,
    onRun: () => calls.push(task.id),
    onPace: value => calls.push(value),
    onReview: task.id === 'a' && pending ? () => calls.push('review') : null
  }), {
    scheduleEnabled,
    async onSchedule(value) { calls.push(value); await Promise.resolve(); render(value) }
  })
  render(false)
  const [header, first, second] = list.children
  assert.equal(first.dataset.taskCard, 'a')
  assert.equal(second.dataset.taskCard, 'b')
  assert.doesNotMatch(text(list), /加入排班|已排班|未排班/)
  assert.equal(tree(list).some(node => node.tag === 'input'), false)
  const toggle = header.children[1]
  assert.equal(toggle.textContent, '启动排班')
  const details = first.children[0]
  details.open = true
  const [run, review] = tree(details).filter(node => node.tag === 'button')
  assert.equal(run.disabled, true)
  assert.equal(review.hidden, false)
  review.onclick()
  pending = false
  render(false)
  assert.equal(review.hidden, true)
  assert.equal(run.disabled, false)
  run.onclick()
  const select = tree(details).find(node => node.tag === 'select')
  select.value = 'fast'
  select.onchange()
  await Promise.all([toggle.onclick(), toggle.onclick()])
  assert.equal(toggle.textContent, '暂停排班')
  assert.equal(list.children[1].children[0], details)
  assert.equal(details.open, true)
  await toggle.onclick()
  assert.deepEqual(calls, ['review', 'a', 'fast', true, false])
  taskCards(list, tasks, {}, () => ({}), {
    scheduleEnabled: false,
    async onSchedule() { throw Error('无法连接扩展后台') }
  })
  await toggle.onclick()
  assert.equal(toggle.disabled, false)
  assert.equal(toggle.textContent, '启动排班')
  assert.match(text(header), /无法连接扩展后台/)
})
