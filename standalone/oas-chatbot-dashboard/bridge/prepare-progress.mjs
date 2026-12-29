import fs from 'node:fs'
import assert from 'node:assert/strict'
import { integrateProgress } from './progress-integration.mjs'
const d='slow1448/', old='quota1446/'
const read=f=>fs.readFileSync(f,'utf8')
const write=(f,s)=>fs.writeFileSync(f,s,{mode:0o600})
const entry=read('../extensions/mango-inbound/index.js')
assert(entry===read(old+'index.before') && read('bridge-post1444.mjs')===read(old+'base'))
assert(entry.includes('bridge-post1444'))
const base=read('bridge-quota1446.mjs')
assert(base.includes('quota1446/next.mjs'))
const files = new Map()
for(const f of fs.readdirSync(old)){
  if(!/\.(mjs|json)$/.test(f)||['prepare.mjs','activate.mjs','mock-delivery.mjs','stage.mjs','retry.mjs'].includes(f))continue
  const data=read(old+f)
  files.set(d+f,['next.mjs','dispatch.mjs','clock.mjs'].includes(f)?integrateProgress(f,data):data)
}
files.set('csp-slow1448.mjs',integrateProgress('csp',read('csp-natural1228.mjs')))
files.set(d+'sync.mjs',integrateProgress('sync',read('post1444/sync.mjs')))
files.set(d+'receipt-outcome.mjs',read('post1444/receipt-outcome.mjs'))
files.set('bridge-slow1448.mjs',integrateProgress('bridge',base.replaceAll(old,d)))
files.set(d+'index.before',entry)
files.set(d+'index.new',entry.replace('bridge-post1444','bridge-slow1448'))
for(const [file,data] of files)write(file,data)
