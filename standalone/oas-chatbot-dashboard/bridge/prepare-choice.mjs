// Build only in an isolated sibling of the verified production release.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const put = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
assert(dir.pathname.endsWith('/choice1469/'))
const base = '../order1467/'
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry === read(base + 'index.new') && entry.includes('bridge-order1467.mjs'))
const current = read('../bridge-order1467.mjs')
assert(current.includes('order1467/next.mjs') && current.includes('order1467/card-order.mjs'))
for (const f of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(f) ||
    /^(prepare|activate|mock-delivery|stage|retry|verify-preview|card-plan|card-runtime|cover-groups)(-|\.)/.test(
      f,
    )
  )
    continue
  put(f, read(base + f))
}
put('bridge.candidate', current.replaceAll('order1467/', 'choice1469/'))
put('index.before', entry)
put('index.new', entry.replaceAll('bridge-order1467.mjs', 'bridge-choice1469.mjs'))
// Retire the three locally generated defaults even if the new group file goes missing.
const extra = JSON.parse(read(base + 'extra.json'))
extra.matched = extra.matched.filter((a) => !['创意互动通用封面', '影视娱乐通用封面', '会员权益通用封面'].includes(a.name))
put('extra.json', JSON.stringify(extra))
