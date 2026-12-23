import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import test from 'node:test'

import { HOME_SECTIONS, homeSections } from '../../app/(x)/x-workbench/homeSections.mjs'
import { WORKBENCH_PLATFORMS } from '../../lib/x/workbench/platforms.mjs'

const root = new URL('../../', import.meta.url)
const read = (rel) => readFile(new URL(rel, root), 'utf8')

test('首页目录按页面顺序列出应用介绍、平台现场、账号现场、插件现场、互动现场与圆桌', () => {
  assert.deepEqual(homeSections('x').map((item) => item.label), ['应用介绍', '平台现场', '账号现场', '插件现场', '互动现场', '圆桌'])
})

test('其他平台账号现场使用独立锚点，并保留插件现场与互动现场', () => {
  for (const { id } of WORKBENCH_PLATFORMS.filter((item) => item.id !== 'x')) {
    assert.deepEqual(homeSections(id).map((item) => item.id), ['promo', 'platforms', 'accounts', 'monitor', 'interactions'], id)
  }
})

test('目录里的每个栏目在页面上都有对应锚点', async () => {
  const source = `${await read('app/(x)/x-workbench/WorkbenchClient.jsx')}\n${await read('app/(x)/x-workbench/MonitorSection.jsx')}`
  for (const { id } of HOME_SECTIONS) assert.ok(source.includes(`id="${id}"`), id)
})

test('应用介绍视频点击后才加载，文件在 Cloudflare Pages 单文件 25 MiB 上限内', async () => {
  const source = await read('app/(x)/x-workbench/WorkbenchClient.jsx')
  assert.match(source, /preload="none"/)
  assert.doesNotMatch(source, /autoPlay/)
  for (const [, path] of source.matchAll(/"(\/resources\/big-interaction-promo\/[^"]+)"/g)) {
    const { size } = await stat(new URL(`public${path}`, root))
    assert.ok(size > 0 && size < 25 * 1024 * 1024, path)
  }
})


test('应用介绍保留点击加载并补充标题、关键词与来源备注', async () => {
  const source = await read('app/(x)/x-workbench/WorkbenchClient.jsx')
  const css = await read('app/(x)/x-workbench/homeNav.module.css')
  assert.match(source, /50 秒看懂大互动智能体/)
  assert.match(source, /应用介绍关键词/)
  for (const keyword of ['浏览器扩展', '自动排班', '多平台', '本地运行']) assert.ok(source.includes(keyword))
  assert.match(source, /来源于 opus5\.6 代码生视频/)
  assert.match(source, /promoGrid/)
  assert.match(source, /promoCopy/)
  assert.match(source, /把评论、点赞、关注、发帖与内容分发，装进一个会自己排班的浏览器智能体。/)
  assert.match(source, /多平台按自己的节奏运行，状态与回执汇总到同一张工作台；重复动作交给它，判断和确认留给你。/)
  assert.match(source, /50 秒 · 有配乐 · 无旁白/)
  assert.match(css, /\.promoGrid \{[^}]*grid-template-columns: minmax\(0, 1\.75fr\) minmax\(240px, 1fr\)/s)
  assert.match(css, /\.promoCopy \{[^}]*border-left: 1px solid var\(--edge\)/s)
  assert.match(css, /@media \(max-width: 1180px\)[\s\S]*\.promoCopy \{[^}]*order: -1/s)
  assert.match(css, /\.promoFrame \{[^}]*max-width: 680px/)
  assert.match(css, /\.promoCredit \{/)
})

test('侧边目录不再展开平台列表', async () => {
  const nav = await read('app/(x)/x-workbench/HomeNav.jsx')
  const home = await read('app/(x)/x-workbench/WorkbenchClient.jsx')
  const css = await read('app/(x)/x-workbench/homeNav.module.css')
  assert.doesNotMatch(nav, /WORKBENCH_PLATFORMS|onPlatformChange|切换平台|<button/)
  assert.doesNotMatch(css, /\.platforms|\.platform\b/)
  assert.match(home, /<HomeNav platform=\{platform\} \/>/)
  assert.match(home, /<PlatformPicker /)
})
