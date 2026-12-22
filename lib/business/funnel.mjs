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
// #937 入口事件段：同一批成熟订单按首次来源拆分。迁移 0171 未执行时查询会报错，由调用方标记「未接入」。
// entry_source 为空表示该订单创建于归因上线前或访客禁用了 cookie，单列「未记录」，不并入 direct。
export const ATTRIBUTION_SQL = `SELECT COALESCE(NULLIF(entry_source, ''), '') AS entry_source,
  COALESCE(NULLIF(entry_medium, ''), '') AS entry_medium,
  COUNT(*) AS total,
  SUM(CASE WHEN status = 'paid' AND paid_at >= created_at AND paid_at <= created_at + ?3 THEN 1 ELSE 0 END) AS paid,
  COALESCE(SUM(CASE WHEN status = 'paid' AND paid_at >= created_at AND paid_at <= created_at + ?3 THEN amount_fen ELSE 0 END), 0) AS revenue
  FROM paid_orders WHERE created_at >= ?1 AND created_at < ?2
  GROUP BY 1, 2 ORDER BY paid DESC, total DESC`
export const ENTRY_PATH_SQL = `SELECT entry_path,
  COUNT(*) AS total,
  SUM(CASE WHEN status = 'paid' AND paid_at >= created_at AND paid_at <= created_at + ?3 THEN 1 ELSE 0 END) AS paid,
  COALESCE(SUM(CASE WHEN status = 'paid' AND paid_at >= created_at AND paid_at <= created_at + ?3 THEN amount_fen ELSE 0 END), 0) AS revenue
  FROM paid_orders WHERE created_at >= ?1 AND created_at < ?2 AND entry_path IS NOT NULL AND entry_path <> ''
  GROUP BY entry_path ORDER BY paid DESC, total DESC LIMIT 20`
export function attributionRows(rows = []) {
  return rows.map(row => ({
    source: row.entry_source || '',
    medium: row.entry_medium || '',
    recorded: Boolean(row.entry_source),
    ...funnelMetrics(row),
  }))
}
export async function readAttribution(db, window, observationMs) {
  try {
    const [bySource, byPath] = await Promise.all([
      db.prepare(ATTRIBUTION_SQL).bind(window.start, window.end, observationMs).all(),
      db.prepare(ENTRY_PATH_SQL).bind(window.start, window.end, observationMs).all(),
    ])
    const sources = attributionRows(bySource.results || [])
    const recorded = sources.filter(row => row.recorded).reduce((n, row) => n + row.total, 0)
    return {
      status: 'connected',
      sources,
      paths: (byPath.results || []).map(row => ({ path: row.entry_path, ...funnelMetrics(row) })),
      recordedOrders: recorded,
    }
  } catch {
    return { status: 'unavailable', sources: [], paths: [], recordedOrders: 0 }
  }
}
