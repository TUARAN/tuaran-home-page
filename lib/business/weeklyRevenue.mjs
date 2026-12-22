// 周报的经营段（#1172）：本周新建订单按首次来源、付费内容拆分。
// 口径：订单按创建时间落在周期内；付款按 status = 'paid' 且付款时间不早于创建时间计。
// 归因字段来自 migration 0171（#937）；未迁移时来源段标记为未接入，不编零值。

const PAID = "status = 'paid' AND paid_at IS NOT NULL AND paid_at >= created_at"

export const WEEKLY_ORDER_TOTAL_SQL = `SELECT COUNT(*) AS total,
  SUM(CASE WHEN ${PAID} THEN 1 ELSE 0 END) AS paid,
  COALESCE(SUM(CASE WHEN ${PAID} THEN amount_fen ELSE 0 END), 0) AS revenue
  FROM paid_orders WHERE created_at >= ?1 AND created_at < ?2`

export const WEEKLY_ORDER_SOURCE_SQL = `SELECT COALESCE(NULLIF(entry_source, ''), '') AS source,
  COALESCE(NULLIF(entry_medium, ''), '') AS medium,
  COUNT(*) AS total,
  SUM(CASE WHEN ${PAID} THEN 1 ELSE 0 END) AS paid,
  COALESCE(SUM(CASE WHEN ${PAID} THEN amount_fen ELSE 0 END), 0) AS revenue
  FROM paid_orders WHERE created_at >= ?1 AND created_at < ?2
  GROUP BY source, medium ORDER BY revenue DESC, paid DESC, total DESC LIMIT 10`

export const WEEKLY_ORDER_CONTENT_SQL = `SELECT resource_key,
  COUNT(*) AS total,
  SUM(CASE WHEN ${PAID} THEN 1 ELSE 0 END) AS paid,
  COALESCE(SUM(CASE WHEN ${PAID} THEN amount_fen ELSE 0 END), 0) AS revenue
  FROM paid_orders WHERE created_at >= ?1 AND created_at < ?2
  GROUP BY resource_key ORDER BY revenue DESC, paid DESC, total DESC LIMIT 5`

function row(r = {}) {
  return { total: Number(r.total) || 0, paid: Number(r.paid) || 0, revenue: Number(r.revenue) || 0 }
}

export function formatYuan(fen) {
  const yuan = Number(fen || 0) / 100
  return `¥${Number.isInteger(yuan) ? yuan : yuan.toFixed(2)}`
}

export async function readWeeklyRevenue(db, periodStart, periodEnd) {
  let totals
  try {
    totals = row(await db.prepare(WEEKLY_ORDER_TOTAL_SQL).bind(periodStart, periodEnd).first())
  } catch {
    return { status: 'unavailable' }
  }
  const all = (sql) => db.prepare(sql).bind(periodStart, periodEnd).all().then((r) => r?.results || [])
  const content = (await all(WEEKLY_ORDER_CONTENT_SQL).catch(() => [])).map((r) => ({ resourceKey: r.resource_key, ...row(r) }))
  let attribution
  try {
    const sources = (await all(WEEKLY_ORDER_SOURCE_SQL)).map((r) => ({ source: r.source || '', medium: r.medium || '', ...row(r) }))
    attribution = { status: 'ok', sources }
  } catch {
    attribution = { status: 'unavailable' }
  }
  return { status: totals.total ? 'ok' : 'empty', totals, content, attribution }
}

export function sourceLabel({ source, medium }) {
  if (!source) return '未知来源'
  return medium ? `${source}/${medium}` : source
}

export function weeklyRevenueExcerpt(revenue) {
  if (!revenue || revenue.status === 'unavailable') return '订单：未接入。'
  if (revenue.status === 'empty') return '订单：本周 0 笔（空样本）。'
  const { total, paid, revenue: fen } = revenue.totals
  let text = `订单 ${total} 笔，付款 ${paid} 笔，${formatYuan(fen)}`
  if (revenue.attribution?.status !== 'ok') return `${text}；来源：未接入。`
  const top = revenue.attribution.sources.filter((s) => s.paid > 0).slice(0, 3)
  if (top.length) text += `；付款来源 ${top.map((s) => `${sourceLabel(s)} ${s.paid} 笔`).join('、')}`
  return `${text}。`
}
