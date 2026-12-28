// LaunchAgent, installed separately from the checked-out repository.
// A local outbox survives lost connectivity or an expired Wrangler login.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { collect, collectProduction } from './probes.mjs'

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
const report = production ? await collectProduction(fetch, productionRuntime()) : await collect(config.env)
const file = started + '.pending'
writeFileSync(file, JSON.stringify({ started, finished: Date.now(), report }), { mode: 0o600, flag: 'wx' })
for (const path of readdirSync('.')
  .filter((f) => /^\d{13}\.pending$/.test(f))
  .sort()
  .reverse()) {
  const entry = JSON.parse(readFileSync(path, 'utf8'))
  if (!Number.isSafeInteger(entry.started) || !Number.isSafeInteger(entry.finished))
    throw Error('invalid time')
  const payload = JSON.stringify(entry.report).replaceAll("'", "''")
  const sql =
    'INSERT OR IGNORE INTO checks(started,finished,source,report) VALUES (' +
    entry.started +
    ',' +
    entry.finished +
    `,'${source}','` +
    payload +
    "')"
  const result = execFileSync(
    config.wrangler,
    ['d1', 'execute', 'HEALTH', '--remote', '--config', 'wrangler.toml', '--json', '--command', sql],
    { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  if (!JSON.parse(result)[0]?.success) throw Error('D1 write failed')
  unlinkSync(path)
  console.log('Uploaded', entry.started, Object.keys(entry.report).length)
}
