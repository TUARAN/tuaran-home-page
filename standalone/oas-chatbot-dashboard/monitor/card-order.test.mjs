import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { waitForCard, intakeCounters } from '../bridge/card-order.mjs'

test('500ms is a minimum from acceptance, not a second wait after a slow response', async () => {
  let now=1000
  const waits=[]
  const wait=at=>waitForCard(at,()=>now,async ms=>{
    waits.push(ms)
    now+=waits.length===1?ms-1:ms
  })
  await wait(1000)
  await wait(800)
  await wait(undefined)
  await wait(1300)
  assert.deepEqual(waits,[500,1,300])
})
test('intake counts use approved stages only and remove old buckets on new traffic',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const count=intakeCounters(db)
  count('received');count('received');count('float_reply');count('untrusted body')
  const rows=()=>db.prepare('SELECT stage,n FROM mango_intake ORDER BY stage').all().map(x=>[x.stage,x.n])
  assert.deepEqual(rows(),[['float_reply',1],['received',2]])
  now+=86400000
  count('duplicate')
  assert.deepEqual(rows(),[['duplicate',1]])
  db.exec('DROP TABLE mango_intake')
  assert.doesNotThrow(()=>count('received'))
})
