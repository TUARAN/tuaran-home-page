import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { weeklyEdition, writingDayFiles } from '../../lib/admin/creationDesks.js'
import { getWorkspaceHubProps } from '../../lib/admin/adminRoutes.js'

test('自动化中心任务总览只保留任务池，两项创作入口均有独立鉴权页面', async () => {
  const links = getWorkspaceHubProps('/admin/automation').sections.flatMap(section => section.items)
  assert.deepEqual(links.map(item => item.href).filter(href => href.startsWith('/admin/ops') || href === '/admin/planning'), ['/admin/planning'])
  for (const [name, slug] of [['每日生文', 'daily-writing'], ['前端周刊', 'frontend-weekly']]) {
    const path = '/admin/' + slug
    assert.equal(links.find(link => link.title === name).href, path)
    const page = await readFile(new URL('../../app/(admin)' + path + '/page.jsx', import.meta.url), 'utf8')
    assert.match(page, /<AdminPageGate/)
    assert.ok(page.includes('returnTo="' + path + '"'))
    assert.doesNotMatch(page, /redirect\(|\/admin\/ops/)
  }
})

test('按稿件文件日期保留全来源与真实审批状态，不估算 Grokbot 完成数', () => {
  const files = ['a', 'b', 'c'].map((slug, i) => {
    const filename = '2026-12-' + (i === 2 ? '22' : '23') + '-' + slug + '.md'
    return { filename, sourcePath: 'research/topics/' + filename, slug }
  })
  const queue = { files, pending: [{ ...files[0], title: '修改稿', reason: 'updated' }] }
  assert.deepEqual(writingDayFiles(queue, '2026-12-23').map(item => [item.title, item.reason]), [['修改稿', 'updated'], ['b', 'published']])
  assert.deepEqual(writingDayFiles(queue, '2026-12-21'), [])
})

test('周刊按期号而非返回顺序选择，未知期号和未接入数据不回填最新期', () => {
  const index = { issues: [{ id: 9 }, { id: 11 }, { id: 10 }] }
  assert.equal(weeklyEdition(index).issue.id, 11)
  assert.equal(weeklyEdition(index, '9').issue.id, 9)
  assert.equal(weeklyEdition(index, '12').issue, null)
  assert.deepEqual(weeklyEdition(null).editions, [])
})
