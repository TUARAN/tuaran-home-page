import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('总览 API 返回今日阅读与用户排行', async () => {
  const route = await readFile(new URL('../../app/api/admin/overview/route.js', import.meta.url), 'utf8')
  const dashboard = await readFile(
    new URL('../../app/(admin)/admin/AdminDashboardClient.jsx', import.meta.url),
    'utf8',
  )
  assert.match(route, /loadOverviewTodayRankings/)
  assert.match(route, /today:\s*todayRankings/)
  assert.match(dashboard, /today\?\.topContent/)
  assert.match(dashboard, /today\?\.topReaders/)
  assert.match(dashboard, /today\?\.topLoggedInReaders/)
  assert.match(dashboard, /today\?\.audience/)
  assert.match(dashboard, /今日阅读与读者/)
  assert.match(dashboard, /今日读者/)
  assert.match(dashboard, /今日登录/)
  assert.match(dashboard, /活跃游客/)
  assert.match(dashboard, /visitor\.type !== 'user'/)
  assert.match(dashboard, /ActiveReadersList/)
  assert.match(dashboard, /todayLoggedInReaders/)
  assert.match(dashboard, /todayGuestReaders/)
  const loginAt = dashboard.indexOf('title="今日登录"')
  const guestAt = dashboard.indexOf('title="活跃游客"')
  assert.ok(loginAt >= 0 && guestAt > loginAt, '登录用户排在活跃游客前面')
  assert.match(dashboard, /content-weekly\?days=1#reading/)
  assert.match(dashboard, /内容日报详情/)
})

test('今日阅读快照由总览与内容周报共用', async () => {
  const weeklyRoute = await readFile(new URL('../../app/api/admin/content-weekly/route.js', import.meta.url), 'utf8')
  const todayModule = await readFile(new URL('../../lib/admin/readingTodayAnalytics.mjs', import.meta.url), 'utf8')
  assert.match(weeklyRoute, /loadTodayQualifiedReadingSnapshot/)
  assert.match(todayModule, /getTodayUnlockCountsForUsers/)
  assert.match(todayModule, /topLoggedInReaders/)
  assert.match(todayModule, /type: 'user'/)
  assert.match(todayModule, /visitor_type = \?3/)
  assert.match(todayModule, /mapAudienceBreakdown/)
})