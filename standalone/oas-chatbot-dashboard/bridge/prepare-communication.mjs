// Stage in a sibling of the deployed release. Never load the delivery worker here.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { checkPlaySnapshot, name, link, copy, fallback } from './communication.mjs'
import { sources, validCopy } from './card-copy.mjs'
const dir = new URL('.', import.meta.url)
assert(dir.pathname.endsWith('/comm1471/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const put = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const json = (f) => JSON.parse(read(f + '.json'))
const save = (f, data) => put(f + '.json', JSON.stringify(data))
const base = '../choice1469/'
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry === read(base + 'index.new') && entry.includes('bridge-choice1469.mjs'))
const current = read('../bridge-choice1469.mjs')
assert(current.includes('choice1469/next.mjs') && current.includes('choice1469/card-order.mjs'))
for (const f of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(f) ||
    /^(?:[A-Z]+\d*-|prepare|activate|mock-delivery|stage|retry|register|upload|poll|save-|import|assemble|checked|verify-preview|card-plan|card-copy|verify-choice)/.test(
      f,
    )
  )
    continue
  put(f, read(base + f))
}
const snapshot = json('snapshot'),
  row = snapshot[17]
assert.equal(row[0], name)
assert.equal(row[5], link)
const covers = row[3].match(/https:\/\/[^\s]+/g)
assert.equal(new Set(covers).size, 5)
const source = json('source'),
  corpus = json('corpus')
source.play.push(row)
corpus.play.push([name, row[1], covers[0], fallback, link])
for (const [file, data] of Object.entries({ source, corpus })) {
  checkPlaySnapshot(snapshot, data.play)
  save(file, data)
}
const groups = json('cover-groups')
groups.P18 = {
  question: name,
  styles: covers.map((_, i) => ({ slot: i + 1, asset: json(base + 'P18-' + (i + 1)) })),
}
save('cover-groups', groups)
const extra = json('extra'),
  target = json(base + 'P18-link')
assert(target.url === link && target.shortUrl && target.materialType === 6)
extra.matched.push({ ...target, name: name + '体验入口' })
save('extra', extra)
function patch(file, from, to) {
  const src = read(file)
  assert.equal(src.split(from).length, 2, file + ' ' + from)
  put(
    file,
    src.replace(from, () => to),
  )
}
patch(
  'corpus.mjs',
  'const url=new URL(s)',
  'if(row[0]===' +
    JSON.stringify(name) +
    '&&s===row[4]&&s===' +
    JSON.stringify(link) +
    ')continue;const url=new URL(s)',
)
patch('corpus.mjs', 'const card=match(db.play)', 'const card=match(db.play.filter(x=>x.id!==18))')
patch(
  'harness.mjs',
  "const bizSpec='",
  "const bizSpec='请求代传消息、转告他人、帮忙提醒或咨询个人通信智能体开通选P18。代写、翻译、历史查询、故障、拒绝发送和一般知识不选P18。不得假称已发送或已设置。",
)
const imports =
  "import {communicationIntent,intro as commIntro,fallback as commFallback} from './communication.mjs'\n"
for (const f of ['next.mjs', 'dispatch.mjs']) {
  put(f, imports + read(f))
  patch(
    f,
    'function plays(rows,detail=false,turn=0){',
    `function plays(rows,detail=false,turn=0){
 if(rows.length===1&&rows[0].id===18){
   const name=rows[0].name
   return !detail&&available(name)?{text:commIntro,cards:[name],fallback:commFallback}:{text:commFallback}
 }`,
  )
  patch(
    f,
    '  const access=playAccess(',
    `  if(communicationIntent(text)){
    event.branch='play'
    event.classify=Date.now()-event.started
    contexts.set(user,{code:'P18',until:Date.now()+600000})
    return plays([db.play[17]])
  }
  const access=playAccess(`,
  )
  patch(f, '...db.play])]', '...db.play])].filter(x=>x.id!==18)')
}
for (const f of ['verify-cards.mjs', 'dual.test.mjs']) patch(f, 'names.length,23', 'names.length,24')
patch('dual.test.mjs', 'db.play.length,17', 'db.play.length,18')
patch('dual.test.mjs', 'all 17 play', 'all 18 play')
const db = (await import('./corpus.mjs')).current()
const draft = sources(db, json('approved')).find((x) => x.key === 'P18')
assert(validCopy(draft, copy))
save('card-drafts', { ...json('card-drafts'), [draft.version]: copy })
put('bridge.candidate', current.replaceAll('choice1469/', 'comm1471/'))
put('index.before', entry)
put('index.new', entry.replaceAll('bridge-choice1469.mjs', 'bridge-comm1471.mjs'))
