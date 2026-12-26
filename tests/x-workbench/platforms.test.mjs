import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { WORKBENCH_PLATFORMS, isWorkbenchPlatform, workbenchPlatform } from '../../lib/x/workbench/platforms.mjs'

test('workbench platforms list X, juejin, xhs, csdn, zhihu, toutiao and github with monitor binding', () => {
  assert.equal(WORKBENCH_PLATFORMS.length, 7)
  assert.equal(workbenchPlatform('github').monitorPlatform, 'github')
  assert.equal(workbenchPlatform('juejin').monitorPlatform, 'juejin')
  assert.equal(workbenchPlatform('xhs').monitorPlatform, 'xhs')
  assert.equal(workbenchPlatform('csdn').monitorPlatform, 'csdn')
  assert.equal(workbenchPlatform('zhihu').monitorPlatform, 'zhihu')
  assert.equal(workbenchPlatform('toutiao').monitorPlatform, 'toutiao')
  assert.equal(isWorkbenchPlatform('nope'), false)
})

test('home workbench renders platform picker before account grid', async () => {
  const source = await readFile(new URL('../../app/(x)/x-workbench/WorkbenchClient.jsx', import.meta.url), 'utf8')
  assert.match(source, /<PlatformPicker/)
  assert.match(source, /platform === 'juejin'/)
  assert.match(source, /platform === 'xhs'/)
  assert.match(source, /platform === 'csdn'/)
  assert.match(source, /platform === 'zhihu'/)
  assert.match(source, /platform === 'toutiao'/)
  assert.match(source, /platform === 'x'/)
})

test('ops admin switches platform first: X binds accounts and roles, juejin/xhs only see plugin', async () => {
  const [ops, plugin] = await Promise.all([
    readFile(new URL('../../app/(x)/x-workbench/OperatorClient.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(x)/x-workbench/ops/PluginConsole.jsx', import.meta.url), 'utf8'),
  ])
  assert.match(ops, /useWorkbenchPlatform/)
  assert.match(ops, /<PlatformPicker platform=\{platform\} onChange=\{setPlatform\} \/>/)
  assert.match(ops, /platform === 'x' && \([\s\S]*?<AgentTab accounts=\{accounts\}/)
  assert.match(ops, /platform !== 'x'[\s\S]*?不绑定 X 账号/)
  assert.match(ops, /platforms: \['x'\]/)
  assert.match(ops, /current === 'roles'[\s\S]*?platform === 'x'/)
  assert.match(ops, /<PluginConsole view="schedule" platform=\{platform\} \/>/)
  assert.doesNotMatch(ops, /<PluginConsole view="devices" \/>/)
  assert.doesNotMatch(plugin, /opsPlatformTabs|useState\('x'\)/)
})