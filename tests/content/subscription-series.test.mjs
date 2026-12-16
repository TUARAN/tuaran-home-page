import assert from 'node:assert/strict'
import test from 'node:test'

import {
  SUBSCRIPTION_SERIES,
  getSeriesForContentKey,
  getSubscriptionSeries,
  toSeriesProps,
} from '../../lib/content/subscriptionSeries.js'

test('置身系列调研与置身钉内资源页归入「置身X内」', () => {
  assert.equal(getSeriesForContentKey('resource:shen-zhi-ding-nei')?.key, 'shen-zhi-x-nei')
  assert.equal(
    getSeriesForContentKey('research:topics:shen-zhi-mi-nei-xiaomi-workplace-observation')?.key,
    'shen-zhi-x-nei',
  )
})

test('人物调研与人物类资源页归入「人物观察」', () => {
  assert.equal(getSeriesForContentKey('research:people:chen-jining')?.key, 'people')
  assert.equal(getSeriesForContentKey('resource:liang-wenfeng-investor-meeting')?.key, 'people')
})

test('不属于系列的内容保持通用订阅', () => {
  assert.equal(getSeriesForContentKey('research:topics:parkinsons-law'), null)
  assert.equal(getSeriesForContentKey('resource:shen-zhi-ding-nei-extra'), null)
  assert.equal(getSeriesForContentKey(''), null)
  assert.equal(getSeriesForContentKey(undefined), null)
})

test('系列 key 唯一，查询未知 key 返回 null', () => {
  const keys = SUBSCRIPTION_SERIES.map((series) => series.key)
  assert.equal(new Set(keys).size, keys.length)
  assert.equal(getSubscriptionSeries('people')?.title, '人物观察')
  assert.equal(getSubscriptionSeries('nope'), null)
})

test('传给客户端的字段不含匹配规则', () => {
  const props = toSeriesProps(getSubscriptionSeries('people'))
  assert.deepEqual(Object.keys(props).sort(), ['eyebrow', 'heading', 'key', 'pitch', 'title'])
  assert.equal(toSeriesProps(null), null)
})
