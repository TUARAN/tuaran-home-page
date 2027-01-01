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

test('home workbench uses the platform overview as selector and a detail tab area', async () => {
  const source = await readFile(new URL('../../app/(x)/x-workbench/WorkbenchClient.jsx', import.meta.url), 'utf8')
  assert.match(source, /<PlatformDataBoard platform=\{platform\} onSelect=\{selectPlatform\} \/>/)
  assert.match(source, /<AgentAccounts/)
  assert.match(source, /<MonitorSection/)
  assert.match(source, /view=\{detailTab\}/)
  assert.match(source, /detailTabs/)
  assert.match(source, /platform === 'x' && detailTab === 'accounts'/)
  assert.doesNotMatch(source, /<PlatformPicker/)
  assert.match(source, /url\.searchParams\.set\('account', matched\.handle\)/)
  assert.match(source, /<AgentAccounts agents=\{agents\} ready=\{ready\} account=\{account\} onSelect=\{selectAccount\} \/>/)
  assert.match(source, /onAccountChange=\{selectAccount\}/)
  const picker = await readFile(new URL('../../app/(x)/x-workbench/PlatformPicker.jsx', import.meta.url), 'utf8')
  assert.match(picker, /if \(next !== 'x'\) url\.searchParams\.delete\('account'\)/)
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
  assert.match(ops, /<SchedulePool \/>/)
  assert.match(ops, /<PluginConsole view="schedule" platform="x" \/>/)
  assert.doesNotMatch(ops, /<PluginConsole view="devices" \/>/)
  assert.doesNotMatch(plugin, /opsPlatformTabs|useState\('x'\)/)
})