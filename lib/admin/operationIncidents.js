import { COMMUNITY_ACTION_ONLINE_MS as windowMs } from '../community/communityActions.js'
import { interactionAgentHandles } from '../interaction/agentPool.js'

const accounts = interactionAgentHandles().map(handle => handle.toLowerCase())
const live = `SELECT lower(account_handle) AS account, MAX(last_seen_at) AS seen
  FROM community_action_devices WHERE platform='x'
  AND lower(account_handle) IN (${accounts.map(() => '?').join(',')})
  GROUP BY lower(account_handle) HAVING MAX(last_seen_at)>0`

// D1 batch 串行事务。每轮离线以该账号最后一次心跳为键，多实例取最新。
export async function reconcileOperations(db, now = Date.now()) {
  const cutoff = now - windowMs
  await db.batch([
    db.prepare(`WITH live AS (${live})
      UPDATE operation_incidents AS i SET heartbeat = live.seen
      FROM live WHERE i.platform='x' AND i.account=live.account AND i.ended IS NULL
        AND i.heartbeat IS NULL AND live.seen>i.last_seen AND live.seen BETWEEN ? AND ?`)
      .bind(...accounts, cutoff, now),
    db.prepare(`WITH evidence AS (
      SELECT i.id, (SELECT e.occurred_at FROM community_action_events e
        WHERE e.platform=i.platform AND e.account_handle=i.account AND e.result='success'
          AND e.occurred_at > MAX(i.detected, COALESCE((SELECT MAX(recorded)
            FROM operation_actions WHERE incident=i.id AND method<>''), 0))
          AND e.occurred_at<=? AND e.created_at>=i.detected
        ORDER BY e.occurred_at LIMIT 1) AS confirmed
      FROM operation_incidents i WHERE i.platform='x' AND i.ended IS NULL AND i.heartbeat IS NOT NULL
    ), live AS (${live})
    UPDATE operation_incidents AS i SET receipt=evidence.confirmed, ended=?
      FROM evidence JOIN live ON 1=1 WHERE i.id=evidence.id AND live.account=i.account
      AND live.seen BETWEEN ? AND ? AND evidence.confirmed IS NOT NULL`)
      .bind(now, ...accounts, now, cutoff, now),
    // 心跳曾回来但又失联，上一轮保留为未验收，重新建单。
    db.prepare(`WITH live AS (${live})
      UPDATE operation_incidents AS i SET ended=? FROM live
      WHERE i.platform='x' AND i.account=live.account AND i.ended IS NULL
        AND live.seen>i.last_seen AND live.seen<?`).bind(...accounts, now, cutoff),
    db.prepare(`INSERT OR IGNORE INTO operation_incidents(id,platform,account,last_seen,detected)
      SELECT 'x:' || account || ':' || seen,'x',account,seen,? FROM (${live}) WHERE seen<?`)
      .bind(now, ...accounts, cutoff),
  ])
}

export async function recordOperation(db, input, now = Date.now()) {
  const { id, executor, method = '', note = '' } = input || {}
  if (typeof id !== 'string' || ![executor, method, note].every(v => typeof v === 'string')
    || !executor.trim() || executor.length > 40 || method.length > 60 || note.length > 500
    || (method && !method.trim())) return 400
  const result = await db.batch([
    db.prepare(`INSERT INTO operation_actions(incident,executor,method,note,recorded)
      SELECT id,?,?,?,? FROM operation_incidents WHERE id=? AND ended IS NULL`)
      .bind(executor.trim(), method.trim(), note.trim(), now, id),
    db.prepare('UPDATE operation_incidents SET assignee=? WHERE id=? AND ended IS NULL')
      .bind(executor.trim(), id),
  ])
  return result[0].meta.changes ? 200 : 409
}

export async function readOperations(db, now = Date.now()) {
  const recent = `SELECT * FROM operation_incidents WHERE platform='x' AND (ended IS NULL OR detected>=?)`
  const since = now - 30 * 86400000
  const [devices, incidents, actions] = await db.batch([
    db.prepare(live).bind(...accounts),
    db.prepare(recent + ' ORDER BY ended IS NULL DESC, detected DESC').bind(since),
    db.prepare(`SELECT * FROM operation_actions WHERE incident IN (SELECT id FROM (${recent})) ORDER BY id`).bind(since),
  ])
  const byId = new Map(incidents.results.map(row => [row.id, { ...row, actions: [] }]))
  for (const action of actions.results) byId.get(action.incident).actions.push(action)
  return {
    now, windowMs, incidents: [...byId.values()],
    accounts: accounts.map(account => ({ account, seen: devices.results.find(d => d.account === account)?.seen || null })),
  }
}
