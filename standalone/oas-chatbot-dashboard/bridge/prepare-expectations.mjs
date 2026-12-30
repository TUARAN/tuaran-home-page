// Stage alongside the current OAS bridge. Never import the worker or send a message.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { sources, validCopy } from './card-copy.mjs'
import { prepare } from './corpus.mjs'
const read = (f) => fs.readFileSync(f, 'utf8'),
  write = (f, s) => fs.writeFileSync(f, s, { mode: 0o600 })
const load = (f) => JSON.parse(read(f + '.json')),
  save = (f, x) => write(f + '.json', JSON.stringify(x))
assert(process.cwd().endsWith('/expect1505'))
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry.includes('bridge-report1499.mjs'))
const worker = read('../bridge-report1499.mjs')
assert(worker.includes('continue1497/next.mjs'))
const source = load('binding'),
  data = load('corpus')
assert.equal(data.business.length, 34)
assert.equal(source.row.length, 3)
data.business.push(source.row)
const db = prepare(data)
const approved = load('approved'),
  extra = load('extra'),
  groups = load('cover-groups')
const name = '女推3体验会员'
approved.push({ id: '35', name })
const asset = load('B35-link')
assert(
  asset.url === source.links.B35 &&
    asset.materialType === 6 &&
    asset.mainAuditStatus === 0 &&
    asset.materialStatus === 1,
)
extra.matched.push({ ...asset, name: name + '体验入口' })
groups.B35 = {
  question: source.row[0],
  styles: source.images.map((hash, i) => {
    const asset = load('B35-' + (i + 1))
    assert(
      asset.name === 'MGB35_' + (i + 1) + '_' + hash.slice(0, 10) &&
        asset.mainAuditStatus === 0 &&
        asset.materialStatus === 1,
    )
    return { slot: i + 1, asset }
  }),
}
assert.equal(new Set(groups.B35.styles.map((v) => v.asset.maapUrl)).size, 5)
const links = {}
for (const row of sources(db, approved).filter((x) => x.kind === 'business')) {
  const href = source.links[row.key]
  if (!href || ['B26', 'B27'].includes(row.key)) continue
  assert(
    extra.matched.some((a) => a.name === row.name + '体验入口' && a.url === href),
    row.key,
  )
  links[row.key] = { href, question: row.question }
  if (row.key === 'B35') {
    const copies = load('card-drafts')
    copies[row.version] = { title: name, body: '看看你能否领取10天体验会员卡' }
    assert(validCopy(row, copies[row.version]))
    save('card-drafts', copies)
  }
}
assert.equal(Object.keys(links).length, 8)
save('verified-links', links)
save('corpus', data)
save('approved', approved)
save('extra', extra)
save('cover-groups', groups)
let code = read('next.mjs')
function patch(a, b) {
  assert.equal(code.split(a).length, 2, a)
  code = code.replace(a, () => b)
}
patch(
  code.slice(code.indexOf(' const text=id===28?'), code.indexOf(' return {text,cards:[name],fallback}')),
  `
 const text=id===28?business[id]:id===35?'收到《女子推理社3》的会员短信啦？点开卡片看看能否领到 10 天体验会员，具体资格以活动页为准。':fallback.replace(/(?:点击|点开|点一下)?(?:下方|上方)卡片[^。]*。?/g,'').trim()+' 点开卡片就能查看'+name+'。'
`,
)

patch(
  ':h.answer\n if(!name',
  ":h.answer.replace(/(?:点击|点开)?(?:下方|上方)卡片[^。]*。?/g,'').trim()\n if(!name",
)
patch(
  '  if(communicationIntent(text)){',
  `
  const confirmed=!event.postback&&confirmedPick(text,prev)
  if(confirmed){event.branch='general';event.decision='context';previous(prev);return {text:confirmed}}
  if(!event.postback && /女推(?:理社)?[三3]?|女子推理社|芒果TV短信/i.test(text)&&/会员|领取|怎么领|兑换/.test(text)&&!/退订|取消|扣费|投诉|代领|帮我领|真假|诈骗|安全/.test(text)&&text.length<55){
    contexts.set(user,{code:'B35',until:Date.now()+600000})
    return businessCard(event,35,{answer:db.business[34].row[2]})
  }
  if(communicationIntent(text)){`,
)
patch('import {planGuide}', "import {planPick,confirmedPick} from './picks.mjs'\nimport {planGuide}")
patch(
  '  const resolved=',
  '  const pickIntent=!event.postback&&planPick(text,prev||publicPrev,db,available)\n  const resolved=pickIntent?{}:',
)
patch('if(process.env.MANGO_AGENT_LOOP', 'if(!pickIntent&&process.env.MANGO_AGENT_LOOP')
patch('const intent=resolved.code?', 'const intent=pickIntent?pickIntent:resolved.code?')
write('next.mjs', code)
const net = read('network.mjs')
assert(net.includes('rows:pickTop(picked)'))
write(
  'network.mjs',
  "import {varietyRows} from './picks.mjs'\n" +
    net.replace('rows:pickTop(picked)', "rows:task.pick==='综艺'?varietyRows(picked):pickTop(picked)"),
)
write(
  'dual.test.mjs',
  read('dual.test.mjs').replace('business.length,34', 'business.length,35').replace('i<=34', 'i<=35'),
)
write('fee.test.mjs', read('fee.test.mjs').replace('business.slice(29)', 'business.slice(29,34)'))
write('index.before', entry)
write('index.new', entry.replaceAll('bridge-report1499.mjs', 'bridge-expect1505.mjs'))
write('../bridge-expect1505.mjs', worker.replaceAll('continue1497/', 'expect1505/'))

const preview = read('preview.mjs')
assert(preview.includes('const reply=await respond(event)'))
write(
  'preview.mjs',
  preview.replace(
    'const reply=await respond(event)',
    `
    if(JSON.parse(raw).scenario==='variety-follow'){
      if(position||text!=='有没有推荐')return stop(400)
      const seed={started:Date.now(),text:'最近有什么新综艺吗',sender:event.sender}
      const first=await respond(seed)
      if(seed.branch!=='net_search'||!first.text.includes('《'))return stop(502)
      event.started=Date.now()
    }
    const reply=await respond(event)`,
  ),
)
