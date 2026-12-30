// Stage beside the active number-gated bridge. Never load the worker in a replay.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
const version = 'summary1527'
assert(dir.pathname.endsWith('/' + version + '/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const write = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry.includes('bridge-access1524.mjs') && entry === read('../access1524/index.next'))
const base = '../region1522/'
const source = read('../bridge-access1524.mjs')
assert(source.includes('access1524/number-access.mjs') && source.includes('region1522/next.mjs'))
for (const file of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(file) ||
    /^(prepare|switch|activate|health|verify|stage|upload|poll|inspect|reference-replay|region\.mjs|agent-loop\.mjs)/.test(
      file,
    )
  )
    continue
  let s = read(base + file)
  function edit(a, b) {
    assert.equal(s.split(a).length, 2, file + ': ' + a)
    s = s.replace(a, () => b)
  }
  if (file === 'guard.mjs') {
    s = "import {idleMs,remember} from './session-summary.mjs'\n" + s
    edit('const ttl=600000', 'const ttl=idleMs')
    edit(
      'session.end=now+ttl',
      `if(session.end && now >= session.end-ttl+600000){
    session.nativeTurns?.clear()
    session.lanes.clear()
    session.dialog=[]
    session.context=id()
   }
   session.end=now+ttl`,
    )
    edit(
      'return reason?protect(reason):reply',
      'if(!reason)remember(session,event)\n      return reason?protect(reason):reply',
    )
  }
  if (file === 'guard.test.mjs') edit('now+=600000', 'now+=1800000')
  if (file === 'next.mjs') {
    // Restrict FAQ aliases to a complete product question. Preserve qualifiers for the planner.
    edit('benefit(text,prev,db)', 'benefit(benefitQuestion(text),prev,db)')
    s = "import {continuePlan,declaredPrice,benefitQuestion} from './session-summary.mjs'\n" + s
    edit(
      "!publicOrder&&route(db,text).kind==='personal'",
      "!publicOrder&&route(db,text).kind==='personal'&&!declaredPrice(offerSession(),text)",
    )
    edit(
      'if(regional)return regional',
      `if(regional)return regional
  const planAnswer=(byModel=false)=>{
    const result=continuePlan(offerSession(),event,()=>fee('芒果卡流量版',null,db,4)?.text||'',byModel)
    if(!result)return
    trusted(result.source)
    return {text:result.text}
  }
  const comparison=!prev?.fit && planAnswer()
  if(comparison)return comparison`,
    )
    edit(
      'const reply=await nativeReply(event,session,recent?.name)',
      `const reply=await nativeReply(event,session,recent?.name)
      if(reply?.comparePlan) return planAnswer(true) || {text:'你想比较现在的套餐和芒果卡，还是想看芒果卡的不同档位？'}`,
    )
  }
  write(file, s.replaceAll('bridge-region1522.mjs', 'bridge-' + version + '.mjs'))
}
write('menu.local', read(base + 'menu.local'))
write('../bridge-' + version + '.mjs', source.replaceAll('region1522/', version + '/'))
write('index.before', entry)
write('index.new', entry.replace('bridge-access1524.mjs', 'bridge-' + version + '.mjs'))
