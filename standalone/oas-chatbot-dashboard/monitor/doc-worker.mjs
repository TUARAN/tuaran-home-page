// Private collector-side entry point. The dashboard can only request the fixed local job.
import { createHmac } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
const execute = promisify(execFile)

export async function contact({ origin, key }, command, run) {
  if (!/^https:\/\/oas-[a-z0-9-]+\.oas\.139\.com$/.test(origin) || !/^[a-f0-9]{64}$/.test(key))
    throw Error('configuration')
  const body = JSON.stringify({ source: 'doc-worker', sent: Date.now(), command, run })
  const signature = createHmac('sha256', key).update(body).digest('hex')
  const response = await fetch(origin + '/api/dashboard/api/doc-worker', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', 'X-Report-Signature': signature },
    body,
  })
  if (!response.ok) throw Error('unavailable')
  return response.json()
}

export async function collectOnce(send, start) {
  const { job } = await send('poll')
  if (!job) return
  if (
    !Number.isSafeInteger(job.started) ||
    Math.abs(Date.now() - job.started) > 30000 ||
    !['timer', 'manual'].includes(job.trigger)
  )
    throw Error('invalid job')
  let result = 'fail'
  try {
    await start(job)
    result = 'finish'
  } finally {
    await send(result, job.started)
  }
}

async function main() {
  process.chdir(import.meta.dirname)
  const config = JSON.parse(readFileSync('dashboard.json', 'utf8'))
  const send = async (command, run) => {
    const response = await contact(config, command, run)
    if (command === 'poll' && Object.hasOwn(response, 'job') && !existsSync('worker-active'))
      writeFileSync('worker-active', String(Date.now()), { mode: 0o600 })
    return response
  }
  for (;;) {
    try {
      await collectOnce(send, async ({ started, trigger }) => {
        if (existsSync('runs/' + started)) throw Error('duplicate')
        writeFileSync('worker-run.json', JSON.stringify({ started, trigger }), { mode: 0o600 })
        await execute('./run.sh', [], {
          timeout: 480000,
          env: { ...process.env, DOC_STARTED: String(started), DOC_TRIGGER: trigger },
        })
      })
      await wait(6000)
    } catch {
      await wait(20000)
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
