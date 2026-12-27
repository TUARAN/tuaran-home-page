import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { summarizePlatformDashboard, summarizePlatformMonitor } from '../../lib/x/workbench/platformDashboard.mjs'

const source = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8')

test('平台看板投影保留未上报空值，并汇总账号、在线实例和今日动作', () => {
  const platform = { id: 'zhihu', label: '知乎', intro: '知乎平台' }
  const summary = summarizePlatformMonitor(platform, {
    ok: true,
    selectedDate: '2026-12-26',
    accounts: ['c713'],
    devices: [{ online: true, lastSeenAt: 1200 }, { online: false, lastSeenAt: 900 }],
    tasks: [
      { task: 'zhihu-like', label: '点赞内容', success: 9, failed: 1, limited: 0, skipped: 0 },
      { task: 'zhihu-comment', label: '评论内容', success: 0, failed: 2, limited: 1, skipped: 0 },
      { task: 'zhihu-follow', label: '关注作者', success: 0, failed: 0, limited: 0, skipped: 0 },
    ],
    accountProfiles: [
      { followers: 10, following: 20 },
      { followers: 5, following: null },
    ],
  })
  assert.equal(summary.ok, true)
  assert.equal(summary.accounts, 1)
  assert.equal(summary.devices, 2)
  assert.equal(summary.online, 1)
  assert.equal(summary.success, 9)
  assert.equal(summary.failed, 3)
  assert.equal(summary.limited, 1)
  assert.equal(summary.skipped, 0)
  assert.equal(summary.profiles, 2)
  assert.equal(summary.followers, 15)
  assert.equal(summary.following, 20)
  assert.equal(summary.selectedDate, '2026-12-26')
  assert.equal(summary.lastSeenAt, 1200)
  assert.deepEqual(summary.topTasks.map((item) => [item.task, item.total]), [['zhihu-like', 10], ['zhihu-comment', 3]])

  const missing = summarizePlatformMonitor({ id: 'toutiao', label: '今日头条' }, { ok: false, error: 'NETWORK' })
  assert.equal(missing.ok, false)
  assert.equal(missing.accounts, null)
  assert.equal(missing.success, null)
  assert.equal(missing.followers, null)
  assert.deepEqual(missing.topTasks, [])

  const totals = summarizePlatformDashboard([summary, missing])
  assert.deepEqual(totals, { platforms: 2, ready: 1, accounts: 1, devices: 2, online: 1, success: 9, failed: 3, skipped: 0, limited: 1, profiles: 2 })
  assert.equal(summarizePlatformDashboard([missing]).ready, 0)
})

test('大互动智能体在平台目录前接入全平台实时看板，不放在大互动理论', async () => {
  const [chapters, book, workbench, component, css] = await Promise.all([
    source('app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx'),
    source('lib/interaction/interactionBook.mjs'),
    source('app/(x)/x-workbench/WorkbenchClient.jsx'),
    source('app/(x)/x-workbench/PlatformDataBoard.jsx'),
    source('app/(x)/x-workbench/platformDataBoard.module.css'),
  ])
  assert.doesNotMatch(chapters, /PlatformDataBoard|platform-data-board/)
  assert.doesNotMatch(book, /platform-data-board|全平台数据看板/)
  assert.match(workbench, /import PlatformDataBoard from '\.\/PlatformDataBoard'/)
  assert.ok(workbench.indexOf('<PlatformDataBoard />') > 0)
  assert.ok(workbench.indexOf('<PlatformDataBoard />') < workbench.indexOf('<section id="platforms"'))
  assert.ok(workbench.indexOf('<PlatformDataBoard />') < workbench.indexOf('<PlatformPicker'))
  assert.match(component, /WORKBENCH_PLATFORMS/)
  assert.match(component, /\/api\/x-workbench\/monitor/)
  assert.match(component, /summarizePlatformDashboard/)
  assert.match(component, /echarts\/core/)
  assert.match(component, /确认成功/)
  assert.match(component, /未上报显示「—」，不按 0 计算/)
  assert.match(component, /fetch\(/)
  assert.match(component, /setInterval/)
  assert.match(component, /id="platform-data-board"/)
  assert.match(component, /aria-label="全平台实时数据看板"/)
  assert.match(component, /getPropertyValue\('--ink'\)/)
  assert.match(css, /\.totals[\s\S]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/)
  assert.match(css, /var\(--ink\)/)
  assert.doesNotMatch(css, /--site-/)
  assert.match(css, /@media \(max-width: 760px\)/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
})
