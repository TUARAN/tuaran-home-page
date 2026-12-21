import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const extensionDir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)

test('掘金面板先挂载，并在首页重绘移出 body 后自动挂回', async () => {
  const [content, manifestText] = await Promise.all([
    readFile(new URL('juejin/content.js', extensionDir), 'utf8'),
    readFile(new URL('manifest.json', extensionDir), 'utf8'),
  ])
  const manifest = JSON.parse(manifestText)
  const juejin = manifest.content_scripts.find((block) => (block.js || []).includes('juejin/content.js'))
  assert.ok(juejin)
  assert.ok(juejin.matches.includes('https://juejin.cn/*'))
  assert.ok(juejin.matches.includes('https://*.juejin.cn/*'))
  assert.match(content, /async function start\(\) \{\s*\/\/ 先挂面板[\s\S]*?await render\(\)/)
  assert.match(content, /if \(document\.body && panel\.parentNode !== document\.body\) document\.body\.append\(panel\)/)
  assert.match(content, /if \(!panel && document\.body\) \{/)
  assert.doesNotMatch(content, /async function start\(\) \{\s*await verifyPending\(\);\s*const current = \(await load\(\)\)\.settings;\s*await refreshModelReady\(\);/)
})
