import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
const read = f => fs.readFileSync(new URL(f,dir),'utf8')
const put = (f,s) => fs.writeFileSync(new URL(f,dir),s,{mode:0o600})
assert(dir.pathname.endsWith('/order1467/'))
const base='../live1461/'
const entry=read('../../extensions/mango-inbound/index.js')
assert(entry===read(base+'index.new') && entry.includes('bridge-live1461.mjs'))
const current=read('../bridge-live1461.mjs')
assert(current.includes('live1461/next.mjs'))
function patch(s,from,to) {
  assert.equal(s.split(from).length,2,from)
  return s.replace(from,()=>to)
}
for (const f of fs.readdirSync(new URL(base,dir))) {
  if (!/\.(mjs|json)$/.test(f) || /^(prepare|activate|mock-delivery|stage|retry|verify-preview|card-order)(-|\.)/.test(f)) continue
  let s=read(base+f)
  if (f==='next.mjs'||f==='dispatch.mjs') {
    s="import {acceptedAt,waitForCard} from './card-order.mjs'\n"+s
    s=patch(s,' if(!event.skipIntro){',` let textAcceptedAt=event.noticeAcceptedAt
 if(!event.skipIntro){`)
    s=patch(s,' if(!first?.senderMsgID)return first',` if(!first?.senderMsgID)return first
 textAcceptedAt=acceptedAt()`)
    s=patch(s," const r=await send('/v2/messaging/interaction/blank/template/outbound/'",` await waitForCard(textAcceptedAt)
 if(event.started && Date.now()-event.started+(event.queueMs||0)>=60000)throw Error('deadline')
 const r=await send('/v2/messaging/interaction/blank/template/outbound/'`)
  }
  put(f,s)
}
let bridge="import {acceptedAt,intakeCounters} from './order1467/card-order.mjs'\n"+current.replaceAll('live1461/','order1467/')
const edit=(from,to)=>{bridge=patch(bridge,from,to)}
edit('event.noticeAccepted=true','event.noticeAccepted=true;event.noticeAcceptedAt=acceptedAt()')
edit('event.started=Date.now()', 'event.started=Date.now();event.queueMs=event.started-j.created')
edit('  let tracker','  const count=intakeCounters(db)\n  let tracker')
edit('    if(parsing>=4)return end(429)',`    const markInbound=stage=>{if(!report)count(stage)}
    markInbound('received')
    if(parsing>=4){markInbound('busy');return end(429)}`)
edit('if(decodeURIComponent(target)!==uri)return end(403)', "if(decodeURIComponent(target)!==uri){markInbound('address');return end(403)}")
edit('if(size>65536)return end(413)',"if(size>65536){markInbound('oversize');return end(413)}")
edit('const parsed=await parse(Buffer.concat(chunks))',`let parsed
      try{parsed=await parse(Buffer.concat(chunks))}catch(e){markInbound('parse');return end(e.message==='Invalid XML'?400:503)}
      if(parsed.postback?.source==='float')markInbound(parsed.postback.type==='reply'?'float_reply':parsed.postback.type==='action'?'float_action':'float_invalid')`)
edit('if(!event)return end(204)',"if(!event){count('invalid');return end(204)}")
edit('.get(id))return end(204)',".get(id)){count('duplicate');return end(204)}")
edit('.n>=20)return end(429)',".n>=20){count('limited');return end(429)}")
edit("tracker?.record(id,{postback:event.postback","count('silent');tracker?.record(id,{postback:event.postback")
edit('      end(204)\n      kick()', "      count('queued');end(204)\n      kick()")
edit("}catch(e){end(e.message==='Invalid XML'", "}catch(e){markInbound('error');end(e.message==='Invalid XML'")
put('../bridge-order1467.mjs',bridge)
put('index.before',entry)
put('index.new',entry.replaceAll('bridge-live1461.mjs','bridge-order1467.mjs'))
