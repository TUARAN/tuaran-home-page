// Stage beside cards1455b. Never modify the active entry or call delivery.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const put = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
assert(dir.pathname.endsWith('/live1461/'))
const base = '../cards1455b/'
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry.includes('bridge-cards1455b.mjs'))
const bridge = read('../bridge-cards1455b.mjs')
assert(bridge.includes('cards1455b/next.mjs'))
for (const f of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(f) ||
    /^(prepare|activate|mock-delivery|stage|retry|card-runtime|card-plan|live-copy|verify-preview)(-|\.)/.test(
      f,
    )
  )
    continue
  let s = read(base + f)
  if (['next.mjs', 'dispatch.mjs'].includes(f)) {
    const budgets = s.includes('budget(isLive()?23000:12000)') ? ['isLive()?23000:12000', '18000'] : ['12000']
    for (const budget of budgets) {
      const call = 'await ask(token,msg,undefined,budget(' + budget + '))'
      assert.equal(s.split(call).length, 2)
      s = s.replace(call, 'await withCopy(event,msg,p=>ask(token,p,undefined,budget(' + budget + ')))')
    }
    s = "import {withCopy} from './live-copy.mjs'\n" + s
  }
  put(f, s)
}
put('bridge.candidate', bridge.replaceAll('cards1455b/', 'live1461/'))
put('index.before', entry)
put('index.new', entry.replaceAll('bridge-cards1455b.mjs', 'bridge-live1461.mjs'))
