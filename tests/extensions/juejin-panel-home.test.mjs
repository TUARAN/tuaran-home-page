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

test('小红书首页也先挂面板，匹配裸域名与 www', async () => {
  const [content, creator, manifestText] = await Promise.all([
    readFile(new URL('xhs/content.js', extensionDir), 'utf8'),
    readFile(new URL('xhs/creator.js', extensionDir), 'utf8'),
    readFile(new URL('manifest.json', extensionDir), 'utf8'),
  ])
  const manifest = JSON.parse(manifestText)
  const xhs = manifest.content_scripts.find((block) => (block.js || []).includes('xhs/content.js'))
  assert.ok(xhs)
  assert.ok(xhs.matches.includes('https://www.xiaohongshu.com/*'))
  assert.ok(xhs.matches.includes('https://xiaohongshu.com/*'))
  assert.match(content, /function boot\(\) \{\s*\/\/ 先挂面板[\s\S]*?renderPanel\(\)[\s\S]*?loadSettings\(\)\.then/)
  assert.match(creator, /function boot\(\) \{\s*\/\/ 先挂面板[\s\S]*?renderPanel\(\)[\s\S]*?loadSettings\(\)\.then/)
  assert.doesNotMatch(content, /async function boot\(\) \{\s*await loadSettings\(\);\s*const saved = readSession\(\);\s*renderPanel\(\);/)
  assert.doesNotMatch(creator, /async function boot\(\) \{\s*await loadSettings\(\);\s*renderPanel\(\);/)
})
