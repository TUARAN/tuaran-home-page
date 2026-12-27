export const DAY = 86400
export const bucketOf = ts => Math.floor(ts / 900) * 900
export const startOfDay = ts => Math.floor((ts + 28800) / DAY) * DAY - 28800

const flags = ['app', 'wifi', 'ip', 'ac', 'awake', 'error', 'legacy']
const keys = [...flags, 'ts', 'http', 'tunnel', 'actions']
export function validBatch(rows, now) {
  return Array.isArray(rows) && rows.length > 0 && rows.length <= 120 && rows.every(row =>
    row && Object.keys(row).every(key => keys.includes(key)) &&
    Number.isInteger(row.ts) && row.ts >= now - 30 * DAY && row.ts <= now + 60 &&
    flags.every(key => typeof row[key] === 'boolean') &&
    Number.isInteger(row.http) && (row.http === 0 || (row.http >= 100 && row.http <= 599)) &&
    ['ready', 'absent', 'reconnecting', 'unknown'].includes(row.tunnel) &&
    Array.isArray(row.actions) && row.actions.length <= 3 &&
    row.actions.every(action => ['wifi', 'open', 'backend'].includes(action)))
}

export const UPSERT = `INSERT INTO mac_guard_history (bucket,samples) VALUES (?,?)
  ON CONFLICT(bucket) DO UPDATE SET samples=json_patch(mac_guard_history.samples,excluded.samples)`

export function buckets(rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = bucketOf(row.ts)
    if (!groups.has(key)) groups.set(key, {})
    groups.get(key)[row.ts] = row
  }
  return [...groups].map(([key, group]) => [key, JSON.stringify(group)])
}

export function problems(row) {
  if (row.error) return ['巡检失败']
  return [
    !row.app && 'T3 未运行',
    (row.http < 200 || row.http >= 300) && (row.http ? 'HTTP ' + row.http : '后端无响应'),
    row.tunnel !== 'ready' && '隧道未就绪',
    !row.wifi && 'Wi-Fi 未开启', !row.ip && '无 IPv4 地址',
  ].filter(Boolean)
}

const actionText = { wifi: '请求开启 Wi-Fi', open: '请求启动 T3', backend: '请求重启后端' }
export function summarize(rows, start, now) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour, normal: 0, abnormal: 0, actions: 0,
    expected: Math.min(120, Math.max(0, Math.ceil((now - start - hour * 3600) / 30))),
  }))
  const events = []
  const slots = new Map()
  let previous
  for (const row of [...rows].sort((a, b) => a.ts - b.ts)) {
    if (row.ts < start || row.ts >= start + DAY || row.ts > now) continue
    const status = problems(row).join('、') || '正常'
    if (row.legacy) {
      events.push({ ts: row.ts, text: '历史快照 · ' + status })
      continue
    }
    const slot = Math.floor((row.ts - start) / 30)
    slots.set(slot, slots.get(slot) || status !== '正常')
    const hour = hours[Math.floor(slot / 120)]
    hour.actions += row.actions.length
    const change = [status, row.ac, row.awake].join('/')
    if (previous !== change || row.actions.length) {
      const detail = row.error ? [] : [row.ac ? '接电' : '未检测到外接电源', row.awake ? '保活中' : '未保活']
      events.push({ ts: row.ts, text: [status, ...detail, ...row.actions.map(a => actionText[a])].join(' · ') })
    }
    previous = change
  }
  for (const [slot, bad] of slots) hours[Math.floor(slot / 120)][bad ? 'abnormal' : 'normal']++
  for (const h of hours) h.missing = Math.max(0, h.expected - h.normal - h.abnormal)
  return { hours, events: events.reverse() }
}
