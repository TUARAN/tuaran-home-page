export const DAY = 86400000
export function funnelWindow(raw, now = Date.now()) {
  const days = Number(raw || 30)
  if (![7, 30, 90].includes(days)) throw new Error('仅支持 7、30、90 天')
  const today = Math.floor((now + 8 * 3600000) / DAY) * DAY - 8 * 3600000
  const end = today - 7 * DAY
  return { days, start: end - days * DAY, end, observedAt: now, observationDays: 7 }
}
export function funnelMetrics(row = {}) {
  const total = Number(row.total || 0), paid = Number(row.paid || 0)
  return { total, paid, unpaid: total - paid, rate: total ? paid / total : null, revenue: Number(row.revenue || 0) }
}
export const FUNNEL_SQL = `SELECT resource_key,
  COUNT(*) AS total,
  SUM(CASE WHEN status = 'paid' AND paid_at >= created_at AND paid_at <= created_at + ?3 THEN 1 ELSE 0 END) AS paid,
  COALESCE(SUM(CASE WHEN status = 'paid' AND paid_at >= created_at AND paid_at <= created_at + ?3 THEN amount_fen ELSE 0 END), 0) AS revenue,
  SUM(CASE WHEN status = 'paid' AND (paid_at IS NULL OR paid_at < created_at) THEN 1 ELSE 0 END) AS invalid_paid
  FROM paid_orders WHERE created_at >= ?1 AND created_at < ?2 GROUP BY resource_key ORDER BY total DESC`
