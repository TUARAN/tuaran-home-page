import { getOwnerOrReject } from '../../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../../lib/db/d1'
import { DAY, funnelWindow, funnelMetrics, FUNNEL_SQL, readAttribution } from '../../../../../lib/business/funnel.mjs'
export const runtime = 'edge'
export const dynamic = 'force-dynamic'
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  let window
  try { window = funnelWindow(new URL(req.url).searchParams.get('days')) } catch (error) { return json({ error: error.message }, 400) }
  try {
    const db = getD1()
    const result = await db.prepare(FUNNEL_SQL).bind(window.start, window.end, 7 * DAY).all()
    const products = result.results.map(row => ({ resourceKey: row.resource_key, ...funnelMetrics(row), invalidPaid: Number(row.invalid_paid || 0) }))
    const sums = products.reduce((acc, p) => ({ total: acc.total + p.total, paid: acc.paid + p.paid, revenue: acc.revenue + p.revenue }), { total: 0, paid: 0, revenue: 0 })
    const attribution = await readAttribution(db, window, 7 * DAY)
    return json({ window, products, summary: funnelMetrics(sums), attribution })
  } catch { return json({ error: '订单数据读取失败，请重试。' }, 503) }
}
