import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
assert(dir.pathname.endsWith('/loop1486/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const put = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const base = '../follow1484/'
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry === read(base + 'index.before'))
for (const f of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(f) ||
    /^(prepare|activate|stage|upload|register|verify-|poll|import-|assemble)/.test(f)
  )
    continue
  let s = read(base + f)
  function edit(a, b) {
    assert.equal(s.split(a).length, 2, f + ':' + a)
    s = s.replace(a, () => b)
  }
  if (f === 'menu-replay.test.mjs') {
    s = s.replaceAll('bridge-follow1484', 'bridge-loop1486')
    put('menu.local', read(base + 'menu.local'))
  }
  if (f === 'card-runtime.mjs')
    s +=
      "\nimport {catalog as offerCatalog} from './mango-offer.mjs'\nexport const offerRows=offerCatalog(rows,load('approved.json'))\n"
  if (f === 'voice-route.mjs') s += '\nexport {gate}\n'
  if (f === 'summary.mjs') s += '\nexport {verify}\n'
  if (f === 'network.mjs') {
    edit(
      'const {rows}=batch',
      'const {rows}=batch; if(task.nativeEvidence)return {rows:rows.slice(0,5),task,topic,today}',
    )
    s += `
export async function publicEvidence(source,topic,need){
 const task=plan(topic,null,true)
 if(task?.kind!=='web'||!['fresh','verify'].includes(need)||!allowLookup(source,{...task,need}))return
 return search(task.topic,null,null,{...task,nativeEvidence:true,need,question:source})
}
`
  }
  if (f === 'sync.mjs') {
    edit(
      'memoryReady=response.status===204',
      "if(response.status===204)loopReady=response.headers?.get('x-mango-loop')==='1';memoryReady=response.status===204",
    )
    edit('let memoryReady=false', 'let loopReady=false,memoryReady=false')
    edit('v2=true;ready=true;', "v2=true;ready=true;loopReady=h.headers?.get('x-mango-loop')==='1';")
    edit(
      'if(v2&&memoryReady)return x.data;const data=JSON.parse(x.data);',
      'if(v2&&memoryReady&&loopReady)return x.data;const data=JSON.parse(x.data);if(!loopReady&&data.safety)delete data.safety.loop;',
    )
  }
  if (f === 'next.mjs' || f === 'dispatch.mjs') {
    s = "import {nativeReply} from './native-reply.mjs'\n" + s
    edit(
      'const pair=paired(text)',
      `if(process.env.MANGO_AGENT_LOOP==='1'&&ask===call&&!event.postback&&!prev&&!paired(text)){
     const reply=await nativeReply(event,offerSession())
     if(reply)return reply
   }
   const pair=paired(text)`,
    )
  }
  put(f, s)
}
put('../bridge-loop1486.mjs', read('../bridge-follow1484.mjs').replaceAll('follow1484/', 'loop1486/'))
put('index.before', entry)
put('index.new', read(base + 'index.new').replaceAll('bridge-follow1484.mjs', 'bridge-loop1486.mjs'))
