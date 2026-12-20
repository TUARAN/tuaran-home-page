import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { WORKBENCH_PLATFORMS, isWorkbenchPlatform, workbenchPlatform } from '../../lib/x/workbench/platforms.mjs'

test('workbench platforms list X, juejin and xhs with monitor binding', () => {
  assert.equal(WORKBENCH_PLATFORMS.length, 3)
  assert.equal(workbenchPlatform('juejin').monitorPlatform, 'juejin')
  assert.equal(workbenchPlatform('xhs').monitorPlatform, 'xhs')
  assert.equal(isWorkbenchPlatform('nope'), false)
})

test('home workbench renders platform picker before account grid', async () => {
  const source = await readFile(new URL('../../app/(x)/x-workbench/WorkbenchClient.jsx', import.meta.url), 'utf8')
  assert.match(source, /<PlatformPicker/)
  assert.match(source, /platform === 'juejin'/)
  assert.match(source, /platform === 'xhs'/)
  assert.match(source, /platform === 'x'/)
})