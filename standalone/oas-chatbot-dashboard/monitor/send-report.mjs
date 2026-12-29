import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'

export async function sendReport(entry, configFile = 'dashboard.json') {
  const { origin, key } = JSON.parse(readFileSync(configFile, 'utf8'))
  if (!/^https:\/\/oas-[a-z0-9-]+\.oas\.139\.com$/.test(origin) || !/^[a-f0-9]{64}$/.test(key))
    throw Error('Invalid OAS configuration')
  const body = JSON.stringify({ ...entry, sent: Date.now() })
  const signature = createHmac('sha256', key).update(body).digest('hex')
  const res = await fetch(origin + '/api/dashboard/api/report', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(18000),
    headers: { 'Content-Type': 'application/json', 'X-Report-Signature': signature },
    body,
  })
  if (res.status !== 204) throw Error('OAS upload failed: ' + res.status)
}
