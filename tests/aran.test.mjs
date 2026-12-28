import test from 'node:test'
import assert from 'node:assert/strict'
import { handleAran } from '../lib/admin/aranHandler.mjs'
import { mask, sensitive, plan, offline, milestones, shareSettings } from '../lib/admin/aran.mjs'

test('model cannot introduce a URL, arbitrary tool or inferred title', () => {
  const text = '生成短链 https://example.com/a 叫春招'
  assert.deepEqual(plan(text, { tool: 'short', url: 'https://other', title: '春招', method: 'DELETE' }),
    { tool: 'short', url: 'https://example.com/a', title: '春招' })
  assert.throws(() => plan(text, { tool: 'short', title: '虚构' }))
  assert.equal(plan(text, { tool: 'delete' }).tool, 'ask')
  for (const input of ['删除短链 https://example.com', '不要生成短链 https://example.com', '生成短链', '短链 https://a https://b']) {
    assert.equal(plan(input, { tool: 'short' }).tool, 'ask')
  }
})

test('explicit offline commands and duplicate milestones', () => {
  for (const [text, tool] of [['短链 https://a','short'], ['订阅 测试 https://a','rss'], ['待办 复核','task']]) {
    assert.equal(plan(text, offline(text)).tool, tool)
  }
  const snapshot = { projects: [], milestones: ['a','b','c'].map(id => ({ id, projectId: id, title: '验收', status: id === 'c' ? 'completed' : 'planned' })) }
  assert.deepEqual(milestones(snapshot, '验收').map(o => o.label), ['a · 验收','b · 验收'])
})

test('mask URLs, block credentials, parse local share expiry', () => {
  assert.equal(mask('生成短链 https://a/?code=123'), '生成短链 [网址]')
  for (const input of ['密码 a','Bearer xyz','https://user:pass@a','api_key=secret']) assert.equal(sensitive(input), true)
  assert.deepEqual(shareSettings('叫春季行程，保留 7 天'), { title: '春季行程', days: 7 })
  assert.deepEqual(shareSettings('行程'), { title: '行程', days: null })
  assert.throws(() => shareSettings('保留 0 天'))
})

function request(text, callDeepSeekJson, history = [], owner = true) {
  return handleAran({ json: async () => ({ text, history }) }, {
    getOwnerOrReject: async () => ({ ok: owner, response: new Response(null, { status: 403 }) }),
    callDeepSeekJson,
  })
}

test('owner gate and private work protection precede DeepSeek', async () => {
  let calls = 0
  const model = async () => { calls++ }
  assert.equal((await request('你是谁', model, [], false)).status, 403)
  for (const text of ['密码 abc', '工作事项 2026-12-27 私人待办']) {
    assert.equal((await request(text, model)).status, 400)
  }
  assert.equal(calls, 0)
})

test('ordinary Chinese and English chat reaches DeepSeek and never becomes a tool', async () => {
  const calls = []
  const model = async ({ messages }) => {
    calls.push(messages)
    return { json: { tool: 'chat', reply: calls.length === 1 ? '我是阿燃。' : 'I am Aran.', url: 'https://other' } }
  }
  const first = await (await request('你是谁', model)).json()
  assert.deepEqual(first, { tool: 'chat', reply: '我是阿燃。' })
  const next = await (await request('who are u', model, [
    { user: '密码 abc', reply: 'secret' }, { user: '你是谁', reply: first.reply },
  ])).json()
  assert.deepEqual(next, { tool: 'chat', reply: 'I am Aran.' })
  assert.deepEqual(calls[1].map(m => m.role), ['system','user','assistant','user'])
  assert.equal(calls[1].at(-1).content, 'who are u')
  assert.equal(calls[1][1].content, '你是谁')
})

test('missing short link URL is clarified and the real URL stays out of model input', async () => {
  const seen = []
  const model = async ({ messages }) => {
    seen.push(messages.at(-1).content)
    return { json: { tool: 'short' } }
  }
  assert.equal((await (await request('生成短链', model)).json()).tool, 'ask')
  const result = await (await request('生成短链 https://example.com', model)).json()
  assert.equal(result.url, 'https://example.com')
  assert.deepEqual(seen, ['生成短链', '生成短链 [网址]'])
})

test('outages keep explicit commands usable without pretending to answer', async () => {
  const model = async () => { throw Object.assign(Error(), { code: 'MISSING_DEEPSEEK_API_KEY' }) }
  assert.match((await (await request('你是谁', model)).json()).reply, /密钥/)
  assert.equal((await (await request('生成短链', model)).json()).tool, 'ask')
  assert.equal((await (await request('短链 https://a', model)).json()).url, 'https://a')
  assert.equal((await (await request('hello', async () => { throw Error() })).json()).tool, 'error')
})
