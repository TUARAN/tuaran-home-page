// Launch from the collector directory. Each invocation updates one signed report.
import fs from 'node:fs'
import { mark, closeTicket } from './doc-job.mjs'
import { compareReference, advance } from './doc-tracking.mjs'
import { compare } from './doc-diff.mjs'
import { sendReport } from './send-report.mjs'
import { publication, savePlan } from './doc-plan.mjs'

const [run, kind, state, reason] = process.argv.slice(2)
if (!/^\d{13}$/.test(run)) throw Error('invalid run')
const dir = 'runs/' + run + '/'
const read = (f) => JSON.parse(fs.readFileSync(f + '.json', 'utf8'))
const save = (f, data) => {
  fs.writeFileSync(f + '.tmp', JSON.stringify(data), { mode: 0o600 })
  fs.renameSync(f + '.tmp', f + '.json')
}
const references = ['requirements', 'tests']
function inspect(k) {
  try {
    const data = read(dir + k)
    if (data.error) return { state: 'failed', reason: data.error }
    const base = fs.existsSync(k + '.base.json') ? read(k + '.base') : null
    const d = references.includes(k) ? compareReference(k, base, data) : compare(k, base, data)
    if (d.state === 'review' && !d.reason) d.reason = 'assets'
    const file = k + '.' + d.version + '.progress'
    if (d.state !== 'same' && fs.existsSync(file + '.json')) {
      const prior = read(file)
      if (prior.base === d.base && prior.version === d.version) return prior
    }
    return d
  } catch (e) {
    return { state: 'failed', reason: ['incomplete', 'schema'].includes(e.message) ? e.message : 'read' }
  }
}

const report = fs.existsSync(dir + 'report.json')
  ? read(dir + 'report')
  : Object.fromEntries(['biz', 'play', ...references].map((k) => [k, inspect(k)]))
if (['manual', 'timer'].includes(process.env.DOC_TRIGGER)) report.trigger = process.env.DOC_TRIGGER
if (kind) {
  const latest = fs.existsSync('worker-run.json') ? read('worker-run').started : Number(run)
  if (!['biz', 'play', ...references].includes(kind)) throw Error('invalid source')
  const row = report[kind]
  if (Number(run) !== latest && state !== 'published') {
    const latestRow = read('runs/' + latest + '/report')[kind]
    if (
      !['working', 'testing', 'verified'].includes(state) ||
      !latestRow?.version ||
      latestRow.version !== row?.version ||
      latestRow.base !== row.base ||
      ['failed', 'absent', 'same', 'ignored'].includes(latestRow.state)
    )
      throw Error('superseded collection')
  }
  const next = inspect(kind)
  if (
    !row?.version ||
    row.version !== next.version ||
    row.base !== next.base ||
    JSON.stringify(row.progress) !== JSON.stringify(next.progress)
  )
    throw Error('stale')
  const proof = dir + kind + '.verified.md'
  const evidence = fs.existsSync(proof) && fs.readFileSync(proof, 'utf8').trim()
  if (references.includes(kind)) {
    report[kind] = advance(row, state, reason, Date.now(), evidence)
  } else {
    const allowed = {
      review: ['terms', 'assets'],
      working: ['copy'],
      testing: ['copy'],
      pending: ['offline'],
      rejected: ['check'],
      published: ['copy'],
      ignored: ['layout'],
    }
    if (
      !Object.hasOwn(allowed, state) ||
      !allowed[state].includes(reason) ||
      !['assess', 'pending', 'review', 'rejected', 'working', 'testing'].includes(row.state)
    )
      throw Error('invalid disposition')
    if (state === 'ignored' && row.state === 'review') throw Error('review required')
    if (['published', 'ignored'].includes(state) && !evidence) throw Error('missing evidence')
    if (state === 'testing' && row.state !== 'working') throw Error('implementation required')
    if (state === 'published') {
      if (row.state !== 'testing') throw Error('regression required')
      row.release = publication(dir, run, kind, row)
    }
    const progress = [
      ...(row.progress || []),
      {
        at: Date.now(),
        state,
        note: {
          working: '准备隔离候选',
          testing: '提交回归',
          published: '已核验线上版本',
          review: '等待确认',
          pending: '发布通道不可用',
          rejected: '验证失败',
          ignored: '仅排版变化',
        }[state],
      },
    ]
    Object.assign(row, { state, reason, progress })
  }
  if (['working', 'testing', 'verified', 'published'].includes(state)) {
    const job = await mark(run, kind, report[kind], state)
    report[kind].approval = { mode: job.mode, risk: job.risk, decided: job.decided }
  }
  if (!['verified', 'published', 'ignored'].includes(state))
    save(kind + '.' + row.version + '.progress', report[kind])
}
save(dir + 'report', report)
savePlan(dir, Number(run), report)
await sendReport({ source: 'docs', started: Number(run), report })
// Retry the same persisted report after an upload failure, never advance a newer base backwards.
for (const k of ['biz', 'play', ...references]) {
  const row = report[k]
  if (!['verified', 'published', 'ignored'].includes(row?.state)) continue
  const current = inspect(k)
  if (row.version && current.version === row.version && current.base === row.base)
    save(k + '.base', read(dir + k))
}
closeTicket(run, report)
console.log(run, '记录已写入 OAS')
