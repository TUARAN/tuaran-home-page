import { spawn } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { constants } from 'node:os'
import { pathToFileURL } from 'node:url'

export function compare(current, prior = []) {
  const old = new Map(prior.filter(s => s.code === 0).map(s => [s.command, s.ms]))
  return current.map(s => ({
    ...s, deltaMs: s.code === 0 && old.has(s.command) ? s.ms - old.get(s.command) : null,
  }))
}

export async function measure(commands, onStep = () => {}) {
  const steps = []
  for (const command of commands) {
    const start = performance.now()
    const child = spawn(command, { shell: true, stdio: 'inherit', detached: process.platform !== 'win32' })
    let interrupted
    const stop = signal => {
      interrupted = signal
      try {
        if (process.platform === 'win32') child.kill(signal)
        else process.kill(-child.pid, signal)
      } catch (err) { if (err.code !== 'ESRCH') throw err }
    }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
    const result = await new Promise(resolve => {
      child.once('error', () => resolve({ code: 127 }))
      child.once('close', (code, signal) => {
        const reason = interrupted || signal
        resolve({ code: reason ? 128 + constants.signals[reason] : code, signal: reason || null })
      })
    })
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
    const step = { command, ms: Math.round(performance.now() - start), ...result }
    steps.push(step)
    onStep(step)
    if (step.code !== 0) break
  }
  return steps
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [name = 'audit', file = 'build-timing.jsonl'] = process.argv.slice(2)
  const { scripts } = JSON.parse(readFileSync('package.json'))
  const profiles = {
    audit: [scripts['edge:audit'], scripts['edge:imports']],
    admin: scripts['pages:build:admin'].split(' && '),
    public: scripts['pages:build:public'].split(' && '),
  }
  if (!Object.hasOwn(profiles, name)) throw Error('选择 audit、admin 或 public')
  let prior = []
  try {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line) continue
      try {
        const row = JSON.parse(line)
        if (row.name === name && Array.isArray(row.steps)) prior = row.steps
      } catch { /* skip incomplete log lines */ }
    }
  } catch (err) { if (err.code !== 'ENOENT') throw err }
  const started = new Date().toISOString()
  const steps = await measure(profiles[name], step => console.log('[timing]', step.command, step.ms, 'ms', step.code))
  const report = { name, started, steps: compare(steps, prior) }
  process.exitCode = steps.at(-1).code
  appendFileSync(file, JSON.stringify(report) + '\n')
  console.table(report.steps)
}
