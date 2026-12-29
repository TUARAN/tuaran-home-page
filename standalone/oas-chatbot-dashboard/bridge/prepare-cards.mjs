// Build an isolated candidate. This script never changes the active plugin.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
const put = (name, s) => fs.writeFileSync(new URL(name, dir), s, { mode: 0o600 })
const read = (name) => fs.readFileSync(new URL(name, dir), 'utf8')
assert.equal(dir.pathname.split('/').at(-2), 'cards1455')
const base = '../picks1450b/'
assert(read('../../extensions/mango-inbound/index.js').includes('bridge-picks1450b.mjs'))
for (const name of fs.readdirSync(new URL(base, dir))) {
  if (
    /\.(mjs|json)$/.test(name) &&
    !['prepare.mjs', 'activate.mjs', 'mock-delivery.mjs', 'stage.mjs', 'retry.mjs'].includes(name)
  )
    put(name, read(base + name))
}
function edit(text, from, to) {
  assert.equal(text.split(from).length, 2, from)
  return text.replace(from, () => to)
}
put('assets.mjs', "export {compose,available} from './card-runtime.mjs'\n")
let s = read('../post1444/buttons.mjs').replace('../cards1229b/corpus.mjs', './corpus.mjs')
s = edit(
  s,
  'const retired=',
  "const businessKeys=new Map(current().business.filter(r=>![26,27,28].includes(r.id)).map(r=>[r.name,'B'+r.id]))\nconst retired=",
)
s = edit(
  s,
  'const detail=',
  "if(!invalid&&type==='reply'&&['card','float'].includes(p)&&businessKeys.has(k)){x.text=k;x.postback={source,type,result:'matched',key:businessKeys.get(k),label:businessKeys.get(k)};return x}\n const detail=",
)
put('buttons.mjs', s)
for (const f of ['next.mjs', 'dispatch.mjs']) {
  let next = read(base + f)
  next = edit(next, 'trusted(offer.answer)', "if (!offer.target) event.businessKey='B10'\n    trusted(offer.answer)")
  next = edit(
    next,
    'const text=business[id]||fallback',
    "const text=id===28?business[id]:id===22?'想看看芒果卡都能玩什么？可以从权益专区逛起，点「怎么进专区」就能看到路径。':id===29?'办理前记得先核对套餐是否互斥，点「芒果包办理」看看具体条件吧。':'想了解'+name+'的话，点「查看说明」就能看到具体步骤。'",
  )
  next = edit(
    next,
    'const result=await trace(event,()=>run(event))',
    `const result=await trace(event,()=>{
      const clicked=event.postback
      if(clicked?.result==='matched'&&clicked.type==='reply'&&/^B[0-9]+$/.test(clicked.key)){
        const row=db.business[Number(clicked.key.slice(1))-1]
        if(row?.name===event.text){
          event.branch='business_static';event.decision='rule';trusted(row.row[2])
          const answer=row.row[2]
          if(answer.length<=290)return {text:answer}
          const short=fee(event.text,undefined,db,row.id)?.text
          if(short&&short.length<=290)return {text:short}
          const end=answer.lastIndexOf('。',249)
          return {text:(end>=0?answer.slice(0,end+1):'')+'完整适用条件请在中国移动 App 查看。'}
        }
      }
      return run(event)
    })`,
  )
  next = next.replace(/return result(?=\s*}catch{event.branch=)/, 'return arrange(event,result)')
  assert(next.includes('return arrange(event,result)'))
  next = edit(
    next,
    'const {id,text,source,context}=result',
    "const {id,text,source,context}=result\n    event.businessKey='B'+id",
  )
  next = edit(next, 'const row=db.business[id-1]', "event.businessKey='B'+id\n  const row=db.business[id-1]")
  put(f, "import {arrange} from './card-runtime.mjs'\n" + next)
}
let preview = edit(read(base + 'preview.mjs'), 'const {ts,id,text}', 'const {ts,id,text,position}')
preview = edit(
  preview,
  'const reply=await respond(event)',
  `if(position){
      if(!['card','float'].includes(position))return stop(400)
      event.button={p:position,k:text,type:'reply'}
      decode(event)
      if(event.postback?.result!=='matched'||!/^B[0-9]+$/.test(event.postback.key))return stop(400)
     }
     const reply=await respond(event)`,
)
put(
  'preview.mjs',
  "import {decode} from './buttons.mjs'\n" +
    edit(preview, 'text:clean(reply.text),cards:', 'text:clean(reply.text),cardPlan:reply.cardPlan,cards:'),
)
const bridge = read('../bridge-picks1450b.mjs')
  .replaceAll('picks1450b/', 'cards1455/')
  .replace('./post1444/buttons.mjs', './cards1455/buttons.mjs')
put('bridge.candidate', bridge)
console.log('isolated candidate ready')
