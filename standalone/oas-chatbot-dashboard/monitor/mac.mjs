// LaunchAgent, installed separately from the checked-out repository.
// Keep pending reports until OAS confirms the write.
import { sendReport } from './send-report.mjs'
import { readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import * as probes from './probes.mjs'

const config = JSON.parse(readFileSync('settings.json', 'utf8'))
const started = Date.now()
const production = config.environment === 'production'
const source = production ? 'mac-prod' : 'mac'
function productionRuntime() {
  const load = (path) => {
    try {
      return JSON.parse(readFileSync(path, 'utf8')) || {}
    } catch {
      return {}
    }
  }
  const { base, custom } = load('runtime.json')
  const callback = load(process.env.HOME + '/.config/oas-mango/callback.json')
  return { base, custom, callback }
}
const report = production ? await probes.collectProduction(fetch, productionRuntime()) : await probes.collect(config.env)
const file = started + '.pending'
writeFileSync(file, JSON.stringify({ started, finished: Date.now(), report }), { mode: 0o600, flag: 'wx' })
for (const path of readdirSync('.')
  .filter((f) => /^\d{13}\.pending$/.test(f))
  .sort()
  .reverse()) {
  const entry = JSON.parse(readFileSync(path, 'utf8'))
  if (!Number.isSafeInteger(entry.started) || !Number.isSafeInteger(entry.finished))
    throw Error('invalid time')
  await sendReport({ ...entry, source })
  unlinkSync(path)
  console.log('Uploaded to OAS', entry.started)
}
