import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

import {
  HOT_BOARDS,
  HOT_SOURCE_CONNECTORS,
  buildHotBoardsPayload,
  buildHotPeopleRanking,
  getShanghaiDayStartSeconds,
  hotItemKey,
  normalizeHotHeat,
  parseBaiduHotSearch,
  parseBilibiliHotSearch,
  parseDouyinHotList,
  parseToutiaoHotBoard,
  parseWeiboHotSearch,
  parseZhihuHotList,
} from '../lib/publicOpinion/hotBoards.js'

test('六个平台热榜来源定义齐全，且各自有连接器说明', () => {
  assert.deepEqual(
    HOT_BOARDS.map((board) => board.id),
    ['weibo', 'douyin', 'baidu', 'zhihu', 'bilibili', 'toutiao'],
  )
  assert.equal(HOT_SOURCE_CONNECTORS.length, 6)
  for (const board of HOT_BOARDS) {
    assert.ok(board.label && board.boardUrl && board.scope)
    assert.ok(board.limit >= 15)
  }
})

test('微博热搜解析：按 realpos 排序，过滤无热度条目并去重', () => {
  const items = parseWeiboHotSearch({
    data: {
      realtime: [
        { word: '置顶广告', num: 0, realpos: 1 },
        { word: '第二条热搜', num: 900, realpos: 2, label_name: '热' },
        { word: '第一条热搜', num: 1200, realpos: 1, label_name: '新' },
        { word: '第一条热搜', num: 1200, realpos: 1 },
      ],
    },
  })
  assert.deepEqual(items.map((item) => item.rank), [1, 2])
  assert.deepEqual(items.map((item) => item.title), ['第一条热搜', '第二条热搜'])
  assert.equal(items[0].heatRaw, 1200)
  assert.equal(items[0].tag, '新')
  assert.match(items[0].url, /^https:\/\/s\.weibo\.com\/weibo\?q=/)
})

test('百度热搜解析：读取 s-data，跳过置顶条目', () => {
  const payload = {
    data: {
      cards: [
        {
          component: 'rankList',
          content: [
            { word: '置顶要闻', hotScore: '999', isTop: true, rawUrl: 'https://www.baidu.com/s?wd=a', hotTag: '0' },
            { word: '百度第一条', hotScore: '7809134', rawUrl: 'https://www.baidu.com/s?wd=b', hotTag: '1' },
            { word: '百度第二条', hotScore: '7713540', rawUrl: 'https://www.baidu.com/s?wd=c', hotTag: '0' },
          ],
        },
      ],
    },
  }
  const html = `<div><div id="sanRoot"><!--s-data:${JSON.stringify(payload)}--></div></div>`
  const items = parseBaiduHotSearch(html)
  assert.deepEqual(items.map((item) => item.title), ['百度第一条', '百度第二条'])
  assert.equal(items[0].rank, 1)
  assert.equal(items[0].heatRaw, 7809134)
  assert.equal(items[0].tag, '新')
  assert.equal(parseBaiduHotSearch('<html>没有内嵌数据</html>').length, 0)
})

test('知乎热榜解析：问题转公开链接，热度文字转数值', () => {
  const items = parseZhihuHotList({
    data: [
      { detail_text: '2903 万热度', target: { id: 123, type: 'question', title: '知乎第一条', url: 'https://api.zhihu.com/questions/123' } },
      { detail_text: '1.2 亿热度', target: { id: 456, type: 'article', title: '知乎第二条', url: 'https://api.zhihu.com/articles/456' } },
      { detail_text: '没有标题', target: { id: 789, type: 'question' } },
    ],
  })
  assert.equal(items.length, 2)
  assert.equal(items[0].url, 'https://www.zhihu.com/question/123')
  assert.equal(items[0].heatRaw, 29030000)
  assert.equal(items[1].url, 'https://zhuanlan.zhihu.com/p/456')
  assert.equal(items[1].heatRaw, 120000000)
})

test('抖音、B站、头条热榜解析：标题、热度、排名与链接', () => {
  const douyin = parseDouyinHotList({
    word_list: [
      { word: '抖音第一条', hot_value: 11614013, label: 3 },
      { word: '抖音第二条', hot_value: 11406427, label: 1 },
    ],
  })
  assert.deepEqual(douyin.map((item) => item.title), ['抖音第一条', '抖音第二条'])
  assert.equal(douyin[0].heatRaw, 11614013)
  assert.equal(douyin[0].tag, '热')
  assert.equal(douyin[1].tag, '新')
  assert.match(douyin[0].url, /douyin\.com\/search\//)

  const bilibili = parseBilibiliHotSearch({
    data: { trending: { list: [{ keyword: 'B站第一条', heat_score: 738913 }, { keyword: 'B站第二条', heat_score: 678649 }] } },
  })
  assert.deepEqual(bilibili.map((item) => item.title), ['B站第一条', 'B站第二条'])
  assert.equal(bilibili[0].heatRaw, 738913)
  assert.match(bilibili[0].url, /search\.bilibili\.com/)

  const toutiao = parseToutiaoHotBoard({
    data: [
      { Title: '头条第一条', HotValue: '16497277', ClusterIdStr: '7721296466278432819', Url: 'https://www.toutiao.com/trending/7721296466278432819/?x=1' },
      { Title: '头条第二条', HotValue: '14927353', ClusterIdStr: '7721296466278432820' },
    ],
  })
  assert.deepEqual(toutiao.map((item) => item.title), ['头条第一条', '头条第二条'])
  assert.equal(toutiao[0].url, 'https://www.toutiao.com/trending/7721296466278432819/')
  assert.equal(toutiao[0].heatRaw, 16497277)
})

test('名次归一化：榜首 100、末位 0，原始热度不参与跨平台计算', () => {
  assert.equal(normalizeHotHeat(1, 50), 100)
  assert.equal(normalizeHotHeat(50, 50), 0)
  assert.equal(normalizeHotHeat(26, 51), 50)
  assert.equal(normalizeHotHeat(1, 1), 100)
  assert.equal(normalizeHotHeat(0, 50), 0)
  assert.equal(normalizeHotHeat(3, 0), 0)
})

test('条目键：同一榜单同一标题稳定，不同榜单互不冲突', () => {
  assert.equal(hotItemKey('weibo', '安雯去世'), hotItemKey('weibo', ' 安雯去世 '))
  assert.notEqual(hotItemKey('weibo', '安雯去世'), hotItemKey('douyin', '安雯去世'))
})

function entryRow(overrides) {
  return {
    board_id: 'weibo',
    item_key: 'hot_a',
    source_id: 'weibo-hot',
    title: '示例条目',
    url: 'https://example.com',
    rank: 1,
    heat_raw: 1000000,
    heat_norm: 100,
    tag: '',
    people: '[]',
    first_seen_at: 1000,
    last_seen_at: 1000,
    peak_rank: 1,
    prev_rank: 0,
    appear_count: 1,
    ...overrides,
  }
}

test('平台热榜视图：在榜、新进、排名变化与在榜时长字段', () => {
  const rows = [
    entryRow({ board_id: 'weibo', item_key: 'hot_a', title: '微博新条目', rank: 2, heat_norm: 98, appear_count: 1 }),
    entryRow({
      board_id: 'weibo',
      item_key: 'hot_b',
      title: '微博老条目',
      rank: 1,
      heat_norm: 100,
      first_seen_at: 1000,
      last_seen_at: 1000,
      prev_rank: 4,
      appear_count: 5,
    }),
    entryRow({ board_id: 'douyin', item_key: 'hot_c', title: '抖音条目', rank: 1, heat_norm: 100 }),
  ]
  const boards = buildHotBoardsPayload(rows, 1000)
  assert.equal(boards.length, 2)
  const weibo = boards.find((board) => board.id === 'weibo')
  assert.equal(weibo.onBoardCount, 2)
  assert.equal(weibo.items[0].title, '微博老条目')
  assert.equal(weibo.items[0].isNew, false)
  assert.equal(weibo.items[0].delta, 3)
  assert.equal(weibo.items[1].isNew, true)
  assert.equal(weibo.items[1].delta, null)
  const oldBoard = buildHotBoardsPayload(rows, 1000 + 3 * 3600)
  assert.equal(oldBoard.find((board) => board.id === 'weibo').onBoardCount, 0)
})

test('热度人物：同一人跨平台合并，共振加分，指数封顶 100，并只统计当日条目', () => {
  const rows = [
    entryRow({ board_id: 'weibo', item_key: 'a', title: '王楚然座位引热议', rank: 4, heat_norm: 93, people: JSON.stringify(['王楚然']), last_seen_at: 5000 }),
    entryRow({ board_id: 'douyin', item_key: 'b', title: '王楚然黄景瑜同台领奖', rank: 16, heat_norm: 70, people: JSON.stringify(['王楚然', '黄景瑜']), last_seen_at: 5000 }),
    entryRow({ board_id: 'baidu', item_key: 'c', title: '旧闻：吴京', rank: 1, heat_norm: 100, people: JSON.stringify(['吴京']), last_seen_at: 1000 }),
  ]
  const people = buildHotPeopleRanking(rows, { dayStart: 2000 })
  assert.deepEqual(people.map((person) => person.name), ['王楚然', '黄景瑜'])
  const wang = people[0]
  assert.equal(wang.boardCount, 2)
  assert.equal(wang.bestRank, 4)
  assert.equal(wang.score, Math.min(100, 93 + 70 + 20))
  assert.deepEqual(wang.boards.map((board) => board.label), ['微博', '抖音'])
  assert.equal(wang.titles.length, 2)
  assert.equal(people[1].score, 70)
})

test('热度人物：跨平台共振分数封顶 100', () => {
  const rows = ['weibo', 'douyin', 'baidu', 'zhihu'].map((boardId, index) =>
    entryRow({
      board_id: boardId,
      item_key: `k${index}`,
      title: '同一个人上榜多处',
      rank: 1,
      heat_norm: 100,
      people: JSON.stringify(['罗家英']),
      last_seen_at: 5000,
    }),
  )
  const people = buildHotPeopleRanking(rows, { dayStart: 2000 })
  assert.equal(people[0].score, 100)
  assert.equal(people[0].boardCount, 4)
})

test('上海自然日零点换算', () => {
  const dayStart = getShanghaiDayStartSeconds(Date.parse('2026-12-21T08:00:00.000Z'))
  assert.equal(new Date(dayStart * 1000).toISOString(), '2026-12-20T16:00:00.000Z')
})

test('迁移与采集链路守卫：热榜独立成表，不写入事件帖子表', () => {
  const migration = fs.readFileSync(new URL('../migrations/0167_public_opinion_hot_boards.sql', import.meta.url), 'utf8')
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public_opinion_hot_entries/)
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public_opinion_hot_snapshots/)
  assert.match(migration, /PRIMARY KEY \(board_id, item_key\)/)
  const collector = fs.readFileSync(new URL('../lib/publicOpinion/collector.js', import.meta.url), 'utf8')
  assert.match(collector, /fetchHotBoardItems/)
  assert.doesNotMatch(collector, /INSERT INTO public_opinion_posts[^`]*hot/i)
})
