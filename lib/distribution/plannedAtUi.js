// 后台 datetime-local 与毫秒时间戳互转（浏览器本地时区，站长环境一般为北京时间）。

export function datetimeLocalFromMs(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (part) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function plannedAtMsFromDatetimeLocal(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const ms = new Date(raw).getTime()
  if (!Number.isFinite(ms)) throw new RangeError('INVALID_PLANNED_AT')
  return ms
}