// Isolated staging only. Never rewrite the live gateway or the previous release.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
assert(dir.pathname.endsWith('/continue1497/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const write = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry.includes('bridge-quality1495.mjs'))
const base = '../quality1495/'
assert.equal(entry, read(base + 'index.new'))
for (const file of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(file) ||
    /^(prepare|agent-loop|quality-replay|native-reply|activate|stage|upload|register|verify|poll|import-|assemble|proof|latest|smoke|switch|health)/.test(
      file,
    )
  )
    continue
  let s = read(base + file)
  function edit(a, b) {
    assert.equal(s.split(a).length, 2, file + ':' + a)
    s = s.replace(a, () => b)
  }
  if (file === 'menu-replay.test.mjs') write('menu.local', read(base + 'menu.local'))
  if (file === 'network.mjs') {
    edit(
      'publicEvidence(source,topic,need,signal,focus,timeout)',
      'publicEvidence(source,topic,need,signal,focus,timeout,attempt=0)',
    )
    edit('nativeEvidence:true,need,question:source', 'nativeEvidence:true,attempt,need,question:source')
  }
  write(file, s.replaceAll('bridge-quality1495.mjs', 'bridge-continue1497.mjs'))
}
write(
  '../bridge-continue1497.mjs',
  read('../bridge-quality1495.mjs').replaceAll('quality1495/', 'continue1497/'),
)
write('index.before', entry)
write('index.new', entry.replace('bridge-quality1495.mjs', 'bridge-continue1497.mjs'))
