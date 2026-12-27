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

test('owner gate precedes model access, endpoint selection and outage fallback', async () => {
  let owner = false
  const calls = []
  const providers = [{ id: 'a' }, { id: 'b' }]
  const request = (text, providerId) => handleAran({ json: async () => ({ text, providerId }) }, {
    getOwnerOrReject: async () => ({ ok: owner, response: new Response(null, { status: 403 }) }),
    getD1: () => ({ prepare: () => ({ all: () => ({ results: providers }) }) }),
    callOllama: async ({ messages }) => { calls.push(messages[1].content); throw Error('offline') },
  })
  const text = '短链 https://a'
  assert.equal((await request(text, 'a')).status, 403)
  owner = true
  assert.equal((await request('密码 abc','a')).status, 400)
  assert.equal((await (await request(text)).json()).tool,'provider')
  await request('工作事项 2026-12-27 私人待办','a')
  assert.equal(calls.length, 0)
  assert.equal((await (await request(text,'a')).json()).url,'https://a')
  assert.deepEqual(calls, ['短链 [网址]'])
})
