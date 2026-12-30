// Isolated staging only. Never rewrite the live gateway or the previous release.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('.', import.meta.url)
const version = 'reference1519'
assert(dir.pathname.endsWith('/' + version + '/'))
const read = (f) => fs.readFileSync(new URL(f, dir), 'utf8')
const write = (f, s) => fs.writeFileSync(new URL(f, dir), s, { mode: 0o600 })
const entry = read('../../extensions/mango-inbound/index.js')
assert(entry.includes('bridge-expect1505.mjs'))
const base = '../expect1505/'
assert.equal(entry, read(base + 'index.new'))
for (const file of fs.readdirSync(new URL(base, dir))) {
  if (
    !/\.(mjs|json)$/.test(file) ||
    /^(prepare|B35-|binding\.json|agent-loop|native-reply|mango-offer|quality\.mjs|forced|continue-replay|quality-replay|activate|stage|upload|register|verify|poll|import-|assemble|proof|latest|smoke|switch|health)/.test(
      file,
    )
  )
    continue
  let s = read(base + file)
  if (file === 'network.mjs') {
    const old = "const rpc=JSON.parse(raw).result\n   if(!rpc||rpc.isError)throw Error('provider')"
    assert.equal(s.split(old).length, 2)
    s = "import {searchResult} from './quality.mjs'\n" + s.replace(old, 'const rpc=searchResult(raw)')
  }
  if (file === 'next.mjs') {
    const from = s.indexOf('  if(!pickIntent&&process.env.MANGO_AGENT_LOOP===')
    const to = s.indexOf('   const pair=paired(text)', from)
    assert(from > 0 && to > from && to - from < 280 && s.slice(from, to).includes('!prev&&!paired(text)'))
    s =
      s.slice(0, from) +
      `  if (!pickIntent && !resolved.code && process.env.MANGO_AGENT_LOOP==='1' && ask===call && !event.postback && !paired(text)) {
    const session=offerSession()
    const recent=previousPlay(prev,session,event.safety?.turn,db.play)
    if (!prev || recent) {
      const reply=await nativeReply(event,session,recent?.name)
      if (recent && reply?.playDetail) {
        event.branch='detail'
        return plays([recent],true)
      }
      if(reply){
        if(recent && event.safety?.loop?.stop==='done') contexts.delete(user)
        return reply
      }
    }
  }
` +
      s.slice(to)
    s = "import {previousPlay} from './quality.mjs'\n" + s
  }
  if (file === 'menu-replay.test.mjs') write('menu.local', read(base + 'menu.local'))
  write(file, s.replaceAll('bridge-expect1505.mjs', 'bridge-' + version + '.mjs'))
}
write(
  '../bridge-' + version + '.mjs',
  read('../bridge-expect1505.mjs').replaceAll('expect1505/', version + '/'),
)
write('index.before', entry)
write('index.new', entry.replace('bridge-expect1505.mjs', 'bridge-' + version + '.mjs'))
