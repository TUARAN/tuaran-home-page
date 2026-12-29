// Isolated staging only. Never rewrite the live gateway or the previous release.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
assert(dir.pathname.endsWith('/quality1495/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const write = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry.includes('bridge-loop1486.mjs'))
const base = '../loop1486/'
for (const file of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(file) ||
    /^(prepare|agent-loop|mango-offer|native-reply|activate|stage|upload|register|verify|poll|import-|assemble|proof|latest|smoke|switch|health)/.test(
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
  if (file === 'harness.mjs') s += '\nexport {validFocus}\n'
  if (file === 'next.mjs' || file === 'dispatch.mjs') {
    s = "import {planGuide} from './quality.mjs'\n" + s
    edit(
      'const {text,sender}=event',
      'const {text,sender}=event;const guide=planGuide(event);if(guide)return guide',
    )
  }
  if (file === 'network.mjs') {
    edit('publicEvidence(source,topic,need)', 'publicEvidence(source,topic,need,signal,focus,timeout)')
    edit(
      'nativeEvidence:true,need,question:source',
      'nativeEvidence:true,need,question:source,signal,focus,timeout',
    )
    edit(
      'queriesFor(task,today(),query)}}})},7000,drama)',
      'queriesFor(task,today(),query)}}})},task.timeout||7000,drama,task.signal)',
    )
    edit(
      'async function read(url,init={},ms=5000,drama=false)',
      'async function read(url,init={},ms=5000,drama=false,parent)',
    )
    edit(
      'signal:AbortSignal.timeout(timeout)',
      'signal:parent?AbortSignal.any([parent,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout)',
    )
    edit("if(!(e.name==='TimeoutError'", "if(task.nativeEvidence)throw e; if(!(e.name==='TimeoutError'")
  }
  write(file, s.replaceAll('bridge-loop1486.mjs', 'bridge-quality1495.mjs'))
}
write('../bridge-quality1495.mjs', read('../bridge-loop1486.mjs').replaceAll('loop1486/', 'quality1495/'))
write('index.before', entry)
write('index.new', entry.replace('bridge-loop1486.mjs', 'bridge-quality1495.mjs'))
