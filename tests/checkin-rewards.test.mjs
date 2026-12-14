import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

import {
  buildCheckinMonthCalendar,
  claimTodayOnCalendar,
  buildCheckinWeek,
  canMakeupCheckin,
  calculateCheckinStreak,
  checkinDayKey,
  buildCheckinRewardOutlook,
  formatCheckinRuleLine,
  formatCheckinStatusNote,
  nextCheckinMilestone,
  rewardForStreak,
  streakAfterSigningToday,
} from '../lib/automation/checkinRewards.js'

test('check-in day switches at China Standard Time midnight', () => {
  assert.equal(checkinDayKey(Date.parse('2026-09-29T15:59:59Z')), '2026-09-29')
  assert.equal(checkinDayKey(Date.parse('2026-09-29T16:00:00Z')), '2026-09-30')
})

test('streak counts backwards from today and stops at a gap', () => {
  assert.equal(calculateCheckinStreak(['2026-09-29', '2026-09-28', '2026-09-27'], '2026-09-29'), 3)
  assert.equal(calculateCheckinStreak(['2026-09-29', '2026-09-27'], '2026-09-29'), 1)
})

test('three-day and seven-day milestones repeat in weekly cycles', () => {
  assert.deepEqual(rewardForStreak(3), {
    cycleDay: 3,
    bonus: 5,
    weeklyBonus: 5,
    streakBonus: 0,
    streakMilestone: 0,
  })
  assert.deepEqual(rewardForStreak(7), {
    cycleDay: 7,
    bonus: 15,
    weeklyBonus: 15,
    streakBonus: 0,
    streakMilestone: 0,
  })
  assert.deepEqual(rewardForStreak(10), {
    cycleDay: 3,
    bonus: 5,
    weeklyBonus: 5,
    streakBonus: 0,
    streakMilestone: 0,
  })
  assert.deepEqual(rewardForStreak(21), {
    cycleDay: 7,
    bonus: 45,
    weeklyBonus: 15,
    streakBonus: 30,
    streakMilestone: 21,
  })
  assert.deepEqual(nextCheckinMilestone(3), { type: 'weekly', day: 7, remaining: 4, bonus: 15 })
  assert.deepEqual(nextCheckinMilestone(20), { type: 'streak', day: 21, remaining: 1, bonus: 30 })
})

test('rule line mentions weekly and long streak bonuses', () => {
  const line = formatCheckinRuleLine(5)
  assert.match(line, /第 3 天 \+5/)
  assert.match(line, /连续满 21 天再 \+30/)
  assert.match(line, /连续满 30 天再 \+50/)
})

test('month calendar marks claimed days solid and upcoming days projected', () => {
  const today = '2026-09-29'
  const month = buildCheckinMonthCalendar(['2026-09-28', '2026-09-29'], today, 5)
  const day28 = month.days.find((item) => item.day === '2026-09-28')
  const day29 = month.days.find((item) => item.day === '2026-09-29')
  const day30 = month.days.find((item) => item.day === '2026-09-30')
  assert.equal(day28.state, 'claimed')
  assert.equal(day28.totalReward, 5)
  assert.equal(day29.state, 'claimed')
  assert.equal(day30.state, 'projected')
  assert.ok(day30.totalReward >= 5)
})

test('awarded check-in seals today when the calendar is still a projection', () => {
  const month = buildCheckinMonthCalendar(['2026-12-09', '2026-12-10'], '2026-12-11', 5)
  const before = month.days.find((item) => item.day === '2026-12-11')
  assert.equal(before.state, 'projected')

  const sealed = claimTodayOnCalendar(month, 10)
  const today = sealed.days.find((item) => item.day === '2026-12-11')
  assert.equal(today.state, 'claimed')
  assert.equal(today.checked, true)
  assert.equal(today.totalReward, 10)
  assert.equal(claimTodayOnCalendar(sealed, 10), sealed)
})

test('reward outlook highlights tomorrow payout and next milestone', () => {
  const week = buildCheckinWeek(['2026-09-28', '2026-09-29'], '2026-09-29')
  assert.equal(streakAfterSigningToday(week), 2)
  const afterDay2 = buildCheckinRewardOutlook({ streak: 2, week, checkedInToday: true, dailyBase: 5 })
  assert.match(afterDay2.tomorrowLine, /预计可领 10 燃币/)
  assert.match(afterDay2.milestoneLabel, /连续第 3 天.*\+5/)

  const beforeDay7 = buildCheckinRewardOutlook({ streak: 6, week, checkedInToday: true, dailyBase: 5 })
  assert.match(beforeDay7.tomorrowLine, /预计可领 20 燃币/)
  assert.match(beforeDay7.milestoneLabel, /连续第 7 天.*\+15/)

  const beforeToday = buildCheckinRewardOutlook({
    streak: 0,
    week: week.map((d) => ({ ...d, checked: d.day === '2026-09-28' })),
    checkedInToday: false,
    dailyBase: 5,
  })
  assert.equal(beforeToday.effectiveStreak, 2)
  assert.match(beforeToday.tomorrowLine, /预计可领 10 燃币/)
})

test('status note combines streak and cumulative totals', () => {
  assert.equal(formatCheckinStatusNote({ streak: 2, totalDays: 18 }), '已连续 2 天，累计签到 18 天。')
  assert.equal(formatCheckinStatusNote({ streak: 0, totalDays: 3 }), '累计签到 3 天。')
  assert.equal(formatCheckinStatusNote({ streak: 0, totalDays: 0 }), '')
})

test('week view includes today and checked state', () => {
  const week = buildCheckinWeek(['2026-09-28', '2026-09-29'], '2026-09-29')
  assert.equal(week.length, 7)
  assert.deepEqual(week.at(-1), { day: '2026-09-29', checked: true, today: true })
})

test('make-up is limited to the previous six calendar days', () => {
  assert.equal(canMakeupCheckin('2026-09-28', '2026-09-29'), true)
  assert.equal(canMakeupCheckin('2026-09-23', '2026-09-29'), true)
  assert.equal(canMakeupCheckin('2026-09-22', '2026-09-29'), false)
  assert.equal(canMakeupCheckin('2026-09-29', '2026-09-29'), false)
  assert.equal(canMakeupCheckin('2026-09-30', '2026-09-29'), false)
})

test('make-up card is seeded as a live digital reward with its own ledger', async () => {
  const migration = await readFile(new URL('../migrations/0106_checkin_makeup_cards.sql', import.meta.url), 'utf8')
  assert.match(migration, /checkin_makeup_card_ledger/)
  assert.match(migration, /checkin_makeups/)
  assert.match(migration, /'checkin-makeup-card'/)
  assert.match(migration, /'30',?\s*'digital'|30, 'digital'/)
})

test('visit check-in uses shared flow and publishing habit stays archived', async () => {
  const [checkinPage, checkinClient, checkinApi, visitFlow, challengePolicy, nextConfig, publishingApi, pointsSource, calendar] = await Promise.all([
    readFile(new URL('../app/(site)/checkin/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/checkin/CheckinVisitClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/api/points/checkin/route.js', import.meta.url), 'utf8'),
    readFile(new URL('../lib/ledger/checkinVisit.js', import.meta.url), 'utf8'),
    readFile(new URL('../lib/ledger/checkinChallengePolicy.js', import.meta.url), 'utf8'),
    readFile(new URL('../next.config.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/api/publishing-checkins/route.js', import.meta.url), 'utf8'),
    readFile(new URL('../lib/ledger/points.js', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/checkin/CheckinMonthCalendar.jsx', import.meta.url), 'utf8'),
  ])
  assert.doesNotMatch(checkinClient, /CheckinWeekStrip/)
  assert.match(checkinClient, /CheckinMonthCalendar/)
  assert.match(checkinClient, /\/api\/points\/checkin/)
  assert.match(checkinClient, /重新验证并签到/)
  assert.match(checkinApi, /runVisitCheckin/)
  assert.match(checkinApi, /verifyTurnstileToken/)
  assert.match(visitFlow, /hasCheckedInToday/)
  assert.match(visitFlow, /month: result\.month/)
  assert.match(visitFlow, /totalDays: result\.totalDays/)
  assert.match(visitFlow, /CHECKIN_RATE_LIMITS\.userDay/)
  assert.match(checkinClient, /celebrateToday/)
  assert.match(calendar, /checkin-ring-close/)
  assert.match(calendar, /RING_GAP = Number\(\(RING_PERIOD - RING_DASH\)/)
  assert.match(challengePolicy, /points:checkin:user:day/)
  assert.doesNotMatch(nextConfig, /source: '\/checkin', destination: '\/ranbi'/)
  assert.match(nextConfig, /source: '\/checkin\/publishing', destination: '\/checkin'/)
  assert.match(publishingApi, /status: 410/)
  assert.match(pointsSource, /id: 'checkin'[\s\S]*status: 'live'/)
})

test('gift shop seeds the signed Programmer Growth Notes reward', async () => {
  const migration = await readFile(new URL('../migrations/0107_seed_signed_programmer_growth_notes.sql', import.meta.url), 'utf8')

  assert.match(migration, /'programmer-growth-notes-signed'/)
  assert.match(migration, /'作者亲笔签名《程序员成长手记》'/)
  assert.match(migration, /\b200\b/)
  assert.match(migration, /'physical'/)
  assert.match(migration, /\n\s+-1,\n\s+1,\n\s+1,/)
})
