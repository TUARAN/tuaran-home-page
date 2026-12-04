import assert from 'node:assert/strict'
import test from 'node:test'

import {
  normalizeXModelChatRequest,
  toOpenAiChatResponse,
  xModelChatActor,
  X_MODEL_CHAT_MAX_TOKENS,
} from '../../lib/community/xModelChat.js'

test('default model accepts a standard OpenAI chat body and caps tokens', () => {
  const input = normalizeXModelChatRequest({
    model: 'ignored',
    messages: [{ role: 'system', content: '自然回复' }, { role: 'user', content: '生日快乐' }],
    max_tokens: 99999,
    temperature: 9,
    response_format: { type: 'json_object' },
  })
  assert.equal(input.maxTokens, X_MODEL_CHAT_MAX_TOKENS)
  assert.equal(input.temperature, 1.5)
  assert.deepEqual(input.responseFormat, { type: 'json_object' })
  assert.equal(input.messages.length, 2)
})

test('default model rejects malformed or oversized bodies', () => {
  assert.equal(normalizeXModelChatRequest(null), null)
  assert.equal(normalizeXModelChatRequest({ messages: [] }), null)
  assert.equal(normalizeXModelChatRequest({ messages: [{ role: 'system', content: 'only system' }] }), null)
  assert.equal(normalizeXModelChatRequest({ messages: [{ role: 'tool', content: 'x' }] }), null)
  assert.equal(normalizeXModelChatRequest({ messages: [{ role: 'user', content: 'a'.repeat(40_001) }] }), null)
  assert.equal(normalizeXModelChatRequest({ messages: Array.from({ length: 17 }, () => ({ role: 'user', content: 'hi' })) }), null)
})

test('rate limit identity separates owner and invites', () => {
  assert.equal(xModelChatActor({ ok: true, kind: 'owner' }).actorId, 'owner')
  assert.equal(xModelChatActor({ ok: true, kind: 'person', invite: { id: 'abc', label: '小王' } }).actorId, 'invite:abc')
})

test('response keeps the OpenAI shape the extension reads', () => {
  const body = toOpenAiChatResponse({ model: 'deepseek-chat', content: '好的' })
  assert.equal(body.choices[0].message.content, '好的')
})
