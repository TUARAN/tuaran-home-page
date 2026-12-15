import { getOwnerOrReject } from '../../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../../lib/db/d1'
export const runtime = 'edge'
export const dynamic = 'force-dynamic'
export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  try {
    const db = getD1()
    const result = await db.prepare(`SELECT CASE WHEN resource_key LIKE 'signature:%' THEN 'books' ELSE 'digital' END AS business,
      COUNT(*) AS orders, SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid,
      SUM(CASE WHEN status = 'paid' THEN amount_fen ELSE 0 END) AS revenue
      FROM paid_orders GROUP BY business`).all()
    return Response.json({ payments: result.results, updatedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return Response.json({ error: '暂时无法读取站内订单，请重试。' }, { status: 503, headers: { 'Cache-Control': 'private, no-store' } }) }
}
