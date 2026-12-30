// Isolated staging only. Never rewrite the live gateway or the previous release.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
assert(dir.pathname.endsWith('/order1506/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const write = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry.includes('bridge-continue1497.mjs'))
const base = '../continue1497/'
assert.equal(entry, read(base + 'index.new'))
for (const file of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(file) ||
    /^(prepare|agent-loop|quality\.mjs|forced|continue-replay|quality-replay|activate|stage|upload|register|verify|poll|import-|assemble|proof|latest|smoke|switch|health)/.test(
      file,
    )
  )
    continue
  const s = read(base + file)
  if (file === 'menu-replay.test.mjs') write('menu.local', read(base + 'menu.local'))
  write(file, s.replaceAll('bridge-continue1497.mjs', 'bridge-order1506.mjs'))
}
write('../bridge-order1506.mjs', read('../bridge-continue1497.mjs').replaceAll('continue1497/', 'order1506/'))
write('index.before', entry)
write('index.new', entry.replace('bridge-continue1497.mjs', 'bridge-order1506.mjs'))
