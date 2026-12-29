import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runLoop } from '../bridge/agent-loop.mjs'
import { validLoop } from '../lib/answer-diagnostics.js'

function setup() {
  const session = {},
    history = [],
    queries = []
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
        history.push(JSON.parse(input).history)
        assert.deepEqual(
          this.opts.initialState.tools.map((t) => t.name),
          ['public_lookup'],
        )
        for (const step of [...steps, null]) {
          this.emit({ type: 'turn_start' })
          if (this.aborted) break
          this.opts.getApiKey()
          const message = {
            role: 'assistant',
            stopReason: step ? 'toolUse' : 'stop',
            usage: { totalTokens: 42 },
            content: [{ type: 'text', text: '回答' }],
          }
          this.state.messages.push(message)
          this.emit({ type: 'message_end', message })
          if (step) await this.opts.initialState.tools[0].execute('id', step)
        }
      }
    }
    try {
      await runLoop({
        Agent,
        event,
        session,
        key: () => 'mock',
        start: () => event.safety.calls++,
        end: () => {},
        ms: 2000,
        now: () => clock,
        search: async (source, topic) => {
          queries.push(topic)
          return { rows: [{ title: '蓝天' }] }
        },
        verify: () => ({ route: 'net_search', text: '推荐《蓝天》' }),
        ...overrides,
      })
    } catch (err) {
      if (!['limit', 'incomplete', 'deadline'].includes(err.message)) throw err
    }
    assert(validLoop(event.safety.loop, event.safety.calls))
    return event.safety.loop
  }
  return { run, queries, history, tick: () => (clock += 600000) }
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
  assert.equal((await run(3, '重查', [{ topic: '重查' }, { topic: '重查' }])).stop, 'weak')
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
  assert.equal(limited.models.length, 4)
  assert.equal(limited.tools.length, 3)
  const timed = await run(2, '等待', [{ topic: '等待' }], {
    ms: 1,
    search: () => new Promise((r) => setTimeout(r, 10)),
  })
  assert.equal(timed.stop, 'timeout')
})
