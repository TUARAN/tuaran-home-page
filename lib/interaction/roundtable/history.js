import { dailyTopSubjectKey } from '../dailyTop/model.js'

// Daily leaderboards are samples, not a complete interaction-event ledger.
export function historySeats(days, account, date = '', period = 'day') {
  const window = date ? rankingWindow(date, period) : null
  if (date && !window) return []
  const uniqueDays = new Map()
  for (const day of days || []) {
    if (dailyTopSubjectKey(day.subject) === dailyTopSubjectKey(account) && (!window || (day.date >= window.start && day.date <= window.end))) uniqueDays.set(day.date, day)
  }
  const totals = new Map()
  for (const day of [...uniqueDays.values()].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const row of day.top || []) {
      const key = dailyTopSubjectKey(row.handle)
      const count = Number(row.count)
      if (!key || key === dailyTopSubjectKey(account) || !Number.isFinite(count) || count <= 0) continue
      const person = totals.get(key) || { handle: row.handle, name: row.displayName || row.handle, count: 0, days: 0, lastDate: '' }
      person.count += count
      person.days += 1
      person.lastDate = day.date
      person.name = row.displayName || person.name
      totals.set(key, person)
    }
  }
  return [...totals.values()].sort((a, b) => b.count - a.count || a.handle.toLowerCase().localeCompare(b.handle.toLowerCase())).slice(0, 10).map((person, i) => ({ ...person, rank: i + 1 }))
}

export function seatPosition(index) {
  const angle = index / 10 * Math.PI * 2 - Math.PI / 2
  return { left: `${50 + Math.cos(angle) * 40}%`, top: `${50 + Math.sin(angle) * 40}%` }
}

export function rankingWindow(date, period = 'day') {
  const anchor = new Date(`${date}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(anchor.getTime()) || anchor.toISOString().slice(0, 10) !== date) return null
  const start = new Date(anchor)
  const end = new Date(anchor)
  if (period === 'week') {
    start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7)
    end.setTime(start.getTime()); end.setUTCDate(end.getUTCDate() + 6)
  } else if (period === 'month') {
    start.setUTCDate(1)
    end.setUTCMonth(end.getUTCMonth() + 1, 0)
  }
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) }
}
