import { readQuota } from './onlineQuota.mjs'
import { valid } from './plan.mjs'
import { seed } from './seed.mjs'
const key = 'private.tony-task-pool.v1'
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } })
export async function handlePool(req, { getOwnerOrReject, getD1 }) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  if (
    req.method === 'POST' &&
    (req.headers.get('origin') !== new URL(req.url).origin ||
      !req.headers.get('content-type')?.startsWith('application/json'))
  )
    return reply({ error: '来源或格式不符' }, 403)
  if (auth.localPreview) {
    return req.method === 'GET'
      ? reply({ ...seed(), preview: true })
      : reply({ error: '预览仅在浏览器保存' }, 403)
  }
  try {
    const db = getD1()
    const row = await db.prepare('SELECT value FROM site_settings WHERE key = ?').bind(key).first()
    const data = row ? JSON.parse(row.value) : seed()
    if (!valid(data)) throw new Error()
    const live = await readQuota(db).catch(() => [])
    if (req.method === 'GET') return reply({ ...data, live })
    const input = await req.json().catch(() => null)
    if (!valid(input)) return reply({ error: '请检查任务与额度记录' }, 400)
    const conflict = () => reply({ error: '其他窗口已更新，请刷新后重试' }, 409)
    if (input.revision !== data.revision) return conflict()
    const { reserve, model, manual, tasks } = input
    const next = { reserve, model, manual, tasks, revision: data.revision + 1 }
    const values = [JSON.stringify(next), Date.now(), auth.user.login, key]
    const result = row
      ? await db
          .prepare('UPDATE site_settings SET value=?, updated_at=?, updated_by=? WHERE key=? AND value=?')
          .bind(...values, row.value)
          .run()
      : await db
          .prepare('INSERT OR IGNORE INTO site_settings(value,updated_at,updated_by,key) VALUES(?,?,?,?)')
          .bind(...values)
          .run()
    return result.meta.changes === 1 ? reply({ ...next, live }) : conflict()
  } catch {
    return reply({ error: '任务池暂时无法读写，未覆盖已有数据' }, 503)
  }
}
