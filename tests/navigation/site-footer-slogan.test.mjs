import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

const TOPIC = '前端与 AI 工程、技术情报、知识库与社会调研。'
const SLOGAN = '和 AI 一起重新定义内容的生产、分发、运营和消费。'

test('site slogan sits under the footer topic line and stays out of the name lockup', async () => {
  const [footer, header, layout] = await Promise.all([
    read('../../app/(site)/components/SiteFooter.jsx'),
    read('../../app/(site)/components/SiteHeader.jsx'),
    read('../../app/layout.jsx'),
  ])

  const topicAt = footer.indexOf(TOPIC)
  const sloganAt = footer.indexOf(SLOGAN)
  assert.ok(topicAt >= 0, 'footer keeps the topic line')
  assert.ok(sloganAt > topicAt, 'slogan follows the topic line')
  assert.match(footer, /Redefine content production, distribution, operations, and consumption with AI\./)
  assert.match(header, /涂阿燃 · 网络日志/)
  assert.doesNotMatch(header, /重新定义内容的生产/)
  assert.match(layout, /const SITE_DESCRIPTION = '前端与 AI 工程、技术情报、知识库与社会调研。'/)
  assert.doesNotMatch(layout, /重新定义内容的生产/)
})
