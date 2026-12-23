import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import test from 'node:test'

import { HOME_SECTIONS, homeSections } from '../../app/(x)/x-workbench/homeSections.mjs'
import { WORKBENCH_PLATFORMS } from '../../lib/x/workbench/platforms.mjs'

const root = new URL('../../', import.meta.url)
const read = (rel) => readFile(new URL(rel, root), 'utf8')

test('首页目录按页面顺序列出平台、账号、插件现场、圆桌', () => {
  assert.deepEqual(homeSections('x').map((item) => item.label), ['宣传片', '平台', '账号', '插件现场', '圆桌'])
})

test('其他平台没有账号卡和圆桌，目录不留空链接', () => {
  for (const { id } of WORKBENCH_PLATFORMS.filter((item) => item.id !== 'x')) {
    assert.deepEqual(homeSections(id).map((item) => item.id), ['promo', 'platforms', 'monitor'], id)
  }
})

test('目录里的每个栏目在页面上都有对应锚点', async () => {
  const source = `${await read('app/(x)/x-workbench/WorkbenchClient.jsx')}\n${await read('app/(x)/x-workbench/MonitorSection.jsx')}`
  for (const { id } of HOME_SECTIONS) assert.ok(source.includes(`id="${id}"`), id)
})

test('宣传片点击后才加载，文件在 Cloudflare Pages 单文件 25 MiB 上限内', async () => {
  const source = await read('app/(x)/x-workbench/WorkbenchClient.jsx')
  assert.match(source, /preload="none"/)
  assert.doesNotMatch(source, /autoPlay/)
  for (const [, path] of source.matchAll(/"(\/resources\/big-interaction-promo\/[^"]+)"/g)) {
    const { size } = await stat(new URL(`public${path}`, root))
    assert.ok(size > 0 && size < 25 * 1024 * 1024, path)
  }
})
