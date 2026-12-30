import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { developmentPlan } from '../lib/doc-cycle.js'

export function savePlan(dir, started, report) {
  const items = developmentPlan({ ...report, started })
  const file = resolve(dir, 'plan.json')
  writeFileSync(file + '.tmp', JSON.stringify({ started, trigger: report.trigger, items }, null, 2), {
    mode: 0o600,
  })
  renameSync(file + '.tmp', file)
  return items
}

// Evidence stays private. Bind the operator's post-deploy receipt to this exact run and snapshot.
export function publication(dir, run, kind, row, now = Date.now()) {
  const proof = readFileSync(resolve(dir, kind + '.verified.md'), 'utf8')
  const receipt = JSON.parse(readFileSync(resolve(dir, kind + '.release.json'), 'utf8'))
  const { version, snapshot, at, rollback } = receipt
  if (
    !['biz', 'play'].includes(kind) ||
    !proof.trim() ||
    !row.version ||
    snapshot !== row.version ||
    receipt.started !== Number(run) ||
    receipt.base !== row.base ||
    receipt.kind !== kind ||
    typeof version !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(version) ||
    typeof rollback !== 'string' ||
    !rollback.trim() ||
    !Number.isSafeInteger(at) ||
    at < Number(run) ||
    at > now ||
    receipt.regression !== true ||
    receipt.online !== true
  )
    throw Error('missing or mismatched publication evidence')
  return { version, snapshot, at, evidence: createHash('sha256').update(proof).digest('hex') }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = process.argv[2]
  if (!/^\d{13}$/.test(run)) throw Error('invalid run')
  const dir = resolve('runs', run)
  savePlan(dir, Number(run), JSON.parse(readFileSync(resolve(dir, 'report.json'), 'utf8')))
}
