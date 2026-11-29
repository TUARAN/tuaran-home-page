import assert from 'node:assert/strict'
import test from 'node:test'

import { SITE_ORIGIN } from '../lib/distribution/harness.js'
import {
  buildShortDistributionPrep,
  buildShortVariant,
  feedItemToShortDraft,
  opinionPostToShortDraft,
  rssPickToShortDraft,
} from '../lib/distribution/shortPrep.js'
import { shortPlatformProduct } from '../lib/distribution/shortPlatformLabels.js'
import { listFeedShortSourceOptions } from '../lib/distribution/shortSourceCatalog.js'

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

test('opinionPostToShortDraft 与 RSS 条目草稿', () => {
  const opinion = opinionPostToShortDraft({
    id: 'p1',
    viewpoint: '模型上下文窗口仍在扩张。',
    url: 'https://example.com/post',
  })
  assert.equal(opinion.contentKey, 'opinion:p1')
  const rss = rssPickToShortDraft({
    id: 'ai-hot:1',
    title: '标题',
    summary: '摘要',
    link: 'https://example.com/a',
    source: 'ai-hot',
  })
  assert.match(rss.contentKey, /^rss:/)
  assert.ok(rss.bodyText.includes('摘要'))
})

test('各平台观点帖产品名', () => {
  assert.equal(shortPlatformProduct('juejin').shortLabel, '沸点')
  assert.equal(shortPlatformProduct('weibo').shortLabel, '微博')
  assert.ok(listFeedShortSourceOptions(SITE_ORIGIN).length > 0)
})