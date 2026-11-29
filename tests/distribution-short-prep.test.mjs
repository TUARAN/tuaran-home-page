import assert from 'node:assert/strict'
import test from 'node:test'

import { SITE_ORIGIN } from '../lib/distribution/harness.js'
import { buildShortDistributionPrep, buildShortVariant, feedItemToShortDraft } from '../lib/distribution/shortPrep.js'

test('buildShortVariant 按平台上限裁剪并可附原文链', () => {
  const long = '字'.repeat(300)
  const twitter = buildShortVariant(long, 'twitter', { url: `${SITE_ORIGIN}/feed/demo`, appendSourceLink: true })
  assert.ok(twitter.text.length <= 280)
  assert.match(twitter.text, /原文：/)
})

test('feedItemToShortDraft 从灵感条目生成短文草稿', () => {
  const draft = feedItemToShortDraft({
    id: 'demo-quote',
    type: 'quote',
    title: '标题',
    quote: '观点正文',
    tags: ['AI'],
  })
  assert.equal(draft.contentKey, 'feed:demo-quote')
  assert.equal(draft.bodyText, '观点正文')
  assert.match(draft.url, /\/feed\/demo-quote$/)

  const prep = buildShortDistributionPrep({
    bodyText: draft.bodyText,
    platformIds: ['juejin', 'twitter'],
    url: draft.url,
    appendSourceLink: true,
  })
  assert.ok(prep.variants.juejin.text)
  assert.ok(prep.variants.twitter.text.length <= 280)
})