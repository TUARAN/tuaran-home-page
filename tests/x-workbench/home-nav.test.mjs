import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import test from 'node:test'

import { FEATURED_FILM_INDEX, PROMO_COVER, PROMO_FILMS } from '../../app/(x)/x-workbench/promoFilms.mjs'
import { HOME_SECTIONS, homeSections } from '../../app/(x)/x-workbench/homeSections.mjs'
import { WORKBENCH_PLATFORMS } from '../../lib/x/workbench/platforms.mjs'

const root = new URL('../../', import.meta.url)
const read = (rel) => readFile(new URL(rel, root), 'utf8')

test('首页目录只保留平台总览与当前平台两块', () => {
  assert.deepEqual(homeSections('x').map((item) => item.label), ['平台总览', '当前平台'])
  for (const { id } of WORKBENCH_PLATFORMS) {
    assert.deepEqual(homeSections(id).map((item) => item.id), ['platform-overview', 'platform-detail'], id)
  }
  assert.deepEqual(HOME_SECTIONS.map((item) => item.id), ['platform-overview', 'platform-detail'])
})

test('两个目录锚点落在总览与当前平台详情组件上', async () => {
  const source = [
    await read('app/(x)/x-workbench/PlatformDataBoard.jsx'),
    await read('app/(x)/x-workbench/WorkbenchClient.jsx'),
  ].join('\n')
  for (const { id } of HOME_SECTIONS) assert.ok(source.includes(`id="${id}"`), id)
})

test('首页顶部直接展示宣传视频，版本切换收为紧凑选择，不单列书信入口', async () => {
  const [source, promo, css] = await Promise.all([
    read('app/(x)/x-workbench/WorkbenchClient.jsx'),
    read('app/(x)/x-workbench/PromoFilms.jsx'),
    read('app/(x)/x-workbench/promoFilms.module.css'),
  ])
  assert.match(source, /<PromoFilms \/>/)
  assert.ok(source.indexOf('<PromoFilms />') < source.indexOf('<PlatformDataBoard'))
  assert.doesNotMatch(source, /<CreatorLetter \/>|给创作者的一封大互动书信/)
  assert.doesNotMatch(source, /RoundtableHall|id="roundtable"/)
  assert.match(source, /href="\/roundtable"/)
  assert.match(source, /href="\/theory"/)
  assert.match(promo, /<section[^>]*aria-label="大互动智能体宣传视频"/)
  assert.match(promo, /<video[\s\S]*controls/)
  assert.match(promo, /preload="metadata"/)
  assert.match(promo, /poster=\{root \+ film\.poster\}/)
  assert.match(promo, /<select\b/)
  assert.match(promo, /aria-label="切换视频版本"/)
  assert.match(promo, /selectFilm\(event\.target\.value\)/)
  assert.match(promo, /暂时无法播放/)
  assert.doesNotMatch(promo, /<dialog|showModal|useRef/)
  assert.match(css, /\.version select/)
  assert.match(css, /@media \(max-width: 760px\)/)
})

test('首页不再堆营销视频和创作者书信的大入口', async () => {
  const source = await read('app/(x)/x-workbench/WorkbenchClient.jsx')
  assert.doesNotMatch(source, /preload="none"|promoGrid|promoCopy|RoundtableHall|id="roundtable"/)
  assert.doesNotMatch(source, /50 秒看懂大互动智能体|应用介绍关键词/)
  assert.doesNotMatch(source, /<CreatorLetter \/>/)
})

test('平台总览兼平台选择，动作分布图和统计口径按需展开', async () => {
  const source = await read('app/(x)/x-workbench/PlatformDataBoard.jsx')
  assert.match(source, /role="tablist"/)
  assert.match(source, /function PlatformRow/)
  assert.match(source, /onSelect\?\.\(row\.platformId\)/)
  assert.match(source, /chartOpen/)
  assert.match(source, /<details/)
  assert.match(source, /aria-label="全平台总览"/)
  assert.doesNotMatch(source, /function PlatformCard/)
  assert.doesNotMatch(source, /platformCard/)
})

test('平台详情按页签增量渲染，MonitorSection 不再重复各现场大页头与刷新说明', async () => {
  const [home, monitor] = await Promise.all([
    read('app/(x)/x-workbench/WorkbenchClient.jsx'),
    read('app/(x)/x-workbench/MonitorSection.jsx'),
  ])
  assert.match(home, /const DETAIL_TABS =/)
  assert.match(home, /detailTabs/)
  assert.match(home, /view=\{detailTab\}/)
  assert.match(home, /onAccountChange=\{selectAccount\}/)
  assert.match(monitor, /view = 'accounts'/)
  assert.match(monitor, /showAccounts/)
  assert.match(monitor, /showMonitor/)
  assert.match(monitor, /showInteractions/)
  assert.doesNotMatch(monitor, /sectionNote|插件现场|互动现场|账号现场/)
})

test('视频按制作日期倒序排列，保留原片地址、视频版本、制作模型和可部署的素材', async () => {
  const featured = PROMO_FILMS.filter(item => item.featured)
  assert.deepEqual(featured, [PROMO_FILMS[0]])
  assert.equal(FEATURED_FILM_INDEX, 0)
  assert.ok(PROMO_COVER.url.endsWith('/' + featured[0].poster))
  assert.equal(PROMO_COVER.alt, featured[0].title)
  assert.equal(featured[0].file, 'creator-20270102.mp4')
  assert.match(featured[0].description, /获客.*作品推广.*创作者收益.*情景演示/)
  const dates = PROMO_FILMS.map(item => item.date)
  assert.deepEqual(dates, [...dates].sort().reverse())
  const versions = new Map(PROMO_FILMS.map(item => [item.file, [item.filmVersion, item.model]]))
  assert.deepEqual(versions.get('creator-20270102.mp4'), [3, 'GPT-6.3 Astra'])
  assert.deepEqual(versions.get('codex-20270101.mp4'), [2, 'GPT-6.3 Astra'])
  assert.deepEqual(versions.get('big-interaction-agent-1080p.mp4'), [1, 'Opus 5.6'])
  assert.equal(new Set(PROMO_FILMS.map(item => item.filmVersion)).size, PROMO_FILMS.length)
  for (const { file, poster } of PROMO_FILMS) {
    for (const name of [file, poster]) {
      const info = await stat(new URL('public/resources/big-interaction-promo/' + name, root))
      assert.ok(info.isFile() && info.size > 0 && info.size <= 25 * 1024 * 1024, name)
    }
  }
})
