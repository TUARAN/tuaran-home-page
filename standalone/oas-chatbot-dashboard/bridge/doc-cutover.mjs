// Run on the SMS instance from an isolated, reviewed release directory.
// The before/after entry files and probe are prepared by the release operator, never by a document.
import { readFileSync, writeFileSync, renameSync, statSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

export function cutover({ before, after, read, write, idle, restart, verify, record }) {
  if (!before || !after || before === after || read() !== before) throw Error('entry drift')
  idle()
  if (read() !== before) throw Error('entry drift')
  record('prepared')
  write(after)
  try {
    restart()
    verify('candidate')
    if (read() !== after) throw Error('entry drift')
    record('verified')
    return 'verified'
  } catch {
    try {
      if (read() !== after) throw Error('entry drift')
      write(before)
      restart()
      verify('previous')
      if (read() !== before) throw Error('restore failed')
    } catch {
      record('rollback_failed')
      return 'rollback_failed'
    }
    record('rolled_back')
    return 'rolled_back'
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const entry = '../../extensions/mango-inbound/index.js'
  const read = (file) => readFileSync(file, 'utf8')
  const check = JSON.parse(read('regression.json'))
  if (
    !Number.isSafeInteger(check.started) ||
    !check.snapshot ||
    check.passed !== true ||
    check.failed !== 0 ||
    !Number.isSafeInteger(check.total) ||
    check.total < 1 ||
    !existsSync('verify-live.mjs') ||
    existsSync('cutover.json')
  )
    throw Error('release not ready')
  const result = cutover({
    before: read('index.before'),
    after: read('index.new'),
    read: () => read(entry),
    write(contents) {
      const tmp = entry + '.doc-' + process.pid
      writeFileSync(tmp, contents, { mode: statSync(entry).mode, flag: 'wx' })
      renameSync(tmp, entry)
    },
    idle() {
      const db = new DatabaseSync('../jobs.db', { readOnly: true })
      try {
        if (
          db
            .prepare(
              "SELECT 1 FROM jobs WHERE state IN ('queued','processing','pending') OR body IS NOT NULL LIMIT 1",
            )
            .get() ||
          db.prepare('SELECT 1 FROM audit_queue WHERE dirty=1 LIMIT 1').get()
        )
          throw Error('queue busy')
      } finally {
        db.close()
      }
    },
    restart: () =>
      execFileSync('openclaw', ['gateway', 'restart', '--safe'], { timeout: 120000, stdio: 'ignore' }),
    verify(target) {
      const evidence = JSON.parse(
        execFileSync(process.execPath, ['verify-live.mjs', target], {
          timeout: 180000,
          encoding: 'utf8',
        }),
      )
      if (
        evidence.target !== target ||
        !['health', 'ready', 'signature', 'preview', 'queue'].every((k) => evidence[k] === true)
      )
        throw Error('live probe failed')
    },
    record(state) {
      writeFileSync(
        'cutover.tmp',
        JSON.stringify({ state, at: Date.now(), snapshot: check.snapshot, started: check.started }),
        { mode: 0o600 },
      )
      renameSync('cutover.tmp', 'cutover.json')
    },
  })
  console.log(result)
  if (result !== 'verified') process.exitCode = 1
}
