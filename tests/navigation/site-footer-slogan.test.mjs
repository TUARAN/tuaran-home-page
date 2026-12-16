import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

const TOPIC = 'AI Agent 落地、社会观察、技术情报与知识库。'

test('首页刊头沿用站点主题文案', async () => {
  const page = await read('../../app/(site)/page.jsx')
  const heading = page.match(/<h1\b[\s\S]*?<\/h1>/)?.[0]
  assert.ok(heading?.includes(`zh="${TOPIC}"`))
})

test('site slogan sits under the footer topic line and stays out of the name lockup', async () => {
  const [footer, header, layout, css] = await Promise.all([
    read('../../app/(site)/components/SiteFooter.jsx'),
    read('../../app/(site)/components/SiteHeader.jsx'),
    read('../../app/layout.jsx'),
    read('../../app/globals.css'),
  ])

  const topicAt = footer.indexOf(TOPIC)
  const leadAt = footer.indexOf('和 AI 一起，重新定义：')
  const lineAt = footer.indexOf('内容的生产、分发、运营和消费！')
  assert.ok(topicAt >= 0, 'footer keeps the topic line')
  assert.ok(leadAt > topicAt, 'slogan follows the topic line')
  assert.ok(lineAt > leadAt, 'slogan keeps the four actions in the same sentence')
  const navAt = footer.indexOf('md:grid-cols-5')
  const identityAt = footer.indexOf('site-footer-identity')
  const statsAt = footer.indexOf('<SiteFooterTrafficStats')
  assert.ok(navAt >= 0 && identityAt > navAt && statsAt > identityAt, 'identity sits between nav and traffic stats')
  assert.match(footer, /site-footer-identity flex flex-wrap items-center justify-start/)
  assert.match(css, /\.site-footer-slogan \{[\s\S]*letter-spacing: 0\.12em/)
  assert.match(css, /@media \(min-width: 1024px\) \{[\s\S]*\.site-footer-slogan \{[\s\S]*white-space: nowrap/)
  assert.doesNotMatch(footer, /site-footer-slogan-line/)
  assert.match(footer, /site-footer-slogan/)
  assert.match(footer, /produced, distributed, operated, and consumed\./)
  assert.match(css, /\.site-footer-slogan \{[\s\S]*font-family: "Songti SC"/)
  assert.match(css, /\.site-footer-slogan::before/)
  assert.match(css, /\.site-footer-identity::before \{[\s\S]*radial-gradient/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(header, /涂阿燃 · 网络日志/)
  assert.doesNotMatch(header, /重新定义内容的生产/)
  assert.match(layout, /const SITE_DESCRIPTION = 'AI Agent 落地、社会观察、技术情报与知识库。'/)
  assert.doesNotMatch(layout, /重新定义内容的生产/)
})
