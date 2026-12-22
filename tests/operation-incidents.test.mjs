import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { readOperations, reconcileOperations, recordOperation } from '../lib/admin/operationIncidents.js'

function database() {
  const sql = new DatabaseSync(':memory:')
  for (const file of ['0109_community_actions', '0122_community_action_events_account_index', '0168_operation_incidents']) {
    sql.exec(readFileSync(new URL('../migrations/' + file + '.sql', import.meta.url), 'utf8'))
  }
  return {
    sql,
    prepare: query => ({ bind: (...params) => () => {
      const stmt = sql.prepare(query)
      return query.startsWith('SELECT') ? { results: stmt.all(...params) } : { meta: stmt.run(...params) }
    } }),
    batch: list => list.map(run => run()),
  }
}

test('共享账号按最新实例判定，重复巡检幂等，分派和处置分开，验收后拒绝追加', async () => {
  const db = database()
  db.sql.exec(`INSERT INTO community_action_devices VALUES
    ('a','x','','TuaranX',1,1), ('b','x','','tuaranx',100,1), ('c','x','','other',1,1)`)
  await reconcileOperations(db, 300100)
  assert.equal((await readOperations(db)).incidents.length, 0)
  await reconcileOperations(db, 300101)
  await reconcileOperations(db, 300102)
  const { incidents } = await readOperations(db, 300102)
  assert.equal(incidents.length, 1)
  const action = { id: incidents[0].id, executor: 'T3' }
  assert.equal(await recordOperation(db, { ...action, executor: ' ' }), 400)
  assert.equal(await recordOperation(db, action, 300103), 200)
  await recordOperation(db, { ...action, method: '刷新' }, 300110)
  await recordOperation(db, { ...action, method: '重开' }, 300120)
  const event = (time, account = 'tuaranx', result = 'success') =>
    db.sql.prepare("INSERT INTO community_action_events VALUES (?, 'b','x','like',?,'',?,'','',?,?)").run(String(time), result, account, time, time)
  event(300111)
  event(300124, 'other')
  event(300125, 'tuaranx', 'failed')
  event(300200)
  db.sql.exec("UPDATE community_action_devices SET last_seen_at=300122 WHERE id='b'")
  await reconcileOperations(db, 300130)
  const [row] = (await readOperations(db, 300130)).incidents
  assert.equal(row.actions.length, 3)
  assert.equal(row.heartbeat, 300122)
  assert.equal(row.receipt, null)
  event(300140)
  await reconcileOperations(db, 300150)
  assert.equal((await readOperations(db, 300150)).incidents[0].receipt, 300140)
  assert.equal(await recordOperation(db, action), 409)
})

test('恢复心跳后再次离线，旧单未验收，另建新单', async () => {
  const db = database()
  db.sql.exec("INSERT INTO community_action_devices VALUES ('a','x','','tuaranx',1,1)")
  await reconcileOperations(db, 310000)
  db.sql.exec("UPDATE community_action_devices SET last_seen_at=320000")
  await reconcileOperations(db, 330000)
  await reconcileOperations(db, 630000)
  const { incidents } = await readOperations(db, 630000)
  assert.deepEqual(incidents.map(i => [i.ended, i.receipt]), [[null,null],[630000,null]])
})

test('分派不计入处置，成功回执只归最后一次处置', async () => {
  const { reviewOperations } = await import('../lib/admin/operationReview.js')
  const actions = [
    { executor: '站长', method: '', recorded: 2 },
    { executor: 'T3', method: '刷新', recorded: 5 },
    { executor: 'Grokbot', method: '重开', recorded: 7 },
  ]
  const groups = reviewOperations([{ detected: 1, receipt: 9, ended: 10, actions }])
  assert.equal(groups.length, 2)
  assert.deepEqual(groups[0].response, [4])
  assert.equal(groups[0].verified, 0)
  assert.deepEqual(groups[1].recovery, [2])
  assert.equal(groups[1].verified, 1)
})

test('任务 API 在读写数据库前校验身份和来源，不向其他站点开放', async () => {
  const source = readFileSync(new URL('../app/api/admin/operation-tasks/route.js', import.meta.url), 'utf8')
  const route = source.replace(/^import .*$/gm, '') + `
    const getOwnerOrReject = async req => req.owner ? { ok:true } : { ok:false, response:new Response(null, {status:403}) }
    function getD1() { throw Error('unexpected D1 access') }
  `
  const { GET, POST } = await import('data:text/javascript,' + encodeURIComponent(route))
  assert.equal((await GET({})).status, 403)
  const unavailable = await GET({ owner: true })
  assert.equal(unavailable.status, 503)
  assert.deepEqual(await unavailable.json(), { error: 'LEDGER_UNAVAILABLE' })
  assert.equal((await POST({})).status, 403)
  const req = new Request('https://admin.2aran.com/api/admin/operation-tasks', {
    method:'POST', headers:{ origin:'https://x.2aran.com', 'content-type':'application/json' }, body:'{"action":"sync"}',
  })
  req.owner = true
  assert.equal((await POST(req)).status, 403)
})

test('站长打开任务台只读取私有操作记录，不触发巡检或缓存', async () => {
  const source = readFileSync(new URL('../app/api/admin/operation-tasks/route.js', import.meta.url), 'utf8')
  const route = source.replace(/^import .*$/gm, '') + `
    const getOwnerOrReject = async () => ({ ok: true })
    const getD1 = () => 'database'
    const readOperationLedger = async db => db === 'database' ? [{ method: '重开窗口' }] : []
  `
  const { GET } = await import('data:text/javascript,' + encodeURIComponent(route))
  const response = await GET({})
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await response.json(), { actions: [{ method: '重开窗口' }] })
})
