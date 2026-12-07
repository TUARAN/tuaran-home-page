import assert from 'node:assert/strict'
import test from 'node:test'

import { normalizeDistributionJobInput } from '../lib/distribution/jobs.js'
import {
  distributionCatalogStats,
  getDistributionCatalogShape,
  listDistributionCatalogShapes,
  supportedCatalogPlaybookIds,
} from '../lib/distribution/platformCatalog.js'
import { DISTRIBUTION_AGENT_PLATFORM_IDS, DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS } from '../lib/distribution/playbooks.js'
import { buildDistributorSkill } from '../lib/distribution/skill.js'
import { contentShapeLabel, DISTRIBUTION_CONTENT_SHAPES } from '../lib/distribution/shapes.js'

test('四种形态的平台清单数量与手册覆盖', () => {
  assert.deepEqual(DISTRIBUTION_CONTENT_SHAPES, ['short', 'article', 'ebook', 'opensource'])
  assert.deepEqual(
    listDistributionCatalogShapes().map((shape) => [shape.id, shape.supported, shape.total]),
    [
      ['short', DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS.length, 28],
      ['article', DISTRIBUTION_AGENT_PLATFORM_IDS.length, 31],
      ['ebook', 0, 14],
      ['opensource', 0, 26],
    ],
  )
  assert.deepEqual(supportedCatalogPlaybookIds('article').sort(), [...DISTRIBUTION_AGENT_PLATFORM_IDS].sort())
  assert.deepEqual(supportedCatalogPlaybookIds('short').sort(), [...DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS].sort())
  assert.equal(getDistributionCatalogShape('short').groups.find((group) => group.id === 'instant').platforms.length, 9)
  assert.equal(contentShapeLabel('ebook'), '电子书')
  assert.equal(contentShapeLabel('opensource'), '开源项目')
  assert.equal(distributionCatalogStats('article').verb, '分发文章')
})

test('电子书和开源项目不能建成任务', () => {
  assert.throws(
    () => normalizeDistributionJobInput({ contentShape: 'ebook', title: '小册', url: 'https://2aran.com/a', markdown: '# 正文' }),
    /SHAPE_NOT_READY/,
  )
  assert.throws(
    () => normalizeDistributionJobInput({ contentShape: 'opensource', title: '项目', url: 'https://github.com/TUARAN/tuaran-home-page', markdown: '# 正文' }),
    /SHAPE_NOT_READY/,
  )
})

test('skill 写出四种清单，待支持平台不探索发布', () => {
  const skill = buildDistributorSkill()
  assert.match(skill, /分发文章（`article`）已支持 10\/31/)
  assert.match(skill, /分发观点（`short`）已支持 5\/28/)
  assert.match(skill, /分发电子书（`ebook`）已支持 0\/14/)
  assert.match(skill, /分发开源项目（`opensource`）已支持 0\/26/)
  assert.match(skill, /掘金沸点（`juejin`，已支持）/)
  assert.match(skill, /脉脉（待支持）/)
  assert.match(skill, /起点中文网（待支持）/)
  assert.match(skill, /GitHub（待支持）/)
  assert.match(skill, /手册未写/)
  assert.match(skill, /不要边探索边发布/)
  assert.doesNotMatch(skill, /先问任务创建者：跳过，还是边探索边发布/)
})
