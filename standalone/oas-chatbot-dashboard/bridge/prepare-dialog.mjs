// Stage beside the active number-gated bridge. Never load the worker in a replay.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
const version = 'dialog1534'
assert(dir.pathname.endsWith('/' + version + '/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const write = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry.includes('bridge-summary1527.mjs') && entry === read('../summary1527/index.new'))
const base = '../summary1527/'
const source = read('../bridge-summary1527.mjs')
assert(source.includes('access1524/number-access.mjs') && source.includes('summary1527/next.mjs'))
for (const file of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(file) ||
    /^(prepare|switch|activate|health|verify|stage|upload|poll|inspect|reference-replay|region\.mjs|agent-loop\.mjs|session-summary\.mjs|business-context\.mjs)/.test(
      file,
    )
  )
    continue
  let s = read(base + file)
  function edit(a, b) {
    assert.equal(s.split(a).length, 2, file + ': ' + a)
    s = s.replace(a, () => b)
  }
  if (file === 'preview.mjs') {
    s = "import { planPreview } from './plan-preview.mjs'\n" + s
    const anchor = "if(JSON.parse(raw).scenario==='variety-follow'){"
    edit(anchor, `if(JSON.parse(raw).scenario==='plan-follow'){
      if(position||text!=='你能干嘛')return stop(400)
      const result=await planPreview(respond,event.sender)
      return stop(200,{...result,ms:Date.now()-started})
    }
    ${anchor}`)
  }
  if (file === 'guard.mjs') edit('remember(session,event)', 'remember(session,event,reply)')
  if (file === 'next.mjs') {
    s =
      "import {catalogTopic,stageTopic,currentTopic,explainBusiness,wantsComparison,missingComparisonTarget} from './business-context.mjs'\n" +
      s
    edit(
      'function businessCard(event,id,h){',
      'function businessCard(event,id,h){stageTopic(event,db.business[id-1])',
    )
    edit('if(row?.name===event.text){', 'if(row?.name===event.text){stageTopic(event,row)')
    edit(
      'if(Boolean(offer.target)===false)',
      "stageTopic(event,db.business.find(r=>r.name==='芒果卡有什么权益'));if(Boolean(offer.target)===false)",
    )
    edit('trusted(exact.row[2])', 'stageTopic(event,exact);trusted(exact.row[2])')
    edit(
      "if(event.diagnostics?.includes('retry_search')",
      "catalogTopic(db,event)\n    if(event.diagnostics?.includes('retry_search')",
    )
    edit(
      'const regional = regionReply(event,rotation,contexts,user)',
      `const dialog=offerSession()
  const explanation=explainBusiness(dialog,event,db)
  if(explanation){trusted(explanation.source);return {text:explanation.text}}
  const regional = !dialog?.plan?.comparing && regionReply(event,rotation,contexts,user,currentTopic(dialog,event))`,
    )
    edit(
      'if(reply?.comparePlan)',
      `if(reply?.explainBusiness){
        const explained=explainBusiness(session,event,db,true)
        if(explained){trusted(explained.source);return {text:explained.text}}
        return planAnswer(true)||{text:'你想先比月费，还是先看流量够不够？'}
      }
      if(reply?.comparePlan)`,
    )
    const save = "if(!['ASK','UNKNOWN','PRIVATE'].includes(code)){"
    edit(
      save,
      `if(!event.postback && !intent?.context && missingComparisonTarget(text,db.business.find(row=>'B'+row.id===code))){
    const opening=continuePlan(offerSession(),event,()=>'',false,true)
    if(opening)return {text:opening.text}
  }
  ${save}`,
    )
    edit(
      'const comparison=!prev?.fit && planAnswer()',
      'const comparison=(!prev?.fit||wantsComparison(text)) && planAnswer()',
    )
  }
  write(file, s.replaceAll('bridge-summary1527.mjs', 'bridge-' + version + '.mjs'))
}
write('menu.local', read(base + 'menu.local'))
write('../bridge-' + version + '.mjs', source.replaceAll('summary1527/', version + '/'))
write('index.before', entry)
write('index.new', entry.replace('bridge-summary1527.mjs', 'bridge-' + version + '.mjs'))
