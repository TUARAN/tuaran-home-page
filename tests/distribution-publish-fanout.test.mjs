import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildFanoutJobInput,
  fanoutPublishedArticle,
  isFirstPublish,
  resolveFanoutConfig,
} from '../lib/distribution/publishFanout.js'

function fakeDb({ activeJobId = null, failInsert = false } = {}) {
  const calls = []
  return {
    calls,
    prepare(sql) {
      return {
        bind(...args) {
          calls.push({ sql, args })
          return {
            async first() {
              if (sql.includes("status IN ('pending', 'claimed')")) return activeJobId ? { id: activeJobId } : null
              if (sql.includes('SELECT planned_at, created_at')) return { planned_at: 1, created_at: 1 }
              return null
            },
            async run() {
              if (failInsert && sql.startsWith('INSERT')) throw new Error('D1_ERROR: no such table')
              return { meta: { changes: 1 } }
            },
          }
        },
      }
    },
  }
}

const NOW = Date.UTC(2026, 11, 22)

const article = {
  slug: 'hello-agent',
  title: '你好，Agent',
  summary: '摘要',
  tags: ['AI'],
  content: { type: 'markdown', markdown: '# 你好，Agent\n\n正文第一段。' },
}

test('白名单默认关闭，只接受已登记的平台 id', () => {
  assert.deepEqual(resolveFanoutConfig({}), { platformIds: [], reviewHours: 24, enabled: false })
  const config = resolveFanoutConfig({ DISTRIBUTION_FANOUT_PLATFORMS: 'Juejin, zhihu，nope juejin', DISTRIBUTION_FANOUT_REVIEW_HOURS: '6' })
  assert.deepEqual(config, { platformIds: ['juejin', 'zhihu'], reviewHours: 6, enabled: true })
  assert.equal(resolveFanoutConfig({ DISTRIBUTION_FANOUT_PLATFORMS: 'juejin', DISTRIBUTION_FANOUT_REVIEW_HOURS: '-1' }).reviewHours, 24)
})

test('只有首次发布才触发', () => {
  assert.equal(isFirstPublish({ published_at: null }, { status: 'published' }), true)
  assert.equal(isFirstPublish({ published_at: 123 }, { status: 'published' }), false)
  assert.equal(isFirstPublish({ published_at: null }, { status: 'draft' }), false)
})

test('任务以 contentKey 去重，计划时间推迟一个审核窗口', () => {
  const input = buildFanoutJobInput({ ...article, markdown: 'x' }, { platformIds: ['juejin'], reviewHours: 24, now: 1000 })
  assert.equal(input.contentKey, 'article:hello-agent')
  assert.equal(input.url, 'https://2aran.com/articles/hello-agent')
  assert.equal(input.plannedAt, 1000 + 24 * 3600000)
})

test('未配置白名单或非 Markdown 文章时跳过，不碰数据库', async () => {
  const db = fakeDb()
  assert.deepEqual(await fanoutPublishedArticle(db, article, { env: {} }), { status: 'skipped', reason: 'NO_PLATFORMS' })
  const tiptap = { ...article, content: { type: 'doc', content: [] } }
  assert.deepEqual(
    await fanoutPublishedArticle(db, tiptap, { env: { DISTRIBUTION_FANOUT_PLATFORMS: 'juejin' } }),
    { status: 'skipped', reason: 'NOT_MARKDOWN' },
  )
  assert.equal(db.calls.length, 0)
})

test('创建待审核任务，失败时只返回原因不抛错', async () => {
  const env = { DISTRIBUTION_FANOUT_PLATFORMS: 'juejin,zhihu' }
  const db = fakeDb()
  const created = await fanoutPublishedArticle(db, article, { env, now: NOW })
  assert.equal(created.status, 'created', created.reason)
  assert.deepEqual(created.platformIds, ['juejin', 'zhihu'])
  const insert = db.calls.find((call) => call.sql.startsWith('INSERT'))
  assert.ok(insert.args.includes('publish-fanout'))
  assert.ok(insert.args.includes(NOW + 24 * 3600000))

  const reused = await fanoutPublishedArticle(fakeDb({ activeJobId: '8f1c2a9e-1111-4a2b-9c3d-123456789abc' }), article, { env, now: NOW })
  assert.equal(reused.status, 'reused')

  const failed = await fanoutPublishedArticle(fakeDb({ failInsert: true }), article, { env })
  assert.equal(failed.status, 'failed')
  assert.match(failed.reason, /no such table/)
})
