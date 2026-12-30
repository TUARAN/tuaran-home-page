// Build only in the new staging directory. The active extension stays untouched.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
const version = 'region1522'
assert(dir.pathname.endsWith('/' + version + '/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const write = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const entry = read('../../extensions/mango-inbound/index.js')
const base = '../reference1519/'
assert(entry.includes('bridge-reference1519.mjs') && entry === read(base + 'index.new'))
const hook = '  const {contexts,prev,rotation,publicPrev}=windowFor(bank,user,event,fingerprint)'
const next = read(base + 'next.mjs')
assert.equal(next.split(hook).length, 2)
for (const file of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(file) ||
    /^(prepare|switch|activate|health|verify|stage|upload|poll|preview.status|reference-replay|region\.)/.test(
      file,
    )
  )
    continue
  let s = read(base + file)
  if (file === 'next.mjs') {
    s =
      "import {regionReply} from './region.mjs'\n" +
      next.replace(
        hook,
        hook +
          `
  const regional = regionReply(event,rotation,contexts,user)
  if(regional)return regional`,
      )
  }
  write(file, s.replaceAll('bridge-reference1519.mjs', 'bridge-' + version + '.mjs'))
}
write('menu.local', read(base + 'menu.local'))
write(
  '../bridge-' + version + '.mjs',
  read('../bridge-reference1519.mjs').replaceAll('reference1519/', version + '/'),
)
write('index.before', entry)
write('index.new', entry.replace('bridge-reference1519.mjs', 'bridge-' + version + '.mjs'))
