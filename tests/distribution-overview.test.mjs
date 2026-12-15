import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import * as progress from '../lib/distribution/progress.js'
import * as platforms from '../lib/distribution/platforms.js'

const require = createRequire(import.meta.url)
const { transform } = require('next/dist/build/swc')
const admin = new URL('../app/(admin)/', import.meta.url)

// 直接渲染后台使用的 JSX，包含真实的可折叠分区和平台计数逻辑。
async function loadJsx(file, dependencies) {
  const source = await readFile(new URL(file, admin), 'utf8')
  const { code } = await transform(source, {
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
    module: { type: 'commonjs' },
  })
  const loaded = { exports: {} }
  new Function('module', 'exports', 'require', code)(loaded, loaded.exports, (id) => dependencies[id] || require(id))
  return loaded.exports
}

const statusPill = await loadJsx('components/ui/StatusPill.jsx', {})
const collapsible = await loadJsx('components/ui/CollapsibleSection.jsx', { './StatusPill': statusPill })
const { ProgressFilters, PlatformProgress, DistributionHistory } = await loadJsx(
  'admin/article-distribution/DistributionOverview.jsx',
  {
    '../../components/ui/CollapsibleSection': collapsible,
    '../../components/ui/DataTable': await loadJsx('components/ui/DataTable.jsx', {}),
    '../../../../lib/content/contentClipboard': {},
    '../../../../lib/distribution/progress': progress,
    '../../../../lib/distribution/platforms': platforms,
  },
)
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props))
const text = (html) => html.replace(/<[^>]*>/g, '')

test('一篇同时有发布、审核和失败的文章，保留每种进度，不把审核计作已发', () => {
  const job = {
    status: 'partial',
    platformIds: ['juejin', 'zhihu', 'csdn', 'weibo'],
    results: [
      { platformId: 'juejin', status: 'published' },
      { platformId: 'zhihu', status: 'reviewing' },
      { platformId: 'csdn', status: 'failed' },
    ],
  }
  const row = text(render(PlatformProgress, { job }))
  for (const label of ['已发 1/4', '审核中 1', '失败 1', '待处理 1']) assert.ok(row.includes(label))
  assert.equal(text(render(PlatformProgress, { job, platform: 'zhihu' })), '已发 0/1审核中 1')
  const { progressCounts } = progress.filterDistributionProgress([job], {})
  const tabs = render(ProgressFilters, { counts: progressCounts, value: 'failed', shapeLabel: '文章' })
  assert.match(tabs, /aria-pressed="true"[^>]*>有失败/)
  assert.match(text(tabs), /全部文章1.*有失败1.*审核中1.*已有发布1/)
})

test('统计看板直接显示历史与补发表格，没有补发记录时不显示补发分区', () => {
  const history = { articleCount: 43, articles: { published: 0 }, platforms: { published: 67 }, backlog: [] }
  const empty = render(DistributionHistory, { history })
  assert.doesNotMatch(empty, /<details[^>]* open|译稿补发|尚未导入|平台项/)
  assert.match(empty, /43 条内容/)
  assert.match(empty, /按整篇归类.*平台结果数/)
  history.backlog.push({ id: 'one', title: '待补译稿', order: 1, url: '/articles/one', platforms: { zhihu: { status: 'failed' } }, remaining: ['zhihu'], complete: false })
  history.today = { day: '2026-12-15', jobId: 'one', claimed: false }
  const planned = render(DistributionHistory, { history })
  assert.equal(planned.match(/<table /g).length, 2)
  assert.match(planned, /今日可领取.*复制 Agent 核验指令/)
  history.today.claimed = true
  assert.match(render(DistributionHistory, { history }), /今日已领取/)
  assert.match(planned, /先查失败原因 · 知乎/)
  history.backlog.push({ ...history.backlog[0], id: 'two', order: 2 })
  history.backlog[0].complete = true
  const done = render(DistributionHistory, { history })
  assert.match(done, /今日已处理/)
  assert.doesNotMatch(done, /复制 Agent 核验指令|今日可领取/)
  history.backlog[1].complete = true
  assert.match(render(DistributionHistory, { history }), /全部已处理/)
  assert.match(planned, /已处理 0\/1 篇/)
  assert.match(planned, /待核验 · 知乎/)
})

test('任务台和统计看板独立，按选中的平台进度请求服务端分页', async () => {
  const panel = await readFile(new URL('admin/article-distribution/DistributionJobsPanel.jsx', admin), 'utf8')
  assert.match(panel, /initialShape = 'article'/)
  assert.match(panel, /shape: initialShape/)
  assert.match(panel, /className="!touch-auto"/)
  assert.match(panel, /cancelled \? '已取消' : '未回报'/)
  assert.match(panel, /params\.set\('progress', filters\.progress\)/)
  assert.match(panel, /setProgressCounts\(data\.progressCounts/)
  const client = await readFile(new URL('admin/article-distribution/ArticleDistributionClient.jsx', admin), 'utf8')
  assert.match(client, /label: '任务台' },\s*{ id: 'stats', label: '统计看板'/)
  assert.match(panel, /if \(dashboard\) return [\s\S]*<DistributionHistory[\s\S]*<ProgressFilters[\s\S]*<DataTable/)
  assert.match(panel, /selection\.selectedCount && !state\.loading/)
  assert.match(panel, /<PlatformProgress job=\{job\} platform=\{filters\.platform\}/)
  assert.doesNotMatch(panel, /全历史分发统计|尚未导入补发计划/)
})
