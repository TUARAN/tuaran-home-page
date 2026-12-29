import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

test('isolate both OAS entry points and preserve primary and retry budgets', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'mango-live-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, 'mango-bridge/live1461')
  const old = join(root, 'mango-bridge/cards1455b')
  const extension = join(root, 'extensions/mango-inbound')
  for (const d of [old, dir, extension]) mkdirSync(d, { recursive: true })
  for (const f of ['prepare-live-copy', 'live-copy', 'card-copy'])
    copyFileSync(new URL('../bridge/' + f + '.mjs', import.meta.url), join(dir, f + '.mjs'))
  const entry = join(extension, 'index.js')
  writeFileSync(entry, 'bridge-cards1455b.mjs')
  writeFileSync(join(root, 'mango-bridge/bridge-cards1455b.mjs'), './cards1455b/next.mjs')
  for (const f of ['next', 'dispatch'])
    writeFileSync(
      join(old, f + '.mjs'),
      `
 export async function route(event,ask){
 const token='fixture',msg='original',budget=x=>x,isLive=()=>true
 let raw
 try { raw=await ask(token,msg,undefined,budget(isLive()?23000:12000)) }
 catch { raw=await ask(token,msg,undefined,budget(18000)) }
 return raw
 }`,
    )
  execFileSync(process.execPath, [join(dir, 'prepare-live-copy.mjs')])
  assert.equal(readFileSync(entry, 'utf8'), 'bridge-cards1455b.mjs')
  assert.equal(readFileSync(join(dir, 'bridge.candidate'), 'utf8'), './live1461/next.mjs')
  for (const f of ['next', 'dispatch']) {
    const { route } = await import(pathToFileURL(join(dir, f + '.mjs')))
    const calls = []
    const raw = await route({ text: '我是学生，想省钱' }, async (_, prompt, user, ms) => {
      calls.push(ms)
      assert.match(prompt, /同时写card/)
      if (calls.length === 1) throw Error('temporary')
      return '{"route":"B3","card":{"key":"B3","title":"看看套餐","body":"对比套餐"}}'
    })
    assert.equal(raw, '{"route":"B3"}')
    assert.deepEqual(calls, [23000, 18000])
  }
})
