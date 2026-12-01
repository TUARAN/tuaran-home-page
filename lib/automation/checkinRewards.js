const DAY_MS = 24 * 60 * 60 * 1000

export const CHECKIN_TIMEZONE_OFFSET_MINUTES = 8 * 60
export const CHECKIN_BONUSES = Object.freeze({ 3: 5, 7: 15 })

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
  if (!n) return { cycleDay: 0, bonus: 0 }
  const cycleDay = ((n - 1) % 7) + 1
  return { cycleDay, bonus: CHECKIN_BONUSES[cycleDay] || 0 }
}

export function nextCheckinMilestone(streak) {
  const n = Math.max(0, Math.trunc(Number(streak) || 0))
  const cycleDay = n ? ((n - 1) % 7) + 1 : 0
  if (cycleDay < 3) return { day: 3, remaining: 3 - cycleDay, bonus: CHECKIN_BONUSES[3] }
  if (cycleDay < 7) return { day: 7, remaining: 7 - cycleDay, bonus: CHECKIN_BONUSES[7] }
  return { day: 3, remaining: 3, bonus: CHECKIN_BONUSES[3] }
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
      ? milestone.remaining === 1
        ? `明天满连续第 ${milestone.day} 天，额外 +${milestone.bonus} 燃币`
        : `再连续 ${milestone.remaining} 天（本周期第 ${milestone.day} 天）可额外 +${milestone.bonus} 燃币`
      : ''

  const ruleLine = `每日基础 ${base} 燃币；本周期内连续第 3 天 +${CHECKIN_BONUSES[3]}、第 7 天 +${CHECKIN_BONUSES[7]}，之后每七天重复一轮。`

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
