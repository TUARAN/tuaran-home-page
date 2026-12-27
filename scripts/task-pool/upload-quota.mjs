import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { quota } from './quota.mjs'

const dir = join(homedir(), '.tony-task-pool')
const rows = quota()
const last = join(dir, 'quota-uploaded')
let at = 0
try {
  at = Number(readFileSync(last, 'utf8'))
} catch {}
if (
  rows.length &&
  rows[0].at > at &&
  rows.every((w) => w.reset > Date.now() && Date.now() - w.at < 7200000)
) {
  const key = readFileSync(join(dir, 'quota.key'), 'utf8').trim()
  if (!/^[a-f0-9]{64}$/.test(key)) throw Error('设备凭据无效')
  const response = await fetch('https://admin.2aran.com/api/admin/task-pool', {
    method: 'PUT',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(rows.map(({ at, left, reset, minutes }) => ({ at, left, reset, minutes }))),
  })
  if (response.status !== 204) throw Error('额度上传失败 ' + response.status)
  writeFileSync(last, String(rows[0].at), { mode: 0o600 })
}
