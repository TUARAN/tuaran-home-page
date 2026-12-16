import { dailyTopSubjectKey } from '../dailyTop/model.js'

// Daily leaderboards are samples, not a complete interaction-event ledger.
export function historySeats(days, account, date = '') {
  const uniqueDays = new Map()
  for (const day of days || []) {
    if (dailyTopSubjectKey(day.subject) === dailyTopSubjectKey(account) && (!date || day.date === date)) uniqueDays.set(day.date, day)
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
  return [...totals.values()].sort((a, b) => b.count - a.count || a.handle.toLowerCase().localeCompare(b.handle.toLowerCase())).slice(0, 100).map((person, i) => ({ ...person, rank: i + 1 }))
}

export function seatPosition(index, total) {
  const rings = [{ count: 24, radius: 26 }, { count: 34, radius: 36 }, { count: 42, radius: 46 }]
  let offset = 0
  for (const ring of rings) {
    const count = Math.min(ring.count, total - offset)
    if (index < offset + count) {
      const angle = (index - offset) / count * Math.PI * 2 - Math.PI / 2
      return { left: `${50 + Math.cos(angle) * ring.radius}%`, top: `${50 + Math.sin(angle) * ring.radius}%` }
    }
    offset += count
  }
  return {}
}
