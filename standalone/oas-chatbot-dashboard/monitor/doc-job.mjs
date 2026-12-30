// Run only inside the private Mac collector directory. No shell commands come from documents.
import fs from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { contact } from './doc-worker.mjs'

const file = 'approval-ticket.json'
const read = (path) => JSON.parse(fs.readFileSync(path, 'utf8'))
const send = (command, data) => contact(read('dashboard.json'), command, data)
const write = (task) => {
  fs.writeFileSync(file + '.tmp', JSON.stringify(task), { mode: 0o600 })
  fs.renameSync(file + '.tmp', file)
}
function digest(path) {
  const data = fs.readFileSync(path, 'utf8')
  if (!data.trim()) throw Error('missing evidence')
  return createHash('sha256').update(data).digest('hex')
}
export async function take() {
  const current = fs.existsSync(file) ? read(file) : null
  if (current?.id) return current
  if (!current)
    fs.writeFileSync(file, JSON.stringify({ token: randomBytes(32).toString('hex') }), {
      flag: 'wx',
      mode: 0o600,
    })
  const { token } = read(file)
  const { task } = await send('claim', { token })
  if (task) {
    if (
      task.token !== token ||
      !Number.isSafeInteger(task.run) ||
      !['biz', 'play', 'requirements', 'tests'].includes(task.key)
    )
      throw Error('invalid ticket')
    write(task)
  }
  return task
}
export async function mark(run, kind, row, state) {
  const ticket = read(file)
  const { id, token } = ticket
  if (
    !id ||
    ticket.run !== Number(run) ||
    ticket.key !== kind ||
    ticket.snapshot !== row.version ||
    ticket.base !== row.base
  )
    throw Error('approval does not match snapshot')
  const dir = 'runs/' + run + '/' + kind
  const data = { id, token, state }
  if (['deploying', 'verified'].includes(state)) {
    const check = read(dir + '.regression.json')
    if (
      check.snapshot !== row.version ||
      check.started !== Number(run) ||
      check.passed !== true ||
      check.failed !== 0 ||
      !Number.isSafeInteger(check.total) ||
      check.total < 1
    )
      throw Error('regression failed or missing')
    data.regression = true
    data.evidence = digest(dir + '.verified.md')
  }
  if (state === 'published') {
    const cutover = read(dir + '.cutover.json')
    if (
      cutover.state !== 'verified' ||
      cutover.started !== Number(run) ||
      cutover.snapshot !== row.version
    )
      throw Error('missing online cutover proof')
    Object.assign(data, { evidence: row.release.evidence, version: row.release.version, online: true })
  }
  if (['failed', 'rolled_back', 'rollback_failed'].includes(state))
    data.evidence = digest(dir + '.failure.md')
  const { task } = await send('progress', data)
  if (!task || task.state !== state || task.id !== id)
    throw Error('approval expired, changed or blocked')
  write({ ...task, token })
  return task
}
export function closeTicket(run, report) {
  if (!fs.existsSync(file)) return
  const job = read(file)
  if (
    job.run !== Number(run) ||
    !['published', 'verified', 'failed', 'rolled_back', 'rollback_failed'].includes(job.state)
  )
    return
  if (['published', 'verified'].includes(job.state) && report[job.key]?.state !== job.state) return
  const { token, ...receipt } = job
  fs.writeFileSync('runs/' + run + '/' + job.key + '.approval.json', JSON.stringify(receipt), {
    mode: 0o600,
  })
  fs.unlinkSync(file)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const command = process.argv[2]
  if (command === 'take') {
    const job = await take()
    console.log(
      job
        ? JSON.stringify({
            run: job.run,
            key: job.key,
            state: job.state,
            risk: job.risk,
            mode: job.mode,
            suggestion: job.suggestion,
          })
        : 'no job',
    )
  } else {
    const { run, key } = read(file)
    if (!['deploying', 'failed', 'rolled_back', 'rollback_failed'].includes(command))
      throw Error('invalid stage')
    const report = read('runs/' + run + '/report.json')
    await mark(run, key, report[key], command)
    closeTicket(run, report)
    console.log(command)
  }
}
