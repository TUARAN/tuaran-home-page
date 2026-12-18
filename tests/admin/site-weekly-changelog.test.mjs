import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildSiteWeeklyChangelogSnapshot,
  changelogWeekKeyForSiteWeek,
  previousShanghaiSiteWeek,
  shanghaiMondayStart,
} from '../../lib/admin/siteWeeklyChangelog.mjs'
import { getChangelogRating } from '../../lib/automation/changelogRatings.js'

test('previous Shanghai site week is seven days ending on this Monday', () => {
  const now = Date.UTC(2026, 11, 18, 10, 0, 0)
  const window = previousShanghaiSiteWeek(now)
  assert.equal(window.startKey, '2026-12-07')
  assert.equal(window.endKey, '2026-12-13')
  assert.equal(window.rangeLabel, '12/07—12/13')
})

test('changelog week key resolves by overlapping update-log range', () => {
  const now = Date.UTC(2026, 11, 18, 10, 0, 0)
  const { periodStart, periodEnd } = previousShanghaiSiteWeek(now)
  assert.equal(changelogWeekKeyForSiteWeek({ periodStart, periodEnd }), '2026-W50')
})

test('site weekly snapshot includes changelog rating when scored', () => {
  const snapshot = buildSiteWeeklyChangelogSnapshot(Date.UTC(2026, 11, 18, 10, 0, 0))
  assert.ok(snapshot.week)
  assert.ok(snapshot.rating, `expected rating for ${snapshot.week}`)
  assert.equal(getChangelogRating(snapshot.week)?.note, snapshot.rating.note)
})