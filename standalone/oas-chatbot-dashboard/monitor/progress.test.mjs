import { test } from 'node:test'
import assert from 'node:assert/strict'
import { notices,pickNotice,processMessage,sendFinal,remaining,outboundSignal } from '../bridge/progress.mjs'

test('ten distinct notices can each be selected',()=>{
  assert.equal(new Set(notices).size,10)
  notices.forEach((message,i)=>assert.equal(pickNotice(n=>{assert.equal(n,10);return i}),message))
})
function scenario(t,options={}){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:100000})
  const events=[], work=Promise.withResolvers()
  const result=processMessage({
    created:Date.now(),respond:()=>work.promise,record:x=>events.push(x),
    notify:async text=>{assert(notices.includes(text));return {senderMsgID:'accepted'}},
    fallback:()=>'fallback',...options
  })
  return {events,finish:work.resolve,result,tick:ms=>t.mock.timers.tick(ms)}
}
test('fast answer cancels timer',async t=>{
  const s=scenario(t)
  s.tick(11999);s.finish('answer');assert.equal(await s.result,'answer')
  s.tick(60000);assert.deepEqual(s.events,[])
})
test('one notice from enqueue, response continues, no repeats',async t=>{
  const s=scenario(t,{created:95000})
  s.tick(6999);assert.equal(s.events.length,0)
  s.tick(1);assert.equal(s.events[0].started,12000)
  await new Promise(setImmediate)
  s.tick(29000);s.finish('card')
  assert.equal(await s.result,'card')
  assert.deepEqual(s.events.map(e=>e.state),['sending','accepted'])
})
test('failed notice does not suppress answer',async t=>{
  const s=scenario(t,{notify:async()=>{throw Error('offline')}})
  s.tick(12000);s.finish('answer')
  assert.equal(await s.result,'answer');assert.equal(s.events.at(-1).state,'unconfirmed')
})
test('blocked notice is bounded and never retried',async t=>{
  const s=scenario(t,{notify:()=>new Promise(()=>{})})
  s.tick(12000);s.finish('answer');s.tick(4000)
  assert.equal(await s.result,'answer');assert.equal(s.events.at(-1).state,'unconfirmed')
})
test('ready answer suppresses notice; late work cannot replace fallback',async t=>{
  const s=scenario(t,{ready:()=>true})
  s.tick(12000);s.tick(33000)
  assert.equal(await s.result,'fallback')
  s.finish('late');assert.deepEqual(s.events,[])
  assert.equal(sendFinal(100000,()=>remaining(18000,60000)),15000)
  s.tick(15000)
  assert.throws(()=>sendFinal(100000,outboundSignal),/deadline/)
})

import {DatabaseSync} from 'node:sqlite'
import {progressStore} from '../bridge/progress.mjs'
import {segment} from '../lib/receipt-outcome.mjs'
test('separate notice receipt survives final answer and cleanup',()=>{
  const db=new DatabaseSync(':memory:')
  db.exec("CREATE TABLE receipts(mid TEXT,channel TEXT,status TEXT,elapsed INTEGER)")
  const store=progressStore(db,segment)
  store.add('job','notice',12000,100)
  db.exec("INSERT INTO receipts VALUES('notice','api','accepted',12200),('answer','api','accepted',19000)")
  assert.deepEqual(store.read('job'),{state:'accepted',started:12000,accepted:12200,delivered:null})
  db.exec("INSERT INTO receipts VALUES('notice','5GMessage','DeliveredToTerminal',13100)")
  assert.deepEqual(store.read('job'),{state:'delivered',started:12000,accepted:12200,delivered:13100})
  db.exec('DELETE FROM receipts')
  assert.equal(store.read('job'),undefined)
  db.close()
})
