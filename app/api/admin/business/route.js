import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { validateRecord } from '../../../../lib/business/ledger.mjs'
export const runtime = 'edge'
export const dynamic = 'force-dynamic'
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  try {
    const result = await getD1().prepare('SELECT * FROM business_ledger ORDER BY date DESC, id DESC').all()
    return json({ records: result.results })
  } catch { return json({ error: '经营台账不可用，请检查 D1 连接及 0158 迁移。' }, 503) }
}
export async function POST(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  if (req.headers.get('origin') && req.headers.get('origin') !== new URL(req.url).origin) return json({ error: '来源无效' }, 403)
  let row
  try { row = validateRecord(await req.json()) } catch (error) { return json({ error: error.message }, 400) }
  try {
    const db = getD1()
    if (row.id) {
      const result = await db.prepare('UPDATE business_ledger SET business=?, reference=?, title=?, date=?, status=?, delivery=?, revenue=?, cost=?, hours=?, notes=?, updated_at=? WHERE id=?').bind(row.business, row.reference, row.title, row.date, row.status, row.delivery, row.revenue, row.cost, row.hours, row.notes, Date.now(), row.id).run()
      if (!result.meta.changes) return json({ error: '记录不存在，请刷新' }, 404)
    } else {
      await db.prepare('INSERT INTO business_ledger (id,business,reference,title,date,status,delivery,revenue,cost,hours,notes,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(), row.business, row.reference, row.title, row.date, row.status, row.delivery, row.revenue, row.cost, row.hours, row.notes, Date.now()).run()
    }
    return json({ ok: true })
  } catch (error) { return json({ error: String(error.message).includes('UNIQUE') ? '该业务凭据已登记，请编辑原记录' : '保存失败，请检查数据库连接与迁移' }, 409) }
}
