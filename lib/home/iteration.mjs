const DAY = 86400000
export const dayKey = time => new Date(new Date(time).getTime() + 8 * 3600000).toISOString().slice(0, 10)
export const clock = time => new Date(Date.parse(time) + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
export const duration = minutes => {
  if (minutes == null) return '—'
  if (minutes < 1) return '<1 分钟'
  if (minutes < 60) return Math.round(minutes) + ' 分钟'
  return minutes < 1440 ? (minutes / 60).toFixed(1) + ' 小时' : (minutes / 1440).toFixed(1) + ' 天'
}
export const cycle = pr => (Date.parse(pr.merged) - Date.parse(pr.created)) / 60000
export function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export function timeline({ cutoff, prs, issues, git }) {
  const end = dayKey(cutoff)
  const first = [...Object.keys(git.days), ...prs.map(r => dayKey(r.created)), ...issues.map(r => dayKey(r.created))].sort()[0] || end
  const days = new Map()
  for (let t = Date.parse(first); t <= Date.parse(end); t += DAY) {
    const date = dayKey(t)
    const counts = git.days[date] || { commits: 0, ai: 0 }
    days.set(date, {
      date, opened: 0, closed: 0, created: 0, merged: 0, cycles: [],
      ...(date <= dayKey(git.cutoff) ? counts : { commits: null, ai: null }),
    })
  }
  for (const pr of prs) {
    const start = days.get(dayKey(pr.created))
    if (start) start.created++
    const finish = pr.merged && days.get(dayKey(pr.merged))
    if (finish) {
      finish.merged++
      finish.cycles.push(cycle(pr))
    }
  }
  for (const issue of issues) {
    const start = days.get(dayKey(issue.created))
    if (start) start.opened++
    const finish = issue.closed && days.get(dayKey(issue.closed))
    if (finish) finish.closed++
  }
  const list = [...days.values()]
  return list.map((day, i) => ({
    ...day, minutes: median(day.cycles),
    average: i < 6 ? null : +(list.slice(i - 6, i + 1).reduce((n, d) => n + d.merged, 0) / 7).toFixed(2),
  }))
}

export function summarize(days) {
  const sum = key => days.reduce((n, d) => n + d[key], 0)
  return {
    rate: days.length ? sum('merged') / days.length : null,
    minutes: median(days.flatMap(d => d.cycles)),
    merged: sum('merged'), created: sum('created'), opened: sum('opened'), closed: sum('closed'),
    ai: sum('ai'), commits: sum('commits'),
  }
}

// Keep the unfinished day out of both comparison windows.
export function compare(days, span) {
  const complete = days.slice(0, -1)
  const size = span || complete.length
  return {
    current: summarize(complete.slice(-size)),
    prior: complete.length >= size * 2 && size ? summarize(complete.slice(-size * 2, -size)) : null,
    dates: days.slice(-size - 1),
  }
}
