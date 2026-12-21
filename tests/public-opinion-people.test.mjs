import assert from 'node:assert/strict'
import test from 'node:test'

import { PERSON_LEXICON_STATS, extractPersonNames } from '../lib/publicOpinion/personExtraction.js'

test('词典命中：中文公众人物与音译外国人名', () => {
  assert.deepEqual(extractPersonNames('孙浩曝胡歌随身携带除颤仪'), ['孙浩', '胡歌'])
  assert.deepEqual(extractPersonNames('王楚然黄景瑜同台领奖'), ['王楚然', '黄景瑜'])
  assert.deepEqual(extractPersonNames('87版红楼梦晴雯扮演者安雯去世'), ['安雯'])
  assert.deepEqual(extractPersonNames('扎克伯格严格限制自家孩子用电子设备'), ['扎克伯格'])
  assert.deepEqual(extractPersonNames('梅拉尼娅发G20合影高市早苗只露头发'), ['高市早苗'])
  assert.deepEqual(extractPersonNames('刷到莫言余华的年终总结了'), ['莫言', '余华'])
})

test('规则命中：词典外的人名按姓氏与语境线索识别', () => {
  assert.deepEqual(extractPersonNames('吴宜泽9:3击败周跃龙夺冠'), ['吴宜泽', '周跃龙'])
  assert.deepEqual(extractPersonNames('张水华在莆田马拉松赛再夺冠'), ['张水华'])
  assert.deepEqual(extractPersonNames('欧阳娜娜现身机场'), ['欧阳娜娜'])
  assert.deepEqual(extractPersonNames('上官婉儿新剧定档'), ['上官婉儿'])
  assert.deepEqual(extractPersonNames('新人王小雨发文'), ['王小雨'])
  assert.deepEqual(extractPersonNames('卫诗雅2026年的关键词是平静'), ['卫诗雅'])
})

test('不把机构、地名、普通词语和动物名当成人名', () => {
  const negatives = [
    '上海交通委回应清退传闻',
    '这些百姓关心的事项落地如何',
    '近期低温雨雪天气为近两年来最强',
    '新郎新娘伴郎伴娘个个肌肉扎实',
    '专家科普冬至时节如何健康过冬',
    'get到为什么赌王千金喜欢窦骁了',
    '高铁票价下调',
    '金价暴跌原因',
    '周末去哪玩',
    '张家界景区免费开放',
    '多个百万粉丝吃播博主被禁言',
  ]
  for (const title of negatives) {
    const names = extractPersonNames(title)
    assert.ok(!names.includes('关心'), `${title} 不应抽出 关心`)
    assert.ok(!names.includes('郎新'), `${title} 不应抽出 郎新`)
    assert.ok(!names.includes('白虎'), `${title} 不应抽出 白虎`)
    assert.ok(!names.includes('健康'), `${title} 不应抽出 健康`)
    assert.ok(!names.includes('王雨'), `${title} 不应抽出 王雨`)
  }
  assert.deepEqual(extractPersonNames('这些百姓关心的事项落地如何'), [])
  assert.deepEqual(extractPersonNames('近期低温雨雪天气为近两年来最强'), [])
  assert.deepEqual(extractPersonNames('新郎新娘伴郎伴娘个个肌肉扎实'), [])
  assert.deepEqual(extractPersonNames('专家科普冬至时节如何健康过冬'), [])
  assert.deepEqual(extractPersonNames('高铁票价下调'), [])
  assert.deepEqual(extractPersonNames('周末去哪玩'), [])
  assert.deepEqual(extractPersonNames('张家界景区免费开放'), [])
})

test('同一标题里重复出现的人名只保留一次，并按出现顺序返回', () => {
  assert.deepEqual(extractPersonNames('胡歌新剧官宣，胡歌回应角色争议'), ['胡歌'])
  assert.deepEqual(extractPersonNames('雷军出马为小米募资，周鸿祎点评'), ['雷军', '周鸿祎'])
})

test('词典规模保持在通用量级，不做逐平台明星名单', () => {
  assert.ok(PERSON_LEXICON_STATS.surnames > 100)
  assert.ok(PERSON_LEXICON_STATS.knownNames > 100)
  assert.ok(PERSON_LEXICON_STATS.knownNames < 400)
  assert.ok(PERSON_LEXICON_STATS.stopWords > 100)
})
