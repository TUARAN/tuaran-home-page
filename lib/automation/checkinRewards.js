const DAY_MS = 24 * 60 * 60 * 1000

export const CHECKIN_TIMEZONE_OFFSET_MINUTES = 8 * 60
export const CHECKIN_WEEKLY_BONUSES = Object.freeze({ 3: 5, 7: 15 })
/** 连续满 N 天的一次性加码（与当周第 7 天奖励可叠加）。 */
export const CHECKIN_STREAK_MILESTONES = Object.freeze({ 21: 30, 30: 50 })
/** @deprecated 使用 CHECKIN_WEEKLY_BONUSES */
export const CHECKIN_BONUSES = CHECKIN_WEEKLY_BONUSES

/** Sign-in days follow China Standard Time so the public copy and ledger agree. */
export function checkinDayKey(now = Date.now()) {
  const shifted = Number(now) + CHECKIN_TIMEZONE_OFFSET_MINUTES * 60 * 1000
  return new Date(shifted).toISOString().slice(0, 10)
}

export function shiftDayKey(dayKey, amount) {
  const base = Date.parse(`${dayKey}T00:00:00Z`)
  if (!Number.isFinite(base)) return ''
  return new Date(base + Number(amount || 0) * DAY_MS).toISOString().slice(0, 10)
}

/** 补签只开放近七日视图里的过去六天；当天仍应走正常签到。 */
export function canMakeupCheckin(dayKey, today = checkinDayKey()) {
  const target = String(dayKey || '')
  const currentKey = String(today || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(target) || !/^\d{4}-\d{2}-\d{2}$/.test(currentKey)) return false
  const day = Date.parse(`${target}T00:00:00Z`)
  const current = Date.parse(`${currentKey}T00:00:00Z`)
  if (!Number.isFinite(day) || !Number.isFinite(current)) return false
  if (new Date(day).toISOString().slice(0, 10) !== target) return false
  const daysAgo = Math.round((current - day) / DAY_MS)
  return daysAgo >= 1 && daysAgo <= 6
}

export function calculateCheckinStreak(dayKeys, today = checkinDayKey()) {
  const days = new Set((dayKeys || []).map((value) => String(value || '').trim()).filter(Boolean))
  let streak = 0
  while (days.has(shiftDayKey(today, -streak))) streak += 1
  return streak
}

export function rewardForStreak(streak) {
  const n = Math.max(0, Math.trunc(Number(streak) || 0))
  if (!n) {
    return { cycleDay: 0, bonus: 0, weeklyBonus: 0, streakBonus: 0, streakMilestone: 0 }
  }
  const cycleDay = ((n - 1) % 7) + 1
  const weeklyBonus = CHECKIN_WEEKLY_BONUSES[cycleDay] || 0
  const streakBonus = CHECKIN_STREAK_MILESTONES[n] || 0
  return { cycleDay, bonus: weeklyBonus + streakBonus, weeklyBonus, streakBonus, streakMilestone: streakBonus ? n : 0 }
}

export function nextCheckinMilestone(streak) {
  const n = Math.max(0, Math.trunc(Number(streak) || 0))
  const cycleDay = n ? ((n - 1) % 7) + 1 : 0
  const candidates = []

  if (cycleDay < 3) {
    candidates.push({
      type: 'weekly',
      day: 3,
      remaining: 3 - cycleDay,
      bonus: CHECKIN_WEEKLY_BONUSES[3],
    })
  } else if (cycleDay < 7) {
    candidates.push({
      type: 'weekly',
      day: 7,
      remaining: 7 - cycleDay,
      bonus: CHECKIN_WEEKLY_BONUSES[7],
    })
  } else {
    candidates.push({
      type: 'weekly',
      day: 3,
      remaining: 3,
      bonus: CHECKIN_WEEKLY_BONUSES[3],
    })
  }

  for (const [days, bonus] of Object.entries(CHECKIN_STREAK_MILESTONES)) {
    const target = Number(days)
    if (n < target) {
      candidates.push({
        type: 'streak',
        day: target,
        remaining: target - n,
        bonus,
      })
    }
  }

  candidates.sort((a, b) => {
    if (a.remaining !== b.remaining) return a.remaining - b.remaining
    if (a.type !== b.type) return a.type === 'streak' ? -1 : 1
    return b.bonus - a.bonus
  })
  return candidates[0] || { type: 'weekly', day: 3, remaining: 3, bonus: CHECKIN_WEEKLY_BONUSES[3] }
}

export function daysBetween(fromKey, toKey) {
  const from = Date.parse(`${fromKey}T00:00:00Z`)
  const to = Date.parse(`${toKey}T00:00:00Z`)
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0
  return Math.round((to - from) / DAY_MS)
}

export function monthBounds(dayKey) {
  const [year, month] = String(dayKey || '')
    .slice(0, 7)
    .split('-')
    .map(Number)
  if (!year || !month) {
    return { year: 0, month: 0, first: '', last: '' }
  }
  const first = `${year}-${String(month).padStart(2, '0')}-01`
  const nextMonth =
    month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`
  const last = shiftDayKey(nextMonth, -1)
  return { year, month, first, last }
}

/** 今日未写入账本时，用已签日期推算「签完今天」后的连续天数。 */
export function streakAfterSigningTodayFromKeys(dayKeys, today = checkinDayKey()) {
  const days = new Set((dayKeys || []).map((value) => String(value || '').trim()).filter(Boolean))
  let streak = 1
  let cursor = shiftDayKey(today, -1)
  while (days.has(cursor)) {
    streak += 1
    cursor = shiftDayKey(cursor, -1)
  }
  return streak
}

export function formatCheckinRuleLine(dailyBase = 5) {
  const base = Math.max(0, Math.trunc(Number(dailyBase) || 0))
  const streakParts = Object.entries(CHECKIN_STREAK_MILESTONES)
    .map(([days, bonus]) => `连续满 ${days} 天再 +${bonus}`)
    .join('、')
  return `每日基础 ${base} 燃币；每七天一轮，第 3 天 +${CHECKIN_WEEKLY_BONUSES[3]}、第 7 天 +${CHECKIN_WEEKLY_BONUSES[7]}；${streakParts}。断签后连续天数重新计算。`
}

/**
 * 当月签到日历：已领实线圈，今日起若连续签到则未来日期虚线圈并标注预计总额。
 */
export function buildCheckinMonthCalendar(dayKeys, today = checkinDayKey(), dailyBase = 5, makeupDays = null) {
  const checked = new Set((dayKeys || []).map(String))
  const makeup = makeupDays instanceof Set ? makeupDays : new Set()
  const { year, month, first, last } = monthBounds(today)
  if (!first || !last) {
    return { year, month, today, leadBlanks: 0, days: [], dailyBase }
  }

  const streakIfSignToday = checked.has(today)
    ? calculateCheckinStreak([...checked], today)
    : streakAfterSigningTodayFromKeys([...checked], today)

  const days = []
  for (let cursor = first; cursor <= last; cursor = shiftDayKey(cursor, 1)) {
    const isToday = cursor === today
    const isChecked = checked.has(cursor)
    const isPast = cursor < today
    const isFuture = cursor > today
    let state = 'empty'
    let totalReward = 0

    if (isChecked) {
      const streak = calculateCheckinStreak([...checked], cursor)
      totalReward = Math.max(0, Math.trunc(Number(dailyBase) || 0)) + rewardForStreak(streak).bonus
      state = 'claimed'
    } else if (isToday || isFuture) {
      const ahead = daysBetween(today, cursor)
      const projectedStreak = streakIfSignToday + ahead
      totalReward =
        Math.max(0, Math.trunc(Number(dailyBase) || 0)) + rewardForStreak(projectedStreak).bonus
      state = 'projected'
    } else if (isPast) {
      state = 'missed'
    }

    days.push({
      day: cursor,
      isToday,
      checked: isChecked,
      madeUp: makeup.has(cursor),
      state,
      totalReward,
    })
  }

  const leadBlanks = new Date(Date.parse(`${first}T12:00:00Z`)).getUTCDay()
  return { year, month, today, leadBlanks, days, dailyBase: Math.max(0, Math.trunc(Number(dailyBase) || 0)) }
}

/** 签到成功但月历仍是领取前的预计圈时，把今天收成已领实线圈。 */
export function claimTodayOnCalendar(month, gained = 0) {
  if (!month?.days?.length) return month
  let changed = false
  const reward = Math.max(0, Math.trunc(Number(gained) || 0))
  const days = month.days.map((item) => {
    if (!item?.isToday || item.state === 'claimed') return item
    changed = true
    return {
      ...item,
      checked: true,
      state: 'claimed',
      totalReward: reward > 0 ? reward : item.totalReward,
    }
  })
  return changed ? { ...month, days } : month
}

export function buildCheckinWeek(dayKeys, today = checkinDayKey()) {
  const checked = new Set((dayKeys || []).map(String))
  return Array.from({ length: 7 }, (_, index) => {
    const day = shiftDayKey(today, index - 6)
    return { day, checked: checked.has(day), today: day === today }
  })
}

/** 签到页状态文案：连续天数与累计天数。 */
export function formatCheckinStatusNote({ streak, totalDays } = {}) {
  const streakDays = Math.max(0, Math.trunc(Number(streak) || 0))
  const total = Math.max(0, Math.trunc(Number(totalDays) || 0))
  const parts = []
  if (streakDays > 0) parts.push(`已连续 ${streakDays} 天`)
  if (total > 0) parts.push(`累计签到 ${total} 天`)
  return parts.length ? `${parts.join('，')}。` : ''
}

/** 未签今天时，用近七日视图推算「签完今天」后的连续天数。 */
export function streakAfterSigningToday(week = []) {
  if (!Array.isArray(week) || !week.length) return 1
  let n = 1
  for (let i = week.length - 2; i >= 0; i -= 1) {
    if (week[i]?.checked) n += 1
    else break
  }
  return n
}

/**
 * 引导用户连续回访：明天预计到账、下个节点还差几天。
 * checkedInToday=false 时 streak 可能为 0（今日未写入账本），需结合 week 推算。
 */
export function buildCheckinRewardOutlook({
  streak = 0,
  week = [],
  checkedInToday = true,
  dailyBase = 5,
  nextMilestone: inputMilestone = null,
} = {}) {
  const base = Math.max(0, Math.trunc(Number(dailyBase) || 0))
  const effectiveStreak = checkedInToday
    ? Math.max(0, Math.trunc(Number(streak) || 0))
    : streakAfterSigningToday(week)

  const tomorrowStreak = effectiveStreak + 1
  const tomorrowBonus = rewardForStreak(tomorrowStreak).bonus
  const tomorrowTotal = base + tomorrowBonus
  const milestone = inputMilestone || nextCheckinMilestone(effectiveStreak)

  const milestoneLabel =
    milestone.remaining > 0
      ? milestone.type === 'streak'
        ? milestone.remaining === 1
          ? `明天满连续 ${milestone.day} 天，额外 +${milestone.bonus} 燃币`
          : `再连续 ${milestone.remaining} 天满 ${milestone.day} 天，可额外 +${milestone.bonus} 燃币`
        : milestone.remaining === 1
          ? `明天满连续第 ${milestone.day} 天，额外 +${milestone.bonus} 燃币`
          : `再连续 ${milestone.remaining} 天（本周期第 ${milestone.day} 天）可额外 +${milestone.bonus} 燃币`
      : ''

  const ruleLine = formatCheckinRuleLine(base)

  const tomorrowLine =
    tomorrowBonus > 0
      ? `明天打开本页签到，预计可领 ${tomorrowTotal} 燃币（每日 ${base} + 连续奖励 +${tomorrowBonus}）`
      : `明天打开本页签到，可领每日 ${base} 燃币`

  return {
    dailyBase: base,
    effectiveStreak,
    tomorrowTotal,
    tomorrowBonus,
    tomorrowLine,
    milestone,
    milestoneLabel,
    ruleLine,
  }
}
