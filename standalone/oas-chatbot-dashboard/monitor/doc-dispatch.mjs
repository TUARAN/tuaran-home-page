// LaunchAgent working directory is the private Mac collector. The trigger contains no document data.
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { take } from './doc-job.mjs'
export async function dispatch(dir, claim, post, now = Date.now()) {
  if (!fs.existsSync(dir + '/active')) return
  const task = await claim()
  if (!task) return
  const path = dir + '/dispatch.json'
  const last = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, 'utf8')) : {}
  if (last.id === task.id && now - last.at < 3600000) return
  const url = new URL(fs.readFileSync(dir + '/trigger.url', 'utf8').trim())
  if (url.protocol !== 'https:' || url.host !== 'relay.t3.codes') throw Error('invalid destination')
  const result = await post(url, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(12000),
  })
  if (!result.ok) throw Error('trigger unavailable')
  fs.writeFileSync(path + '.tmp', JSON.stringify({ id: task.id, at: now }), { mode: 0o600 })
  fs.renameSync(path + '.tmp', path)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await dispatch('cycle1533', take, fetch)
  } catch {
    console.error(new Date().toISOString(), '审批任务未能领取或唤醒，下一轮重试')
    process.exitCode = 1
  }
}
