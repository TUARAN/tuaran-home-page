import assert from 'node:assert/strict'
import test from 'node:test'

import { encryptPayload } from '../../lib/longCompass/crypto.js'
import {
  LEGACY_SHARE_PASSWORD,
  attachLegacyShareContent,
} from '../../lib/content/legacyShareContent.js'

test('旧分享明文列为空时，从历史口令信封读出正文', async () => {
  const envelope = await encryptPayload({ content: '李佳佳当天的经过' }, LEGACY_SHARE_PASSWORD)
  const resolved = await attachLegacyShareContent({
    slug: 'legacy',
    title: '实录',
    content: '',
    envelope: JSON.stringify(envelope),
  })
  assert.equal(resolved.legacyContentStatus, 'decrypted')
  assert.equal(resolved.legacyContent, '李佳佳当天的经过')
})

test('已有明文的分享不再解信封', async () => {
  const resolved = await attachLegacyShareContent({
    slug: 'current',
    title: '近稿',
    content: '已经写在明文列里',
    envelope: '{"v":1}',
  })
  assert.equal(resolved.legacyContentStatus, 'stored')
  assert.equal(resolved.legacyContent, undefined)
})

test('信封打不开时标明失败，不把空正文当成原文', async () => {
  const envelope = await encryptPayload({ content: '别的口令' }, 'another-password')
  const resolved = await attachLegacyShareContent({
    slug: 'locked',
    title: '锁着',
    content: '',
    envelope,
  })
  assert.equal(resolved.legacyContentStatus, 'decrypt-failed')
  assert.equal(resolved.legacyContent, undefined)
})
