import { developmentPlan } from '../lib/doc-cycle.js'

const minute = 60000
const windows = { low: 30 * minute, medium: 120 * minute }

const query = (db, sql, ...args) =>
  db
    .prepare(sql)
    .bind(...args)
    .first()
const read = (row) => row && JSON.parse(row.data)
const get = (db, id) => read(query(db, 'SELECT data FROM doc_approvals WHERE id=?', id))
const latest = (db) =>
  db.prepare('SELECT started,report FROM mango_doc_checks ORDER BY started DESC LIMIT 1').first()

export function classify(key, row) {
  if (
    !['biz', 'play'].includes(key) ||
    row.state !== 'assess' ||
    !row.base ||
    row.added ||
    row.removed ||
    (row.reason && row.reason !== 'copy') ||
    !row.changes?.length
  )
    return 'high'
  const fields = row.changes
    .map((change) => change.replace(/^[BP]\d+ /, ''))
    .flatMap((s) => s.split('、'))
  if (row.copyOnly === true && fields.every((f) => ['关键词', '触发关键词'].includes(f))) return 'low'
  // Only a collector that inspected the actual values may mark a text-only delta as safe.
  return row.copyOnly === true &&
    fields.every((f) => ['关键词', '触发关键词', '答案', '文字回答', '简介'].includes(f))
    ? 'medium'
    : 'high'
}

function move(db, row, state, now, patch = {}) {
  const next = { ...row, ...patch, state, revision: row.revision + 1 }
  next.events = [
    ...row.events,
    {
      at: now,
      state,
      mode: next.mode,
      revision: next.revision,
      ...(patch.suggestion ? { suggestion: patch.suggestion } : {}),
      ...(patch.version ? { version: patch.version } : {}),
    },
  ]
  return read(
    query(
      db,
      'UPDATE doc_approvals SET state=?,revision=?,data=? WHERE id=? AND revision=? RETURNING data',
      state,
      next.revision,
      JSON.stringify(next),
      row.id,
      row.revision,
    ),
  )
}

function current(db, now) {
  const last = latest(db)
  if (!last) return []
  const run = { ...JSON.parse(last.report), started: last.started }
  const rows = []
  const open = db
    .prepare("SELECT data FROM doc_approvals WHERE state IN ('waiting','approved','paused')")
    .all()
    .results.map(read)
  for (const prior of open) {
    const entry = run[prior.key]
    if (!entry || ['failed', 'absent'].includes(entry.state)) {
      if (prior.state !== 'paused')
        move(db, prior, 'paused', now, { pausedAt: now, resume: prior.state })
    } else if (
      entry.version !== prior.snapshot ||
      entry.base !== prior.base ||
      ['same', 'ignored'].includes(entry.state)
    ) {
      move(db, prior, 'superseded', now)
    }
  }
  for (const item of developmentPlan(run)) {
    const source = run[item.key]
    if (
      !item.version ||
      !item.changes.length ||
      ['absent', 'failed', 'same', 'ignored', 'published', 'verified'].includes(item.state)
    )
      continue
    let row = get(db, item.id)
    if (!row) {
      if (!['review', 'assess'].includes(item.state)) continue
      const risk = classify(item.key, source)
      const suggestion = item.action
      const fresh = {
        id: item.id,
        key: item.key,
        started: last.started,
        base: item.base,
        snapshot: item.version,
        risk,
        suggestion,
        impact: item.changes,
        check: item.check,
        created: now,
        deadline: windows[risk] ? now + windows[risk] : null,
        revision: 1,
        state: 'waiting',
        events: [{ at: now, state: 'waiting', revision: 1, suggestion }],
      }
      query(
        db,
        'INSERT OR IGNORE INTO doc_approvals(id,source,started,revision,state,data) VALUES(?,?,?,1,?,?)',
        item.id,
        item.key,
        last.started,
        'waiting',
        JSON.stringify(fresh),
      )
      row = get(db, item.id)
    }
    if (row.state === 'paused') {
      row = move(db, row, row.resume, now, {
        deadline: row.deadline ? row.deadline + now - row.pausedAt : null,
      })
    }
    if (row.state === 'superseded') {
      row = move(db, row, 'waiting', now, {
        risk: 'high',
        deadline: null,
        mode: null,
        decided: null,
        started: last.started,
      })
    }
    if (
      ['waiting', 'approved'].includes(row.state) &&
      row.risk !== 'high' &&
      ['assess', 'review'].includes(item.state) &&
      classify(item.key, source) !== row.risk
    )
      row = move(db, row, 'waiting', now, { risk: 'high', deadline: null, mode: null, decided: null })
    if (row.state === 'waiting' && row.deadline && now >= row.deadline)
      row =
        move(db, row, 'approved', now, { mode: 'timeout', decided: row.deadline }) || get(db, item.id)
    rows.push(row)
  }
  return rows
}
const publicRow = ({ token, ...row }) => row
export function approvals(db, now = Date.now()) {
  const items = current(db, now).map(publicRow)
  const archive = db
    .prepare(
      "SELECT data FROM doc_approvals WHERE state!='waiting' OR revision>1 ORDER BY rowid DESC LIMIT 50",
    )
    .all()
    .results.map((row) => publicRow(read(row)))
  return { now, items, archive }
}

export function decide(db, input, now = Date.now()) {
  const row = current(db, now).find((r) => r.id === input?.id)
  if (!row || row.state !== 'waiting' || row.revision !== input.revision) return null
  let result
  if (input.action === 'edit') {
    const suggestion = typeof input.suggestion === 'string' && input.suggestion.trim()
    if (
      !suggestion ||
      suggestion === row.suggestion ||
      suggestion.length > 300 ||
      /https?:|\d{11}|@|[\x00-\x1f]/i.test(suggestion)
    )
      return null
    result = move(db, row, 'waiting', now, { suggestion, deadline: null, edited: true })
  } else if (['approve', 'reject'].includes(input.action)) {
    result = move(db, row, input.action === 'approve' ? 'approved' : 'rejected', now, {
      mode: 'manual',
      decided: now,
    })
  }
  return result ? publicRow(result) : null
}

export function claim(db, token, now = Date.now()) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null
  const items = current(db, now)
  const active = query(
    db,
    "SELECT data FROM doc_approvals WHERE state IN ('working','testing','deploying') LIMIT 1",
  )
  if (active) return read(active).token === token ? read(active) : null
  if (query(db, "SELECT id FROM doc_approvals WHERE json_extract(data,'$.token')=? LIMIT 1", token))
    return null
  const row = items.find((r) => r.state === 'approved')
  if (!row) return null
  const started = latest(db).started
  return move(db, row, 'working', now, { token, run: started })
}

export function progress(db, input, now = Date.now()) {
  if (!input?.id || !input.token) return null
  const row = get(db, input.id)
  if (!row || row.token !== input.token) return null
  const target = input.state
  if (target === row.state) {
    if (
      ['working', 'testing', 'deploying'].includes(target) &&
      !current(db, now).some((item) => item.id === row.id)
    )
      return null
    return publicRow(row)
  }
  const allowed = {
    working: ['testing', 'failed'],
    testing: ['deploying', 'verified', 'failed'],
    deploying: ['published', 'rolled_back', 'rollback_failed', 'failed'],
  }
  if (!allowed[row.state]?.includes(target)) return null
  if (
    !['failed', 'rolled_back', 'rollback_failed', 'published'].includes(target) &&
    !current(db, now).some((item) => item.id === row.id)
  )
    return null
  const reference = ['requirements', 'tests'].includes(row.key)
  if (target === 'deploying' && (reference || input.regression !== true)) return null
  if (target === 'verified' && (!reference || input.regression !== true)) return null
  if (target === 'published' && (input.online !== true || !validVersion(input.version))) return null
  const patch = {}
  if (['published', 'verified', 'rolled_back', 'rollback_failed', 'failed'].includes(target)) {
    if (!/^[0-9a-f]{64}$/.test(input.evidence || '')) return null
    patch.evidence = input.evidence
    if (target === 'published') patch.version = input.version
    patch.finished = now
  }
  const result = move(db, row, target, now, patch)
  return result ? publicRow(result) : null
}
const validVersion = (v) => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(v)

export function permitsReport(db, started, report) {
  for (const key of ['biz', 'play', 'requirements', 'tests']) {
    const item = report[key]
    if (!item || !['working', 'testing', 'published', 'verified'].includes(item.state)) continue
    const id = [key, item.base || 'initial', item.version].join('/')
    const row = get(db, id)
    if (!row) {
      const saved = query(db, 'SELECT report FROM mango_doc_checks WHERE started=?', started)
      const previous = saved && JSON.parse(saved.report)[key]
      if (previous?.state !== item.state || previous?.version !== item.version) return false
      continue
    }
    if (['published', 'verified'].includes(item.state)) {
      if (row.run !== started || row.state !== item.state) return false
      if (
        item.state === 'published' &&
        (item.release?.version !== row.version ||
          item.release?.evidence !== row.evidence ||
          item.release?.snapshot !== row.snapshot)
      )
        return false
    } else if (
      !['working', 'testing', 'deploying', 'failed', 'rolled_back', 'rollback_failed'].includes(
        row.state,
      )
    ) {
      // A later collection may already contain a copy of the original in-flight step.
      const saved = query(db, 'SELECT report FROM mango_doc_checks WHERE started=?', started)
      if (!saved || JSON.stringify(JSON.parse(saved.report)[key]) !== JSON.stringify(item)) return false
    }
  }
  return true
}
export function reconcile(db, now = Date.now()) {
  current(db, now)
}
