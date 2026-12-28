const hour = 3600000
export const durations = [2, 6, 12, 24, 48, 72, 168]

export function sessionEnd(events, now) {
  return Math.max(0, ...events
    .filter(e => e.type === 'direct_reset' && e.status === 'confirmed')
    .map(e => Date.parse(e.confirmedAt))
    .filter(t => t <= now && t + 24 * hour > now)
    .map(t => t + 24 * hour))
}

function field(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) {
    throw new RangeError('请检查必填项和字数限制')
  }
  return value.trim()
}

export async function changeTask(db, user, data, now) {
  const { action, id, budget, hours } = data
  if (action === 'create') {
    if (!Number.isInteger(budget) || budget < 1 || budget > 99999 || !durations.includes(hours)) {
      throw new RangeError('请选择有效期限并填写整数预算')
    }
    const title = field(data.title, 60)
    const criteria = field(data.criteria, 1200)
    const result = await db.prepare(`INSERT INTO reset_tasks
      (id,owner,title,criteria,budget,deadline,created,updated,status)
      SELECT ?,?,?,?,?,?,?,?,'open'
      WHERE (SELECT count(*) FROM reset_tasks WHERE owner=? AND created>?) < 20`)
      .bind(crypto.randomUUID(), user, title, criteria, budget, now + hours * hour, now, now, user, now - 24 * hour).run()
    if (!result.meta.changes) throw new RangeError('每人 24 小时内最多发布 20 单')
    return true
  }

  // Compare and update in one statement so only one claimant wins.
  const task = field(id, 64)
  let sql, args
  switch (action) {
    case 'claim':
      sql = "worker=?, status='claimed' WHERE id=? AND owner<>? AND status='open' AND deadline>?"
      args = [user, task, user, now]
      break
    case 'release':
      sql = "worker=NULL, status='open' WHERE id=? AND worker=? AND status='claimed' AND deadline>?"
      args = [task, user, now]
      break
    case 'cancel':
      sql = "status='cancelled' WHERE id=? AND owner=? AND status='open' AND deadline>?"
      args = [task, user, now]
      break
    case 'submit':
      sql = "delivery=?, status='submitted' WHERE id=? AND worker=? AND status='claimed' AND deadline>?"
      args = [field(data.delivery, 4000), task, user, now]
      break
    case 'accept':
      sql = "status='accepted' WHERE id=? AND owner=? AND status='submitted'"
      args = [task, user]
      break
    default: throw new RangeError('未知操作')
  }
  const result = await db.prepare('UPDATE reset_tasks SET updated=?, ' + sql).bind(now, ...args).run()
  return result.meta.changes === 1
}

export async function readTasks(db, user, now) {
  const fields = 'id,title,criteria,budget,deadline,status'
  const { results: board } = await db.prepare(`SELECT ${fields},owner=? AS mine FROM reset_tasks
    WHERE status='open' AND deadline>? ORDER BY deadline,id LIMIT 100`).bind(user, now).all()
  if (!user) return { board, orders: [], signedIn: false }
  const { results: orders } = await db.prepare(`SELECT ${fields},owner=? AS mine,delivery FROM reset_tasks
    WHERE owner=? OR worker=? ORDER BY
    (status='submitted' OR (status IN ('open','claimed') AND deadline>?)) DESC, updated DESC LIMIT 200`)
    .bind(user, user, user, now).all()
  return { board, orders, signedIn: true }
}
