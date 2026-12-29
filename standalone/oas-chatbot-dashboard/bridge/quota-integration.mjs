// Build a new version alongside the active OAS modules. Fail on unexpected source changes.
export function integrateQuota(file, source) {
  function replace(before, after) {
    if (source.split(before).length !== 2) throw Error('Unexpected ' + file + ' source')
    source = source.replace(before, () => after)
  }
  if (file === 'voice-route.mjs') {
    source = "import {providerError,quotaGate} from './model-quota.mjs'\nimport {note as quotaNote} from './diagnostics.mjs'\nconst gate=quotaGate(quotaNote)\n" + source
    replace(' modelStart();const r=await fetch(', ' return gate(async()=>{\n modelStart();const r=await fetch(')
    replace("if(!r.ok)throw Error('gateway '+r.status)", 'if(!r.ok)throw await providerError(r)')
    replace(' return reply\n}', ' return reply\n })\n}')
  } else if (file === 'diagnostics.mjs') {
    source = "import {quotaMessage} from './model-quota.mjs'\n" + source
    replace(" const code=stage+", ` if(['model_quota','quota_paused'].includes(e?.message))return {text:quotaMessage}
 if(e?.message==='model_rate')return {text:'当前请求较多，请稍后再试。'}
 const code=stage+`)
    for (const stage of ['intent','model']) {
      for (const kind of ['timeout','error']) {
        const start = ' '+stage+'_'+kind+":'"
        const line = source.split('\n').find(x=>x.startsWith(start))
        if(!line)throw Error('Missing error message')
        replace(line, start+(kind==='timeout'?'当前智能服务响应较慢，本次请求超时，请稍后再试。':'当前智能服务暂时不可用，请稍后再试。')+"',")
      }
    }
  } else if (file === 'summary.mjs') {
    source = "import {modelFailure} from './diagnostics.mjs'\n" + source
    replace("catch(e){return failure(timed(e)?'summary_timeout'", `catch(e){
     if(['model_quota','quota_paused','model_rate'].includes(e?.message))return {route:'net_error',...modelFailure(e)}
     return failure(timed(e)?'summary_timeout'`)
  } else if (file === 'next.mjs' || file === 'dispatch.mjs') {
    source = "import {playAccess} from './model-quota.mjs'\n" + source
    replace('  const subject=topicDetail(text,db)', `  const access=playAccess(text,db.play)
  if(access?.length){
    const rows=access.length===1?access:access.filter(x=>available(x.name))
    if(rows.length){
      const ids=rows.map(r=>r.id)
      contexts.set(user,{code:ids.length===1?'P'+ids[0]:'LIST:'+ids.join(','),list:ids,seen:ids,until:Date.now()+600000})
      event.branch=ids.length===1?'play':'list'
      event.classify=Date.now()-event.started
      const result=plays(rows)
      const tip='是否需要打开芒果 TV App，以具体玩法页面的提示为准。'
      const fallback=tip+'\\n'+result.fallback
      return result.cards?.length?{...result,text:'点'+(ids.length===1?rows[0].name:'感兴趣的玩法')+'卡片上的「去体验」打开入口。'+tip,fallback}:{text:tip+'\\n'+result.text}
    }
  }
  const subject=topicDetail(text,db)`)
    replace("  if(intent.code==='RETRY'){", `  if(intent.code==='RETRY'&&['model_quota','quota_paused'].includes(problem?.message)){
   const exact=db.business.find(x=>x.name===text.trim().replace(/[？?。！!]$/,''))
   if(exact){
     note('fallback_catalog')
     event.branch='business_static'
     trusted(exact.row[2])
     return {text:safeAnswer({question:exact.name,answer:exact.row[2]},'')}
   }
  }
  if(intent.code==='RETRY'){`)
  } else throw Error('Unsupported module')
  return source
}
