import { createHash } from 'node:crypto'

// Raw text stays on the collector. Only numbered changes and fingerprints travel.
export function compareReference(kind, base, current) {
  if (!['requirements', 'tests'].includes(kind)) throw Error('schema')
  const blocks = (doc) => {
    if (
      !Array.isArray(doc?.blocks) ||
      !doc.blocks.length ||
      doc.blocks.some((s) => typeof s !== 'string' || !s.trim())
    )
      throw Error('incomplete')
    return doc.blocks
  }
  const before = base ? blocks(base) : [],
    after = blocks(current)
  const hash = (list) => createHash('sha256').update(JSON.stringify(list)).digest('hex').slice(0, 16)
  const version = hash(after)
  const diff = { version, count: after.length, changes: [], state: 'review' }
  if (!base) return { ...diff, reason: 'baseline', changes: ['首次采集，待逐项核对后建立基线'] }
  diff.base = hash(before)
  if (diff.base === version) return { ...diff, state: 'same' }
  // Match unchanged blocks before comparing gaps so an insertion does not shift every row.
  const positions = new Map()
  before.forEach((v, i) => {
    if (!positions.has(v)) positions.set(v, [])
    positions.get(v).push(i)
  })
  let a = 0,
    b = 0
  diff.added = diff.edited = diff.removed = 0
  for (let i = 0; i <= after.length; i++) {
    const j = i === after.length ? before.length : positions.get(after[i])?.find((x) => x >= a)
    if (j === undefined) continue
    const edit = Math.min(j - a, i - b)
    diff.edited += edit
    diff.added += i - b - edit
    diff.removed += j - a - edit
    if (edit) diff.changes.push('修改第 ' + (b + 1) + ' 块起 ' + edit + ' 块')
    if (i - b > edit) diff.changes.push('新增第 ' + (b + edit + 1) + ' 块起 ' + (i - b - edit) + ' 块')
    if (j - a > edit) diff.changes.push('移除原第 ' + (a + edit + 1) + ' 块起 ' + (j - a - edit) + ' 块')
    a = j + 1
    b = i + 1
  }
  if (diff.changes.length > 24) diff.changes = [...diff.changes.slice(0, 24), '其余差异见私有快照']
  return { ...diff, reason: kind === 'tests' ? 'cases' : 'rules' }
}

export function advance(row, state, note, at, evidence) {
  const allowed = {
    review: ['working', 'testing', 'ignored'],
    working: ['testing', 'review'],
    testing: ['verified', 'rejected'],
    rejected: ['working', 'testing'],
  }
  if (!allowed[row.state]?.includes(state) || !row.version || !Number.isSafeInteger(at))
    throw Error('invalid transition')
  if (!note?.trim() || note.length > 100 || /https?:|\d{11}|@|[\r\n]/i.test(note))
    throw Error('use a short sanitized summary')
  if (['ignored', 'verified'].includes(state) && !evidence) throw Error('missing evidence')
  return { ...row, state, progress: [...(row.progress || []), { at, state, note }] }
}
