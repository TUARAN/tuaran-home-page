const interval = 7200000
const onlineWindow = 45000
const timeout = 600000
const anchor = Date.parse('2026-12-29T09:45:57.019Z')

// OAS uses synchronous SQLite. Claims are conditional single-statement writes.
export function schedule(db, command, now = Date.now(), run) {
  const exec = (sql, ...args) =>
    db
      .prepare(sql)
      .bind(...args)
      .first()
  const read = () => db.prepare('SELECT * FROM doc_schedule WHERE id=1').first()
  let row = read()
  if (!row) {
    const last = db.prepare('SELECT MAX(started) AS latest FROM mango_doc_checks').first('latest')
    const slot = anchor + Math.floor((now - anchor) / interval) * interval
    exec(
      'INSERT OR IGNORE INTO doc_schedule(id,due) VALUES(1,?)',
      last && last >= slot ? slot + interval : slot,
    )
    row = read()
  }
  if (row.phase === 'running' && now - row.started >= timeout) {
    exec("UPDATE doc_schedule SET phase='failed' WHERE started=? AND phase='running'", row.started)
    row = read()
  }
  if (row.phase === 'queued' && now - row.requested >= 60000) {
    exec(
      "UPDATE doc_schedule SET phase='expired',requested=NULL WHERE requested=? AND phase='queued'",
      row.requested,
    )
    row = read()
  }
  const online = !!row.heartbeat && now - row.heartbeat < onlineWindow
  if (command === 'request') {
    if (!online && row.phase !== 'running') return { error: 'offline' }
    exec(
      "UPDATE doc_schedule SET requested=?,phase='queued' WHERE id=1 AND phase NOT IN ('queued','running')",
      now,
    )
  }
  if (command === 'poll') {
    const job = exec(
      `UPDATE doc_schedule SET started=?,due=?,heartbeat=?,phase='running',
      trigger=CASE WHEN phase!='queued' THEN 'timer' ELSE 'manual' END,requested=NULL
      WHERE id=1 AND phase!='running' AND (phase='queued' OR due<=?) RETURNING started,trigger`,
      now,
      now + interval,
      now,
      now,
    )
    if (!job && now - (row.heartbeat || 0) >= 15000)
      exec('UPDATE doc_schedule SET heartbeat=? WHERE id=1', now)
    return { job }
  }
  if (command === 'finish' || command === 'fail') {
    const saved = db.prepare('SELECT 1 AS ok FROM mango_doc_checks WHERE started=?').bind(run).first()
    exec(
      "UPDATE doc_schedule SET phase=?,heartbeat=? WHERE started=? AND phase='running'",
      saved ? 'done' : 'failed',
      now,
      run,
    )
    return { ok: true }
  }
  const { phase, due, started, trigger } = read()
  return { phase, due, started, trigger, online, now }
}
