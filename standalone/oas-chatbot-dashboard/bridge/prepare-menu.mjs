// Build a separate release without changing the active OpenClaw extension.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
assert(dir.pathname.endsWith('/menu1477/'))
const read = f => fs.readFileSync(new URL(f, dir), 'utf8')
const put = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const base = '../comm1471/'
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry === read(base + 'index.new') && entry.includes('bridge-comm1471.mjs'))
function patch(s, from, to) {
  assert.equal(s.split(from).length, 2, from)
  return s.replace(from, () => to)
}
put('audit-postback.mjs', read('audit-postback.js'))
for (const f of fs.readdirSync(new URL(base, dir))) {
  if (!/\.(mjs|json)$/.test(f) || /^(prepare|activate|stage|upload|register|verify-|poll|import-|assemble)/.test(f)) continue
  let s = read(base + f)
  if (f === 'buttons.mjs') {
    s = patch(s, 'export function decode(', 'function legacyDecode(') + `
import {menuDecoder} from './menu-route.mjs'
import {menuRoutes} from './audit-postback.mjs'
export const decode = menuDecoder(legacyDecode, menuRoutes, current())
`
  }
  if (f === 'next.mjs' || f === 'dispatch.mjs') {
    s = "import {menuRoutes} from './audit-postback.mjs'\n" + s
    s = patch(s, 'const clicked=event.postback', `const clicked=event.postback
      if(clicked?.result==='clarify'){
        event.branch='help';event.decision='clarify'
        return {text:'你想了解哪项服务？可以直接告诉我，比如查订单、领权益或了解套餐。'}
      }`)
    s = patch(s, 'trusted(row.row[2])\n          const answer=row.row[2]', `
          const menu=clicked.source==='menu' && menuRoutes.find(r=>r.key===clicked.key)
          if(menu?.card)event.businessKey=menu.card
          const answer=menu && [27,28].includes(row.id)
            ? (row.id===28?'请在中国移动官方订单查询页面完成验证，查看号卡订单状态和配送进度。':row.row[2])+'请勿在聊天中发送手机号或验证码。'
            : row.row[2]
          trusted(answer)`)
  }
  if (f === 'card-runtime.mjs') s = patch(s, '!event.postback && event.businessKey',
    "(!event.postback || (event.postback.source === 'menu' && event.postback.result === 'matched')) && event.businessKey")
  put(f, s)
}
const bridge = read('../bridge-comm1471.mjs').replaceAll('comm1471/', 'menu1477/')
put('../bridge-menu1477.mjs', patch(bridge, "!['matched','detail'].includes(event.postback.result)",
  "!['matched','detail','semantic','clarify'].includes(event.postback.result)"))
put('index.before', entry)
put('index.new', entry.replaceAll('bridge-comm1471.mjs', 'bridge-menu1477.mjs'))
