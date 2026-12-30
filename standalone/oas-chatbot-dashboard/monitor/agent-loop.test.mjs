import { catalog, choices } from '../bridge/mango-offer.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planGuide, resolveQuery, verifiedAnswer } from '../bridge/quality.mjs'
import { runLoop } from '../bridge/agent-loop.mjs'
import { validLoop } from '../lib/answer-diagnostics.js'

function setup() {
  const session = {},
    history = [],
    queries = []
  const replies = []
  let clock = 0
  async function run(turn, text, steps = [], overrides = {}) {
    const event = { text, branch: 'general', safety: { turn, calls: 0 } }
    class Agent {
      constructor(opts) {
        this.opts = opts
        this.state = { messages: [] }
      }
      subscribe(cb) {
        this.emit = cb
      }
      abort() {
        this.aborted = true
      }
      async prompt(input) {
        if (overrides.pause) await new Promise((r) => setTimeout(r, overrides.pause))
        if (this.aborted) return
        const request = JSON.parse(input)
        const reader = !!request.rows
        if (!reader) history.push(request.history)
        assert.deepEqual(
          this.opts.initialState.tools.map((t) => t.name),
          reader ? [] : ['public_lookup'],
        )
        for (const step of reader ? [null] : [...steps, null]) {
          this.emit({ type: 'turn_start' })
          if (this.aborted) break
          this.opts.getApiKey()
          const message = {
            role: 'assistant',
            stopReason: step ? 'toolUse' : 'stop',
            usage: { totalTokens: 42 },
            content: [{ type: 'text', text: overrides.raw || '回答' }],
          }
          this.state.messages.push(message)
          this.emit({ type: 'message_end', message })
          if (step)
            await this.opts.initialState.tools[0].execute('id', step, new AbortController().signal, () => {})
        }
      }
    }
    try {
      const reply = await runLoop({
        Agent,
        event,
        session,
        key: () => 'mock',
        start: () => event.safety.calls++,
        end: () => {},
        ms: 15000,
        now: () => clock,
        search: async (source, topic) => {
          queries.push(topic)
          return { rows: [{ title: '蓝天' }] }
        },
        verify: () => ({ route: 'net_search', text: '推荐《蓝天》' }),
        ...overrides,
      })
      replies.push(reply)
    } catch (err) {
      if (!['limit', 'incomplete', 'deadline'].includes(err.message)) throw err
    }
    assert(validLoop(event.safety.loop, event.safety.calls))
    return event.safety.loop
  }
  return { run, queries, history, replies, tick: () => (clock += 600000) }
}
test('native loop only reuses verified titles and counts attempts separately from network requests', async () => {
  const { run, queries } = setup()
  const first = await run(1, '推荐综艺', [{ topic: '综艺' }])
  assert.equal(first.turns, 2)
  assert.equal(first.models.length, 2)
  const follow = await run(2, '第二个呢', [{ topic: '未核实' }, { topic: '蓝天' }])
  assert.deepEqual(
    follow.tools.map((t) => t.status),
    ['denied', 'ok'],
  )
  assert.deepEqual(queries, ['综艺', '蓝天'])
  assert.equal((await run(3, '重查', [{ topic: '重查' }, { topic: '重查' }])).stop, 'done')
})
test('five recent exchanges, interruption and ten-minute expiry', async () => {
  const { run, history, tick } = setup()
  for (let i = 1; i <= 7; i++) await run(i, '你好')
  assert.deepEqual(
    history[6].map((x) => x.turn),
    [5, 4, 3, 2, 1],
  )
  await run(9, '换题')
  assert.deepEqual(history.at(-1), [])
  tick()
  await run(10, '继续')
  assert.deepEqual(history.at(-1), [])
})
test('limits and timeout never become a second execution path', async () => {
  const { run } = setup()
  const limited = await run(
    1,
    '重复',
    [...Array(5)].map(() => ({ topic: '重复' })),
  )
  assert.equal(limited.stop, 'limit')
  assert.equal(limited.models.length, 3)
  assert.equal(limited.tools.length, 2)
  const timed = await run(2, '等待', [{ topic: '等待' }], {
    ms: 1,
    pause: 10,
    search: () => new Promise((r) => setTimeout(r, 10)),
  })
  assert.equal(timed.stop, 'timeout')
})

const rows = catalog(
  [
    { kind: 'play', key: 'P41', name: '旧片修复', keywords: ['高清修复'] },
    { kind: 'play', key: 'P52', name: '蓝天周边', keywords: ['蓝天'] },
    { kind: 'business', key: 'B89', name: '会员中心', keywords: ['积分兑换'] },
    { kind: 'business', key: 'B90', name: '普通回答' },
  ],
  [{ id: 89, name: '会员中心' }],
)
const proposal = (key, anchor, mode = 'card', alias) => ({
  rows,
  available: () => true,
  raw: JSON.stringify({ answer: '先解决你的问题。', offer: { key, anchor, mode, alias } }),
})
test('synced play and registered business rows drive suggestions, without another model turn', async () => {
  assert.deepEqual(
    rows.map((r) => r.key),
    ['P41', 'P52', 'B89'],
  )
  const { run, replies } = setup()
  const loop = await run(1, '能把旧录像弄清楚吗', [], proposal('P41', '把旧录像弄清楚', 'card', '高清修复'))
  assert.equal(loop.models.length, 1)
  assert.deepEqual(replies[0].cards, ['旧片修复'])
  assert.equal(replies[0].fallback, '先解决你的问题。')
  await run(2, '想积分兑换', [], proposal('B89', '积分兑换'))
  assert.equal(replies[1].cards, undefined)
  await run(3, '天气', [])
  await run(4, '了解积分兑换', [], proposal('B89', '积分兑换', 'text'))
  assert.match(replies[3].text, /会员中心/)
  assert.equal(replies[3].cards, undefined)
})
test('verified works can select a different document theme, without changing the answer or source', async () => {
  const { run, replies } = setup()
  await run(1, '请推荐综艺', [{ topic: '综艺' }], {
    ...proposal('P52', '蓝天'),
    verify: () => ({ route: 'net_search', text: '推荐《蓝天》\n来源：示例' }),
  })
  assert.deepEqual(replies[0].cards, ['蓝天周边'])
  assert.match(replies[0].text, /蓝天周边.*\n来源：示例$/)
})
test('off-topic, unseen IDs, invalid assets, declined or repeated suggestions stay silent', async () => {
  for (const opts of [
    proposal('P41', '天气'),
    proposal('P41', '芒果TV'),
    proposal('P999', '高清修复'),
    { ...proposal('P41', '高清修复'), available: () => false },
  ]) {
    const { run, replies } = setup()
    await run(1, '芒果TV 天气 高清修复', [], opts)
    assert.deepEqual(replies[0], { text: '先解决你的问题。' })
  }
  for (const session of [{ skipOffers: true }, { shownActions: ['P41'] }, { offeredKeys: ['P41'] }]) {
    assert(!choices(rows, session, { safety: { turn: 4 } }).some((x) => x.key === 'P41'))
  }
})

test('a private plan request gives navigation without asking for credentials', () => {
  const event = { text: '我的套餐' }
  assert.match(planGuide(event).text, /中国移动 App/)
  assert.equal(event.branch, 'help')
  assert.equal(planGuide({ text: '我的套餐余量' }), undefined)
  assert.equal(planGuide({ text: '我的套餐验证码123456' }), undefined)
  assert.equal(planGuide({ text: '我的套餐', postback: {} }), undefined)
})
test('public queries preserve the original words, with the model providing only a separate focus', () => {
  const q = '最近有没有比较火的cp'
  assert.equal(resolveQuery({ topic: '最近比较火的CP' }, q, []).topic, '比较火的cp')
  assert.equal(resolveQuery({ topic: '换个话题' }, q, []), undefined)
  const history = [{ turn: 3, q, subject: '比较火的cp', titles: [] }]
  assert.equal(resolveQuery({ topic: '再推荐一点', turn: 1 }, '还有呢', history, 4).topic, '比较火的cp')
  assert.equal(resolveQuery({ topic: '更多', turn: 5 }, '还有呢', history, 4), undefined)
})
test('verify facts separately, keeping supported items and never forwarding unverified fragments', () => {
  const raw = JSON.stringify({
    facts: [
      { answer: '节目甲', ids: [1] },
      { answer: '虚构的冠军', ids: [2] },
    ],
  })
  const result = verifiedAnswer(raw, {}, (item) =>
    JSON.parse(item).ids[0] === 1
      ? { route: 'net_search', text: '节目甲\n来源：example.org' }
      : 'evidence_invalid',
  )
  const all = verifiedAnswer(raw, {}, (item) => ({
    route: 'net_search',
    text: JSON.parse(item).answer + '。\n来源：example.org',
  }))
  assert.doesNotMatch(all.text, /。；/)
  assert.equal(result.partial, true)
  assert.match(result.text, /节目甲.*其他信息暂未核实/)
  assert.doesNotMatch(result.text, /冠军/)
  assert.equal(
    verifiedAnswer(raw, {}, () => 'evidence_invalid'),
    undefined,
  )
})

test('automatic recovery changes search strategy once and commits one verified exchange', async () => {
  const { run, history, replies } = setup()
  const attempts = []
  const loop = await run(1, '近期新剧', [{ topic: '新剧', need: 'fresh' }], {
    search: async (source, topic, need, signal, focus, ms, attempt) => {
      attempts.push([source, topic, attempt])
      return { rows: [{ title: attempt ? '蓝天' : '背景' }] }
    },
    verify: (_, e) =>
      e.rows[0].title === '蓝天' ? { route: 'net_search', text: '推荐《蓝天》' } : undefined,
  })
  assert.deepEqual(attempts, [
    ['近期新剧', '新剧', 0],
    ['近期新剧', '新剧', 1],
  ])
  assert.equal(loop.retry, true)
  assert.equal(loop.models.length, 3)
  assert.equal(loop.stop, 'done')
  assert.equal(replies.length, 1)
  assert.equal(replies[0].text, '推荐《蓝天》')
  await run(2, '还有吗')
  assert.equal(history[1].length, 1)
  assert.equal(history[1][0].answer, '推荐《蓝天》')
})
test('weak results end automatically, no extra round for denials, quota, rate limits or low budget', async () => {
  for (const [search, ms, count] of [
    [async () => ({ rows: [] }), 15000, 2],
    [async () => undefined, 15000, 1],
    [async () => ({ rows: [{}] }), 5500, 1],
    [
      async () => {
        throw Object.assign(Error(), { status: 429 })
      },
      15000,
      1,
    ],
    [
      async () => {
        throw Object.assign(Error(), { status: 403 })
      },
      15000,
      1,
    ],
    [
      async () => {
        throw Object.assign(Error(), { status: 503 })
      },
      15000,
      2,
    ],
    [async () => ({ rows: [{}] }), 15000, 2],
  ]) {
    const { run, replies } = setup()
    const loop = await run(1, '新剧推荐', [{ topic: '新剧' }], { search, ms, verify: () => undefined })
    assert.equal(loop.stop, 'weak')
    assert.equal(loop.tools.length, count)
    assert.doesNotMatch(replies[0].text, /继续|重发|回答$/)
  }
})

test('discovery moves supported Mango items before short dramas, preserving sources and other items', () => {
  const facts = ['短剧组合甲', '湖南卫视恋综组合乙', '综艺组合丙'].map((answer, i) => ({
    answer,
    ids: [i + 1],
  }))
  const rows = [{ title: '短剧组合甲' }, { body: '湖南卫视年度盘点' }, { title: '综艺组合丙' }]
  const verify = (raw) => {
    const { answer, ids } = JSON.parse(raw)
    return { route: 'net_search', text: answer + '\n来源：source' + ids[0] }
  }
  const render = (order) => verifiedAnswer(JSON.stringify({ order, facts }), { rows }, verify).text
  assert.equal(
    render('discovery'),
    '湖南卫视恋综组合乙\n短剧组合甲\n综艺组合丙\n来源：source2、source1、source3',
  )
  for (const mode of [undefined, 'ranking', 'specified']) assert.match(render(mode), /^短剧组合甲/)
  rows[1].body = '其他平台'
  assert.match(render('discovery'), /^短剧组合甲/)
  rows[1].body = '芒果TV节目'
  facts[1].answer = '芒果 TV 节目乙'
  assert.match(render('discovery'), /^芒果 TV 节目乙/)
  const rejected = verifiedAnswer(JSON.stringify({ order: 'discovery', facts }), { rows }, (raw) =>
    JSON.parse(raw).ids[0] === 2 ? undefined : verify(raw),
  )
  assert.doesNotMatch(rejected.text, /芒果|source2/)
  facts[0].answer = '甲'.repeat(165)
  assert.match(render('discovery'), /^芒果 TV 节目乙/)
})
