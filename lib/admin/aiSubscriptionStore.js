import { validRows } from './aiSubscriptions.js'

const key = 'private.ai-subscriptions.v1'
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
})

export async function handleLedger(req, { getOwnerOrReject, getD1 }) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  if (req.method === 'POST') {
    if (req.headers.get('origin') !== new URL(req.url).origin) return reply({ error: '来源不符' }, 403)
    if (!req.headers.get('content-type')?.startsWith('application/json')) return reply({ error: '需要 JSON' }, 415)
  }
  try {
    const db = getD1()
    const current = await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(key).first()
    const data = current ? JSON.parse(current.value) : { revision: 0, rows: [] }
    if (!validRows(data.rows) || !Number.isSafeInteger(data.revision)) throw new Error()
    if (req.method === 'GET') return reply(data)
    const body = await req.json().catch(() => null)
    if (!validRows(body?.rows)) return reply({ error: '请检查名称、金额与日期，最多保存 100 条。' }, 400)
    const conflict = () => reply({ error: '台账已更新，请刷新后重试。' }, 409)
    if (data.revision !== body.revision) return conflict()
    const next = { rows: body.rows, revision: data.revision + 1 }
    const values = [JSON.stringify(next), Date.now(), String(guard.user.login || 'owner'), key]
    const result = current
      ? await db.prepare('UPDATE site_settings SET value=?, updated_at=?, updated_by=? WHERE key=? AND value=?')
        .bind(...values, current.value).run()
      : await db.prepare('INSERT OR IGNORE INTO site_settings(value,updated_at,updated_by,key) VALUES(?,?,?,?)')
        .bind(...values).run()
    return result.meta.changes === 1 ? reply(next) : conflict()
  } catch {
    return reply({ error: '无法读写订阅台账，请检查 D1 连接和数据格式。' }, 503)
  }
}
