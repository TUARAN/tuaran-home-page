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
const { ProgressFilters, PlatformProgress, DistributionHistory, DistributionSummary } = await loadJsx(
  'admin/article-distribution/DistributionOverview.jsx',
  {
    '../../components/ui/DashboardMetric': await loadJsx('components/ui/DashboardMetric.jsx', {
      '../../../../lib/admin/adminIcons': await loadJsx('../../lib/admin/adminIcons.jsx', {}),
    }),
    '../../components/ui/CollapsibleSection': collapsible,
    '../../components/ui/DataTable': await loadJsx('components/ui/DataTable.jsx', {}),
    '../../../../lib/content/contentClipboard': {},
    '../../../../lib/distribution/progress': progress,
    '../../../../lib/distribution/platforms': platforms,
  },
)
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props))
const text = (html) => html.replace(/<[^>]*>/g, '')

test('一篇同时有发布、审核和失败的文章，审核并入已发布，失败仍单列', () => {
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
  for (const label of ['已发布 2/4', '失败 1', '待处理 1']) assert.ok(row.includes(label))
  assert.equal(text(render(PlatformProgress, { job, platform: 'zhihu' })), '已发布 1/1')
  const { progressCounts } = progress.filterDistributionProgress([job], {})
  const tabs = render(ProgressFilters, { counts: progressCounts, value: 'failed', shapeLabel: '文章' })
  assert.match(tabs, /aria-pressed="true"[^>]*>有失败/)
  assert.match(text(tabs), /全部文章1.*有失败1.*已有发布1/)
})

test('顶部摘要按五种状态区分整篇和平台，读取中不把未知显示为零', () => {
  const history = {
    articleCount: 53,
    articles: { failed: 24, pending: 14, reviewing: 0, published: 3, skipped: 0, cancelled: 12 },
    platforms: { failed: 72, pending: 117, reviewing: 0, published: 101, skipped: 1, cancelled: 36 },
  }
  const html = render(DistributionSummary, { history, updatedAt: Date.now() })
  assert.match(html, /grid-cols-2.*md:grid-cols-5/)
  assert.equal(html.match(/<svg/g).length, 5)
  assert.match(text(html), /53 条内容.*失败24平台结果 72.*待处理14平台结果 117.*已发布3平台结果 101.*跳过0平台结果 1.*取消12平台结果 36/)
  assert.match(text(render(DistributionSummary, { loading: true })), /正在同步.*已发布—平台结果 —/)
  assert.match(text(render(DistributionSummary, { history, error: true })), /同步失败.*上次数据.*已发布3平台结果 101/)
})

test('核验与补发只保留补发表格和口径，空计划明确提示', () => {
  const history = { backlog: [] }
  const empty = render(DistributionHistory, { history })
  assert.match(empty, /暂无译稿补发计划/)
  assert.doesNotMatch(empty, /全历史分发统计|执行者表现/)
  history.backlog.push({ id: 'one', title: '待补译稿', order: 1, url: '/articles/one', platforms: { zhihu: { status: 'failed' } }, remaining: ['zhihu'], complete: false })
  history.today = { day: '2026-12-15', jobId: 'one', claimed: false }
  const planned = render(DistributionHistory, { history })
  assert.equal(planned.match(/<table /g).length, 1)
  assert.match(planned, /今日可领取.*复制 Agent 核验指令/)
  history.today.claimed = true
  assert.match(render(DistributionHistory, { history }), /今日已领取/)
  assert.match(planned, /href="\?tab=jobs&amp;scope=catchup(&amp;batch=[^"]+)?">查看任务/)
  history.backlog.push({ ...history.backlog[0], id: 'two', order: 2 })
  history.backlog[0].complete = true
  const done = render(DistributionHistory, { history })
  assert.match(done, /今日已处理/)
  assert.doesNotMatch(done, /复制 Agent 核验指令|今日可领取/)
  history.backlog[1].complete = true
  assert.match(render(DistributionHistory, { history }), /展开已完成批次（1）/)
  assert.match(planned, /已处理 0\/1 篇/)
  const batch = render(DistributionHistory, { history: { ...history, backlog: Array.from({ length: 10 }, (_, i) => ({
    ...history.backlog[0], id: String(i), complete: i === 0, adminNote: '仅在任务台显示',
  })) } })
  assert.equal(batch.match(/<tr[ >]/g).length, 2)
  assert.match(text(batch), /已处理 1\/10 篇.*剩余 9 篇/)
  assert.doesNotMatch(batch, /待补译稿|仅在任务台显示|平台进度|待核验 · 知乎/)
})

test('补发批次共用表头，按行展示进度和任务入口，仅今日批次可复制核验指令', () => {
  const history = {
    today: { day: '2026-12-22', batchId: 'second', jobId: 'today', claimed: true },
    catchupBatches: [
      { id: 'first', title: '首批', note: '首批备注', items: [{ complete: true }, { id: 'today' }] },
      { id: 'second', title: '积压译稿', items: [{ id: 'today' }] },
      { id: 'past', title: '历史批次', items: [{ complete: true }] },
    ],
  }
  const html = render(DistributionHistory, { history })
  assert.equal(html.match(/<table /g).length, 1)
  assert.equal(html.match(/<thead>/g).length, 1)
  const rows = html.match(/<tr[^>]*>.*?<\/tr>/g)
  assert.equal(rows.length, 3)
  assert.match(text(rows[0]), /任务状态整体进度剩余下一步操作/)
  assert.match(rows[1], /首批.*<details.*首批备注.*1\/2 篇 · 50%.*队列首位.*batch=first/)
  assert.doesNotMatch(rows[1], /复制 Agent/)
  assert.match(rows[2], /积压译稿.*0\/1 篇 · 0%.*今日已领取.*batch=second.*复制 Agent/)
  assert.match(html, /aria-expanded="false".*展开已完成批次（1）/)
  assert.doesNotMatch(html, /历史批次/)
})

test('任务台和核验与补发独立，按选中的平台进度请求服务端分页', async () => {
  const panel = await readFile(new URL('admin/article-distribution/DistributionJobsPanel.jsx', admin), 'utf8')
  assert.match(panel, /initialShape = 'article'/)
  assert.match(panel, /shape: initialShape/)
  assert.match(panel, /className="!touch-auto"/)
  assert.match(panel, /cancelled \? '已取消' : '未回报'/)
  assert.match(panel, /params\.set\('progress', filters\.progress\)/)
  assert.match(panel, /setProgressCounts\(data\.progressCounts/)
  const client = await readFile(new URL('admin/article-distribution/ArticleDistributionClient.jsx', admin), 'utf8')
  assert.match(client, /label: '任务台' },\s*{ id: 'stats', label: '核验与补发'/)
  assert.match(client, /<DistributionSummary[\s\S]*role="tablist"/)
  assert.match(client, /label: '核验与补发' },\s*{ id: 'feedback', label: 'Agent执行反馈'/)
  assert.match(panel, /dashboard === 'feedback' \? <ExecutorStats.* : <DistributionHistory/)
  assert.match(panel, /const EXECUTOR_PAGE_SIZE = 5/)
  assert.match(panel, /function ExecutorStats[\s\S]*<AdminPagination[\s\S]*limit=\{EXECUTOR_PAGE_SIZE\}/)
  assert.doesNotMatch(panel, /<Disclosure title="执行者表现"/)
  assert.match(panel, /if \(dashboard\) return [\s\S]*<DistributionHistory[\s\S]*<ProgressFilters[\s\S]*<DataTable/)
  assert.match(panel, /selection\.selectedCount && !state\.loading/)
  assert.match(panel, /<PlatformProgress job=\{job\} platform=\{filters\.platform\}/)
  assert.doesNotMatch(panel, /全历史分发统计|尚未导入补发计划/)
})
