export const BUSINESSES = { agency: '代理推广', consulting: '一对一咨询', alliance: '博主联盟', community: '免费社群' }
export const STATUSES = { pending: '待确认', confirmed: '待结算', settled: '已结算', cancelled: '已取消' }
export function validateRecord(input) {
  const row = {}
  for (const key of ['id', 'business', 'title', 'reference', 'date', 'status', 'delivery', 'notes']) row[key] = String(input[key] ?? '').trim()
  if (!BUSINESSES[row.business] || !STATUSES[row.status] || !['todo', 'done'].includes(row.delivery)) throw new Error('业务或状态无效')
  if (!row.title || row.title.length > 120 || !row.reference || row.reference.length > 160 || row.notes.length > 2000) throw new Error('请填写标题和唯一凭据号，并检查文本长度')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || new Date(row.date).toISOString().slice(0, 10) !== row.date) throw new Error('日期无效')
  for (const key of ['revenue', 'cost', 'hours']) {
    const value = String(input[key] ?? '')
    if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > 10000000) throw new Error('金额和工时须为非负数，最多两位小数')
    row[key] = Math.round(Number(value) * 100)
  }
  if (row.business === 'community' && row.revenue !== 0) throw new Error('免费社群收入必须为零')
  return row
}
export function summarize(records, month) {
  const active = records.filter(r => r.date.startsWith(month) && r.status !== 'cancelled')
  const recognized = active.filter(r => ['confirmed', 'settled'].includes(r.status))
  const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0)
  return { revenue: sum(recognized, 'revenue'), cost: sum(recognized, 'cost'), outstanding: sum(recognized.filter(r => r.status === 'confirmed'), 'revenue'), hours: sum(recognized, 'hours'), todo: records.filter(r => r.delivery === 'todo' && r.status !== 'cancelled').length }
}
