import test from 'node:test'
import assert from 'node:assert/strict'
import { schedule } from '../oas/doc-schedule.mjs'
import { openStore } from '../oas/storage.mjs'
import { collectOnce } from './doc-worker.mjs'
import { syncClock } from '../public/doc-clock.js'
const now = Date.now()
const delay = 7200000
function setup(t) {
  const db = openStore(':memory:')
  t.after(() => db.close())
  db.prepare("INSERT INTO mango_doc_checks VALUES(?, '{}')").bind(now).all()
  return (command, delta = 0, run) => schedule(db, command, now + delta, run)
}
test('离线不排队，双击合并，实际领取后顺延，旧边界不再运行', (t) => {
  const act = setup(t)
  assert.equal(act('request').error, 'offline')
  act('poll')
  const old = act('status').due
  assert.equal(act('request', 100).phase, 'queued')
  assert.equal(act('request', 150).due, old)
  const { job } = act('poll', 300)
  assert.deepEqual({ ...job }, { started: now + 300, trigger: 'manual' })
  assert.equal(act('request', 400).phase, 'running')
  assert.equal(act('poll', 500).job, null)
  assert.equal(act('status', 600).due, job.started + delay)
  act('fail', 900, job.started)
  assert.equal(act('poll', old - now).job, null)
  assert.equal(act('poll', delay + 300).job.trigger, 'timer')
  assert.equal(syncClock(now + 300, null, job.started + delay).countdown, '02:00:00')
})
test('过期请求不推迟，定时和手动同时到达只领一次，失联可恢复', (t) => {
  const act = setup(t)
  act('poll')
  const { due } = act('request')
  assert.equal(act('status', 61000).phase, 'expired')
  assert.equal(act('status', 61000).due, due)
  const d = due - now
  act('poll', d - 1)
  act('request', d)
  assert.equal(act('poll', d).job.trigger, 'manual')
  assert.equal(act('poll', d).job, null)
  assert.equal(act('status', d + 600000).phase, 'failed')
})
test('执行器仅运行固定任务，失败通知，非法任务拒绝', async () => {
  const calls = []
  const job = { started: Date.now(), trigger: 'manual' }
  const send = async (command) => {
    calls.push(command)
    return { job }
  }
  await collectOnce(send, async () => calls.push('start'))
  await assert.rejects(
    collectOnce(send, async () => {
      throw Error()
    }),
  )
  job.trigger = 'other'
  await assert.rejects(collectOnce(send, async () => calls.push('invalid')))
  assert.deepEqual(calls, ['poll', 'start', 'finish', 'poll', 'fail', 'poll'])
})
