import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const dir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = file => readFileSync(new URL(file, dir), 'utf8')
const now = Date.parse('2027-01-01T00:00:00Z')
const tree = node => [node, ...node.children.flatMap(tree)]
const text = node => node.hidden ? '' : [node.textContent, ...node.children.map(text)].filter(Boolean).join(' ')
const rows = list => tree(list).filter(node => node.className === 'ia-pool-card')
const category = (list, id) => list.children.find(node => node.dataset.category === id)
const choose = (pool, group, name) => {
  const choices = tree(pool).find(node => node['aria-label'] === group)
  const target = choices.children.find(node => node.children[0].textContent === name)
  assert.ok(!target.hidden)
  target.onclick()
  assert.equal(target['aria-pressed'], 'true')
}
const families = list => tree(list).filter(node => node.className === 'ia-pool-family' && !node.hidden)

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
  const open = async () => { update(); await Promise.resolve() }
  const update = () => board.update({}, 'alice')
  const list = pool?.children.find(node => node.className === 'ia-pool-list')
  const reload = pool && tree(pool).find(node => node.tag === 'button')
  return { state, document, board, pool, open, update, list, reload, taskCards: ctx.PlatformBoard.taskCards, buildPool: ctx.XrcTaskPool.buildPool }
}

function card(platform, account, taskId, fields = {}) {
  const label = fields.label || platform + '-' + taskId
  return { key: [platform, account, taskId].join(':'), platform, account, taskId, label,
    priority: 5, score: 8, enabled: true, eligibleReason: '', ...fields }
}

test('六个平台数据优先，任务池常驻，隐藏或刷新中均不重复读后台', async () => {
  for (const [platform, file] of Object.entries({ x: 'content.js', juejin: 'juejin/content.js', csdn: 'csdn/content.js', xhs: 'xhs/studio.js' })) {
    assert.match(read(file), new RegExp('PlatformBoard\\.create\\(\\{\\s*platform: "' + platform + '"'))
    const { board, pool, update, state } = fixture(platform)
    assert.equal(board.element.children[0].children[0].textContent, '数据')
    assert.equal(board.element.children.at(-1), pool)
    assert.equal(tree(board.element).some(node => ['details', 'summary'].includes(node.tag)), false)
    update()
    update()
    assert.deepEqual(state.calls, ['xrc-task-pool-snapshot'])
  }
  assert.match(read('feedPlatformContent.js'), /PlatformBoard\.create\(\{ platform: core\.PLATFORM/)
  for (const platform of ['zhihu', 'toutiao']) {
    const { board, pool, update, state } = fixture(platform)
    assert.equal(board.element.children.at(-1), pool)
    update()
    update()
    assert.deepEqual(state.calls, ['xrc-task-pool-snapshot'])
  }
  for (const other of ['github', 'toString', '']) assert.equal(fixture(other).pool, undefined)
  const { state, document, pool, open, update, list, reload } = fixture()
  document.hidden = true
  update()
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
})

test('按七类原始顺序展示，同类任务合并跨平台策略，感知和维护分开计数', async () => {
  const { state, pool, list, open, reload, buildPool } = fixture()
  state.response.pool = buildPool([
    { platform: 'juejin', account: 'alice', tasks: [
      { id: 'checkin', label: '签到补签' }, { id: 'pinComment', label: '沸点评论' },
      { id: 'articleLike', label: '文章点赞', quota: '4/10', frequency: '间隔至少 10 分钟' }, { id: 'pinLike', label: '沸点点赞' }
    ] },
    { platform: 'xhs', account: 'writer', tasks: [{ id: 'comment', label: '笔记评论' }, { id: 'private' }] },
    { platform: 'csdn', account: 'writer', tasks: [{ id: 'article-like', label: '点赞文章' }, { id: 'follow' }] },
    { platform: 'x', account: 'bob', tasks: [
      { id: 'likes-posts', label: '点赞帖子', priority: 10 }, { id: 'timeline', label: '评论首页' },
      { id: 'poster' }, { id: 'community-share' }
    ] }
  ], { now })
  await open()
  assert.equal(list.tabIndex, 0)
  assert.equal(list.role, 'region')
  const seven = list.children.filter(node => node.className === 'ia-pool-category')
  assert.deepEqual(seven.map(node => node.children[0].textContent),
    ['感知', '表态', '对话', '传播', '连接', '创作', '收束'])
  assert.equal(seven[0].hidden, true)
  assert.equal(rows(seven[0]).length, 0)
  assert.equal(seven.flatMap(rows).length, 11)
  assert.match(text(pool), /互动 11 项 · 账号维护 1 项/)
  const maintenance = category(list, 'maintain')
  assert.match(text(maintenance), /账号维护.*签到补签/)
  assert.equal(rows(maintenance).length, 1)
  const [likes] = families(seven[1])
  assert.equal(families(seven[1]).length, 1)
  assert.match(text(likes), /点赞 · 4 项策略/)
  assert.match(text(likes), /文章点赞 · 频率 间隔至少 10 分钟 · 额度 4\/10/)
  const link = tree(likes).find(node => node.tag === 'a')
  assert.equal(link.href, 'https://x.2aran.com/theory?task=likes#likes')
  assert.equal(link.rel, 'noopener noreferrer')
  assert.match(link['aria-label'], /点赞.*新标签页/)
  assert.deepEqual(rows(likes).map(node => node.children[0].children[0].textContent),
    ['X · bob', '掘金 · alice', '掘金 · alice', 'CSDN · writer'])
  const [comments] = families(seven[2])
  assert.equal(families(seven[2]).length, 1)
  assert.match(text(comments), /评论.*3 项策略.*沸点评论.*笔记评论.*评论首页/)
  const heading = seven[1].children[0]
  assert.equal(heading.tag, 'strong')
  state.response.pool.cards.find(card => card.taskId === 'articleLike').quota = '5/10'
  await reload.onclick()
  assert.equal(category(list, 'express').children[0], heading)
  assert.equal(tree(likes).find(node => node.tag === 'a'), link)
  assert.match(text(seven[1]), /额度 5\/10/)
  choose(pool, '按动作筛选', '感知')
  assert.match(text(seven[0]), /读帖.*选择互动对象/)
  assert.match(text(pool), /感知不单独排班/)
  assert.equal(rows(list).length, 0)
  assert.equal(list.hidden, false)
  assert.equal(state.calls.length, 2)
})

test('维护和未登记任务不会按快照动作文本误归到七类互动', async () => {
  const { state, pool, list, open } = fixture()
  state.response.pool.cards = [
    card('juejin', 'alice', 'checkin', { action: '表态', label: '签到补签' }),
    card('x', 'alice', 'unregistered', { action: '对话', label: '待归类任务' })
  ]
  await open()
  assert.match(text(pool), /账号维护 1 项 · 未分类 1 项/)
  assert.equal(rows(category(list, 'talk')).length + rows(category(list, 'express')).length, 0)
  assert.match(text(category(list, 'unknown')), /待归类任务/)
  assert.match(text(category(list, 'maintain')), /签到补签/)
  assert.equal(tree(category(list, 'unknown')).some(node => node.tag === 'a'), false)
})

test('任务池显示状态、额度、冷却与最近选择，组合筛选区分同名账号，不提供执行操作', async () => {
  const { state, pool, list, open, reload } = fixture('csdn')
  const x = card('x', 'alice', 'reply-dm', { label: '回复私信', quota: '2/10', frequency: '10 分钟一次', active: true, eligibleReason: '正在执行' })
  const waiting = card('juejin', 'alice', 'articleComment', { eligibleReason: '冷却中', nextAt: now + 1800000,
    lastRunAt: now - 60000, lastResult: '提交成功', reason: '等待下一轮' })
  const paused = card('xhs', '', 'poster', { paused: true, eligibleReason: '排班已暂停' })
  state.response.pool.cards = Object.freeze([paused, waiting, card('csdn', 'writer', 'article-like'), x, card('x', 'alice', 'community-share'),
    card('github', 'secret', 'issue-create'), card('constructor', 'secret', '未知')].map(Object.freeze))
  state.response.pool.decision = { key: x.key, at: now, source: 'harness', label: x.label }
  await open()
  assert.doesNotMatch(text(pool), /secret|github|未知/)
  assert.match(text(pool), /全部状态 5 执行中 1 可执行 2 等待中 2/)
  assert.match(text(pool), /最近调度 .* Harness .* 回复私信/)
  assert.deepEqual(families(category(list, 'talk')).map(node => node.dataset.family), ['comment', 'dm'])
  assert.deepEqual(rows(list).map(node => node.dataset.state), ['ready', 'waiting', 'active', 'ready', 'waiting'])
  assert.match(text(rows(list)[2]), /X · alice 执行中 回复私信 · 频率 10 分钟一次 · 额度 2\/10 优先级 5 · 动态分 8/)
  assert.match(text(list), /冷却中 .*冷却至 01-01 08:30 .*等待下一轮 最近 01-01 07:59 提交成功/)
  assert.match(text(list), /小红书 · 未识别账号 排班已暂停/)
  assert.equal(tree(pool).some(node => node.tag === 'input' || node.tag === 'details'), false)
  const focus = tree(pool).find(node => node.className === 'ia-pool-focus')
  assert.match(text(focus), /执行中 · 回复私信/)
  choose(pool, '按状态筛选', '可执行')
  assert.deepEqual(rows(list).map(row => row.dataset.state), ['ready', 'ready'])
  assert.match(text(focus), /可执行 · 最高分/)
  choose(pool, '按状态筛选', '执行中')
  assert.equal(rows(list).length, 1)
  choose(pool, '按状态筛选', '等待中')
  assert.match(text(focus), /最早于 01-01 08:30 结束冷却/)
  assert.equal(rows(list).length, 2)
  choose(pool, '按状态筛选', '全部状态')
  assert.deepEqual(state.calls, ['xrc-task-pool-snapshot'])
  const [platform, account] = tree(pool).filter(node => node.tag === 'select')
  assert.deepEqual([platform, account].map(node => node['aria-label']), ['按平台筛选', '按账号筛选'])
  account.value = account.children.find(node => node.textContent === 'X · alice').value
  account.onchange()
  assert.equal(rows(list).length, 2)
  choose(pool, '按动作筛选', '对话')
  assert.equal(rows(list).length, 1)
  assert.equal(category(list, 'talk').hidden, false)
  assert.equal(category(list, 'express').hidden, true)
  assert.match(text(list), /回复私信/)
  const row = rows(list)[0], option = account.children[1]
  state.response.pool.generatedAt += 15000
  await reload.onclick()
  assert.equal(rows(list)[0], row)
  assert.equal(account.children[1], option)
  platform.value = 'juejin'
  platform.onchange()
  assert.equal(account.value, '')
  assert.equal(rows(list).length, 1)
  assert.match(text(list), /掘金 · alice/)
  assert.doesNotMatch(text(pool), /回复私信|Harness/)
  choose(pool, '按动作筛选', '传播')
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
  assert.match(text(pool), /执行中 1 可执行 0/)
  assert.match(text(pool), /规则回退 · 小红书 · alice · 笔记发布/)
  assert.match(text(category(list, 'create')), /执行中 笔记发布 .*最近 已发布/)
  assert.match(text(category(list, 'talk')), /其他平台正在执行 回复私信 .*优先级 8 · 动态分 14/)
  assert.match(text(list), /人设策略 · 私信优先 · 账号目标 · 私信 \+4/)
  assert.doesNotMatch(text(pool), /内部备注|勾选|未参与排班/)
  sources[1].tasks[0].phase = 'starting'
  state.response.pool = buildPool(sources, { now: now + 10000 })
  await reload.onclick()
  assert.match(text(list), /等待页面启动 笔记发布/)
  assert.match(text(pool), /执行中 1 可执行 0/)
  sources[1].account = 'bob'
  sources[1].tasks = [{ id: 'poster', label: '笔记发布', accountMatched: false }]
  state.response.pool = { ...buildPool(sources, { now: now + 20000 }), decision }
  await reload.onclick()
  assert.match(text(pool), /执行中 0 可执行 1/)
  assert.match(text(list), /小红书 · bob 账号不匹配/)
  assert.doesNotMatch(text(pool), /小红书 · alice|规则回退|最近调度/)
})

test('登录账号改变时保留筛选，避免切到其他账号的策略', async () => {
  const { state, pool, list, open, reload } = fixture()
  state.response.pool.cards = [card('x', 'alice', 'timeline'), card('juejin', 'alice', 'articleComment')]
  await open()
  const account = tree(pool).find(node => node['aria-label'] === '按账号筛选')
  account.value = account.children.find(node => node.textContent === 'X · alice').value
  account.onchange()
  state.response.pool.cards[0] = card('x', 'bob', 'timeline')
  await reload.onclick()
  assert.match(text(pool), /所选账号已离线/)
  assert.equal(rows(list).length, 0)
  state.response.pool.cards[0] = card('x', 'alice', 'timeline')
  await reload.onclick()
  assert.equal(rows(list).length, 1)
  assert.match(text(list), /X · alice/)
})

test('读取失败可重试，刷新失败明确标记旧数据', async () => {
  const { state, pool, list, open, reload } = fixture()
  state.response = { ok: false }
  await open()
  assert.match(text(pool), /任务池读取失败/)
  assert.equal(reload.disabled, false)
  state.response = { ok: true, pool: { cards: [card('x', 'alice', 'timeline')], generatedAt: now } }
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
  assert.equal(details.tag, 'div')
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
  assert.equal(tree(first).some(node => node.tag === 'details'), false)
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
