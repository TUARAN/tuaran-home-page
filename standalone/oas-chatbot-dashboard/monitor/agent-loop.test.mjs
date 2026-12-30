import { catalog, choices } from '../bridge/mango-offer.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  planGuide,
  resolveQuery,
  verifiedAnswer,
  previousPlay,
  needsFormatting,
  searchResult,
} from '../bridge/quality.mjs'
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
        overrides.inspect?.(request, reader)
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
            content: [{ type: 'text', text: (reader && overrides.corrected) || overrides.raw || '回答' }],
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
  await run(9, '刚才第二个呢')
  assert.deepEqual(
    history.at(-1).map((x) => x.turn),
    [5, 4, 3, 2],
  )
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
  assert.deepEqual(replies[1].cards, ['会员中心'])
  await run(3, '天气', [])
  await run(4, '了解积分兑换', [], proposal('B89', '积分兑换', 'text'))
  assert.doesNotMatch(replies[3].text, /会员中心/)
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
  assert.equal(resolveQuery({ topic: '再推荐一点', turn: 1 }, '还有呢', history, 4), undefined)
  assert.equal(resolveQuery({ topic: '比较火的cp', turn: 1 }, '还有呢', history, 4).topic, '比较火的cp')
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
    raw: JSON.stringify({ reason: 'insufficient' }),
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
    [async () => ({ rows: [{}] }), 15000, 1],
  ]) {
    const { run, replies } = setup()
    const loop = await run(1, '新剧推荐', [{ topic: '新剧' }], { search, ms, verify: () => undefined })
    assert.equal(loop.stop, 'weak')
    assert.equal(loop.tools.length, count)
    assert.doesNotMatch(replies[0].text, /继续|重发|回答$/)
  }
})

test('preserve model order and verified sources for discovery, narrow requests and rankings', () => {
  const facts = ['湖南卫视恋综组合乙', '短剧组合甲', '其他综艺丙'].map((answer, i) => ({
    answer,
    ids: [i + 1],
  }))
  for (const list of [facts, [facts[1]], facts.slice().reverse()]) {
    const answer = verifiedAnswer(JSON.stringify({ facts: list }), {}, (raw) => {
      const { answer, ids } = JSON.parse(raw)
      return { route: 'net_search', text: answer + '\n来源：source' + ids[0] }
    })
    assert.equal(
      answer.text,
      list.map((f) => f.answer).join('\n') + '\n来源：' + list.map((f) => 'source' + f.ids[0]).join('、'),
    )
  }
})

test('semantic expansion must keep a real anchor and passes through the separate focus channel', async () => {
  const { run } = setup(),
    calls = []
  const args = { topic: '恋爱综艺搭档', anchor: 'CP', need: 'fresh' }
  assert.equal(resolveQuery(args, '找个综艺', []), undefined)
  assert.equal(resolveQuery({ ...args, turn: 1 }, 'CP', [], 3), undefined)
  await run(1, '近期热门CP', [args], {
    search: async (q, topic, need, signal, focus) => {
      calls.push([topic, focus])
      return { rows: [{ title: '资料' }] }
    },
  })
  assert.deepEqual(calls, [['CP', '恋爱综艺搭档']])
})

test('missing citations use a tool-free reader and still require successful verification', async () => {
  for (const pass of [true, false]) {
    const { run, queries, replies } = setup()
    const loop = await run(1, '最新综艺', [{ topic: '综艺' }], {
      raw: '《蓝天》',
      corrected: '{"answer":"《蓝天》","ids":[1]}',
      verify: (raw) =>
        pass && raw.includes('ids') ? { route: 'net_search', text: '《蓝天》\n来源：样例' } : undefined,
    })
    assert.equal(loop.repair, true)
    assert.equal(loop.models.length, 3)
    assert.deepEqual(queries, ['综艺'])
    assert.equal(loop.stop, pass ? 'done' : 'weak')
    assert.equal(replies[0].text.includes('蓝天'), pass)
  }
})
test('semantic play choice needs no copied alias and does not authorize business actions', async () => {
  const { run, replies } = setup()
  await run(1, '想把录像变清楚', [], proposal('P41', '把录像变清楚'))
  assert.deepEqual(replies[0].cards, ['旧片修复'])
  await run(2, '想看看最近的电影', [], proposal('B89', '最近的电影'))
  assert.equal(replies[1].cards, undefined)
})

test('an intervening card and an older topic are both available without reopening expired or other sessions', async () => {
  const cards = [{ name: '写真' }]
  const session = {
    dialog: [{ turn: 1, until: 1000, subject: '综艺', titles: [], q: '推荐综艺', a: '节目甲' }],
  }
  const prev = { code: 'P1' }
  assert.equal(previousPlay(prev, session, 3, cards, 20), cards[0])
  assert.equal(previousPlay(prev, {}, 3, cards, 20), undefined)
  assert.equal(previousPlay(prev, session, 3, cards, 1000), undefined)
  assert.equal(previousPlay(prev, session, 7, cards, 20), undefined)
  for (const old of [{ code: 'B1' }, { code: 'DETAIL1', list: [1, 2] }])
    assert.equal(previousPlay(old, session, 3, cards, 20), undefined)
  const { run, history, replies } = setup()
  await run(3, '回到前面的综艺，还有哪些？', [], { session, recentPlay: '写真', raw: '节目乙' })
  assert.equal(history[0][0].turn, 2)
  assert.equal(replies[0].text, '节目乙')
  await run(4, '这个玩法的详情', [], { session, recentPlay: '写真', raw: '{"playDetail":true}' })
  assert.deepEqual(replies[1], { playDetail: true })
  await run(5, '你好', [], { session: {}, raw: '{"playDetail":true}' })
  assert.equal(replies[2].playDetail, undefined)
  assert.deepEqual(history.at(-1), [])
})
test('explicit lack of evidence and rejected claims do not take the format-only path', () => {
  assert.equal(needsFormatting('{"reason":"insufficient"}'), false)
  assert.equal(needsFormatting('{"answer":"待核实","ids":[1]}'), false)
  assert.equal(needsFormatting('{"facts":[{"answer":"无引用"}]}'), true)
  assert.equal(needsFormatting('原始回复'), true)
})

test('RPC limits stop further lookups without including provider messages in the answer', async () => {
  assert.deepEqual(searchResult('{"result":{"content":["quota"]}}'), { content: ['quota'] })
  assert.throws(() => searchResult('{"error":{"message":"Rate limit reached"}}'), { status: 429 })
  assert.throws(() => searchResult('{"error":{"message":"unknown"}}'), { message: 'provider', name: 'Error' })
  const { run, replies } = setup(),
    notes = []
  let count = 0
  await run(1, '新剧和综艺', [{ topic: '新剧' }, { topic: '综艺' }], {
    note: (code) => notes.push(code),
    search: async () => {
      count++
      return searchResult('{"result":{"isError":true,"content":[{"text":"private quota"}]}}')
    },
  })
  assert.equal(count, 1)
  assert.deepEqual(notes, ['search_rate'])
  assert.match(replies[0].text, /检索服务暂时受限/)
  assert.doesNotMatch(replies[0].text, /private/)
})

test('reference labels require both an accepted sentence and matching cited evidence', () => {
  const text = '曾沛慈参加跨年演唱会，地点为广州南沙，演唱《一个人想着一个人》'
  const rows = [{ title: text }, { body: '另一位嘉宾' }]
  const entities = [
    ['person', '曾沛慈'],
    ['event', '跨年演唱会'],
    ['place', '广州南沙'],
    ['work', '一个人想着一个人'],
    ['person', '另一位嘉宾'],
    ['person', '未核实'],
    ['other', '曾沛慈'],
    ['person', '12345678'],
  ].map(([type, name]) => ({ type, name }))
  const verify = (raw) => {
    const data = JSON.parse(raw)
    assert.equal(data.entities, undefined)
    return data.answer === text ? { route: 'net_search', text: text + '\n来源：示例' } : undefined
  }
  for (const payload of [
    { answer: text, ids: [1], entities },
    {
      facts: [
        { answer: text, ids: [1] },
        { answer: '另一位嘉宾', ids: [2] },
      ],
      entities,
    },
  ]) {
    const answer = verifiedAnswer(JSON.stringify(payload), { rows }, verify)
    assert.deepEqual(answer.entities, entities.slice(0, 4))
  }
  const wrong = verifiedAnswer(JSON.stringify({ answer: text, ids: [2], entities }), { rows }, verify)
  assert.deepEqual(wrong.entities, [])
})
test('a public person can be reused without silently restoring an old event', async () => {
  const { run, history, queries } = setup()
  const person = { type: 'person', name: '曾沛慈' }
  const session = {}
  const answer = '曾沛慈参加跨年演唱会'
  await run(1, '跨年演唱会有谁', [{ topic: '跨年演唱会' }], {
    session,
    raw: JSON.stringify({ answer, ids: [1], entities: [person] }),
    search: async () => ({ rows: [{ title: answer }] }),
    verify: () => ({ route: 'net_search', text: answer + '\n来源：示例' }),
  })
  const loop = await run(2, '介绍一下她', [], { session, raw: '曾沛慈是歌手、演员。' })
  assert.deepEqual(history[1][0].entities, [person])
  assert.equal(loop.models.length, 1)
  assert.equal(loop.tools.length, 0)
  assert.equal(resolveQuery({ topic: '人物资料', turn: 2 }, '她最近的演出呢', session.dialog, 3), undefined)
  await run(3, '她最近的演出呢', [{ turn: 2, topic: '曾沛慈', need: 'fresh', focus: '近期演出' }], {
    session,
  })
  assert.deepEqual(queries, ['曾沛慈'])
})
test('a challenge resumes only the immediately unresolved question, not the old event or a different session', async () => {
  const { run, tick } = setup()
  const session = {}
  await run(1, '介绍一下她的信息', [{ topic: '介绍' }], {
    session,
    raw: '{"reason":"insufficient"}',
    search: async () => ({ rows: [] }),
    verify: () => undefined,
  })
  const inputs = []
  const inspect = (x) => inputs.push(x)
  await run(2, '？？', [], { inspect, session })
  assert.equal(inputs[0].question, '介绍一下她的信息')
  assert.deepEqual(inputs[0].history, [])
  await run(3, '？？', [], { inspect, session })
  assert.equal(inputs[1].question, '？？')
  tick()
  await run(4, '介绍一下她', [], { inspect, session })
  assert.deepEqual(inputs[2].history, [])
})

test('ambiguous plan follow-up uses the existing agent without passing personal amounts to search', async () => {
  const { run, replies, queries } = setup()
  const session = { plan: { active: true, base: { province: '广东', price: 99, gb: 35 }, recent: [] } }
  await run(9, '你会建议我保留原来的还是改用新的？', [], {
    session,
    raw: '{"comparePlan":true}',
    inspect(input) {
      assert.deepEqual(input.plan.conditions, ['province', 'price', 'gb'])
      assert.doesNotMatch(JSON.stringify(input.plan), /广东|99|35/)
    },
  })
  assert.deepEqual(replies.at(-1), { comparePlan: true })
  assert.deepEqual(queries, [])
})
test('model may request a catalog explanation, without seeing earlier raw business messages', async () => {
  const { run, replies, queries } = setup()
  const session = { business: { key: 'B99', turn: 3, name: '如何开启铃声', kind: 'service' } }
  await run(4, '能换种方式说吗', [], {
    session,
    raw: '{"explainBusiness":true}',
    inspect(input) {
      assert.equal(input.businessTopic, '如何开启铃声')
      assert.equal(input.plan, undefined)
    },
  })
  assert.deepEqual(replies.at(-1), { explainBusiness: true })
  assert.deepEqual(queries, [])
})
