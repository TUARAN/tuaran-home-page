// Build alongside the current OAS bridge. Reject drift before changing the entry.
export function integrateProgress(file, source) {
  function patch(before, after) {
    if (source.split(before).length !== 2) throw Error('Unexpected ' + file + ' source at ' + before.slice(0,45))
    source = source.replace(before, () => after)
  }
  if (file === 'clock.mjs') {
    source = "import {processingLimit} from './progress.mjs'\n" + source
    patch('Date.now()+25000','Date.now()+processingLimit()')
  } else if (file === 'next.mjs' || file === 'dispatch.mjs') {
    source = "import {processingLimit,isLive} from './progress.mjs'\nimport {timed as temporary} from './diagnostics.mjs'\n" + source
    patch('Date.now()+25000','Date.now()+processingLimit()')
    patch('../csp-natural1228.mjs','../csp-slow1448.mjs')
    patch('const access=playAccess(text,db.play)',String.raw`const access=playAccess(/^(?:请问)?芒果(?:tv)?ai(?:玩法)?(?:怎么玩|有哪些玩法|怎么用|在哪里玩)[？?。！!]*$/i.test(text.normalize('NFKC').replace(/\s/g,''))?'ai玩法在哪里玩':text,db.play)`)
    patch('const raw=await ask(token,msg,undefined,budget(12000))',`let raw
      try { raw=await ask(token,msg,undefined,budget(isLive()?23000:12000)) }
      catch (err) {
        if(!isLive()||!temporary(err)||budget(18000)<5000)throw err
        note('retry_intent')
        raw=await ask(token,msg,undefined,budget(18000))
      }`)
    patch('budget(Math.min(ms,10000))','budget(isLive()?Math.max(ms,18000):Math.min(ms,10000))')
    patch(' const first=await reply(event,text,id)',` if(!event.skipIntro){
 const first=await reply(event,text,id)`)
    patch(' if(!first?.senderMsgID)return first',' if(!first?.senderMsgID)return first\n }')
  } else if (file==='csp') {
    source = "import {outboundSignal} from './slow1448/progress.mjs'\n" + source
    patch('AbortSignal.timeout(12000)','outboundSignal()')
  } else if (file==='sync') {
    source = "import {progressStore} from './progress.mjs'\n" + source
    patch(' function intro(job,mid){',` const notices=progressStore(db,segment)
 function intro(job,mid){`)
    patch('   const first=introByJob.get(job)',`   const progress=notices.read(job)
   if(progress)r.progress=progress
   const first=introByJob.get(job)`)
    patch("from mango_intro where mid=?').get(mid,mid)", "from mango_intro where mid=? union select job from mango_progress where mid=?').get(mid,mid,mid)")
    patch("db.prepare('delete from mango_intro", "db.prepare('delete from mango_progress where created<?').run(Date.now()-29*day)\n   db.prepare('delete from mango_intro")
    patch('return {intro,capture,record,receipt,flush','return {notices,intro,capture,record,receipt,flush')
    patch("where created=? and channel='api'", "where created=? and channel='api' and mid not in(select mid from mango_progress)")
  } else if (file==='bridge') {
    source = "import {processMessage,sendFinal,fallbackText} from './slow1448/progress.mjs'\n"+source
    patch('if(Date.now()-j.created>180000)','if(Date.now()-j.created>=60000)')
    patch('post1444/sync.mjs','slow1448/sync.mjs')
    patch('text=await respond(event)',`event.conversationID ||= trialKey()
            text=await processMessage({
              created:j.created,respond:()=>respond(event),
              ready:()=>!!event.postback && event.postback.result==='detail' ||
                event.diagnostics?.some(code=>['model_quota','quota_paused','model_rate'].includes(code)),
              notify:message=>deliver({...event},{text:message}),
              record:({started,state,result})=>{
                const mid=safeID(result?.senderMsgID)?hash("msg:"+result.senderMsgID):null
                if(mid){
                  event.noticeAccepted=true
                  db.prepare("insert or ignore into receipts values(?,?,?,?,?)").run(mid,j.created,Date.now()-j.created,"api","accepted")
                  tracker?.notices.add(j.id,mid,started,j.created)
                }
                tracker?.record(j.id,{progress:{started,state:mid?'accepted':state==='sending'?'sending':'unconfirmed',accepted:mid?Date.now()-j.created:null,delivered:null}})
              },
              fallback:()=>{
                event.branch='model_retry'
                event.decision='fallback'
                return {text:fallbackText}
              }
            })
            event.skipIntro=event.noticeAccepted && event.branch==='list' && !!text.cards?.length`)
    patch('const result=await deliver(event,text)','const result=await sendFinal(j.created,()=>deliver(event,text))')
  } else throw Error('Unsupported module')
  return source
}
