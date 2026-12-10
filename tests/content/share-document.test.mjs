import assert from 'node:assert/strict'
import test from 'node:test'

import {
  isPublicShareEnvelope,
  parseStoredShare,
  serializeShareContent,
  shareKeyMatches,
  toPublicSharePayload,
} from '../../lib/content/shareDocument.js'

test('没设密码的分享直接给出正文，不带文件密钥', () => {
  const stored = serializeShareContent({
    text: '给同事看的说明',
    sourceType: 'note',
    sourceId: '11111111-1111-4111-8111-111111111111',
  })
  const payload = toPublicSharePayload({
    slug: 'abcdefgh',
    title: '说明',
    content: stored,
    envelope: '',
    created_at: 1,
    updated_at: 1,
    expires_at: null,
  })
  assert.equal(isPublicShareEnvelope(''), true)
  assert.equal(payload.protected, false)
  assert.equal(payload.content, '给同事看的说明')
  assert.equal(payload.envelope, undefined)
  assert.equal(payload.file, undefined)
  assert.equal(JSON.stringify(payload).includes('fileKey'), false)
})

test('设了密码的分享对访客只给密文，PDF 标记也不提前露出', async () => {
  const stored = serializeShareContent({
    text: '',
    sourceType: 'pdf',
    sourceId: '11111111-1111-4111-8111-111111111111',
    fileKeyHash: 'abc',
  })
  const payload = toPublicSharePayload({
    slug: 'abcdefgh',
    title: '合同',
    content: stored,
    envelope: JSON.stringify({ v: 1, data: 'cipher' }),
    created_at: 1,
    updated_at: 1,
    expires_at: null,
  })
  assert.equal(payload.protected, true)
  assert.equal(payload.content, undefined)
  assert.equal(payload.file, undefined)
  assert.equal(payload.envelope.data, 'cipher')
  assert.equal(await shareKeyMatches('secret-key', await digest('secret-key')), true)
  assert.equal(await shareKeyMatches('other', await digest('secret-key')), false)
})

test('旧分享正文仍按纯文本读取', () => {
  const parsed = parseStoredShare('原来的 markdown')
  assert.equal(parsed.text, '原来的 markdown')
  assert.equal(parsed.sourceType, '')
  assert.equal(isPublicShareEnvelope(''), true)
  assert.equal(isPublicShareEnvelope(null), true)
  assert.equal(isPublicShareEnvelope('{"v":1}'), false)
})

async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(bytes)].map((part) => part.toString(16).padStart(2, '0')).join('')
}
