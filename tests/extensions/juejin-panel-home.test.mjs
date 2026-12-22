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

test('掘金任意页面按排班执行，手动签到复用已有页签切到签到页', async () => {
  const [content, background, xhsBackground] = await Promise.all([
    readFile(new URL('juejin/content.js', extensionDir), 'utf8'),
    readFile(new URL('juejin/background.js', extensionDir), 'utf8'),
    readFile(new URL('xhs/background.js', extensionDir), 'utf8'),
  ])
  assert.doesNotMatch(content, /请先打开签到页/)
  assert.match(content, /if \(task === "checkin"\) \{\s*await runCheckinNow\(\{ force: true \}\);\s*\} else \{[\s\S]*?await openTask\("checkin"\);/)
  assert.match(content, /if \(result\?\.action === "run_checkin"\) await handleAgentChip\("checkin"\)/)
  assert.match(content, /正在复用已打开的掘金页签切换到签到页/)
  assert.match(background, /async function existingSchedulerTab\(scheduler\) \{[\s\S]*?return isJuejinTab\(tab\) \? tab : null;/)
  assert.match(xhsBackground, /async function existingXhsSchedulerTab\(scheduler\) \{[\s\S]*?return isXhsTaskTab\(tab\) \? tab : null;/)
  assert.match(content, /XrcPanelShell\.liveMessage\(ui\.agentThread/)
  assert.match(content, /location\.hostname === "juejin\.cn" \|\| location\.hostname\.endsWith\("\.juejin\.cn"\)/)
  assert.match(background, /host === "juejin\.cn" \|\| host\.endsWith\("\.juejin\.cn"\)/)
  assert.match(background, /"https:\/\/juejin\.cn\/\*", "https:\/\/\*\.juejin\.cn\/\*"/)
  assert.match(xhsBackground, /host === "xiaohongshu\.com" \|\| host === "creator\.xiaohongshu\.com"/)
  assert.match(xhsBackground, /"https:\/\/www\.xiaohongshu\.com\/\*", "https:\/\/xiaohongshu\.com\/\*", "https:\/\/creator\.xiaohongshu\.com\/\*"/)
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
