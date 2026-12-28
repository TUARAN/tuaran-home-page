import { register } from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import { contentKeyFor } from '../../lib/content/contentKey.mjs'
import { articlePostToContentEntry } from '../../lib/article/articleContentIndex.mjs'

register('../../scripts/content-source-loader.mjs', import.meta.url)
const { listAllContent } = await import('../../lib/content/contentPipeline.js')
const { resolveArticleKey } = await import('../../lib/article/articleLinks.js')

test('真实目录键唯一，普通文章、调研、资源按原评论协议隔离', () => {
  const entries = listAllContent()
  assert.ok(entries.length)
  assert.equal(new Set(entries.map(e => e.contentKey)).size, entries.length)
  for (const entry of entries) {
    const { type, category, slug, contentKey } = entry
    assert.equal(contentKey, type === 'research' ? 'research:' + category + ':' + slug : type + ':' + slug)
    assert.ok(contentKey.length <= 180)
  }
  assert.equal(new Set(['article','resource','companies','people','topics'].map(c => contentKeyFor(c,'same'))).size, 5)
})
test('旧评论链接和在线文章索引保持兼容', () => {
  assert.equal(resolveArticleKey('article:diary-self-reflection').href, '/diary')
  assert.equal(resolveArticleKey('resource:onchain-blog').href, '/onchain-blog')
  assert.equal(resolveArticleKey('resource:cnt-whitepaper').href, '/onchain-blog/whitepaper')
  assert.ok(listAllContent().some(e => e.contentKey === 'resource:onchain-blog'))
  assert.equal(articlePostToContentEntry({ slug: 'same', contentText: 'text' }).contentKey,'article:same')
})
