// Run from the private collector directory before each two-hour assessment.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { savePlan } from './doc-plan.mjs'

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const last = existsSync('assessment-last') ? Number(readFileSync('assessment-last', 'utf8').trim()) : 0
if (!Number.isSafeInteger(last)) throw Error('invalid assessment cursor')
const active = read('worker-run.json').started
if (!Number.isSafeInteger(active)) throw Error('invalid collection cursor')
const runs = readdirSync('runs')
  .filter((id) => /^\d{13}$/.test(id) && +id > last && +id <= active)
  .sort()
const candidates = new Map()
const missing = []
for (const run of runs) {
  const dir = 'runs/' + run
  if (!existsSync(dir + '/report.json')) {
    missing.push(run)
    continue
  }
  const report = read(dir + '/report.json')
  const items = savePlan(dir, Number(run), report)
  for (const { id, state, key, risk } of items) {
    candidates.set(id, { run, key, state, risk, current: Number(run) === active })
  }
}
console.log(JSON.stringify({ active, missing, items: [...candidates.values()] }))
