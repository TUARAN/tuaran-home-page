import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'

import { ACTIVE_ARTICLE_QUALITY_RUBRIC } from '../../lib/article/articleQualityRubric.js'
import {
  getArticleQualityScore,
  upsertArticleQualityScore,
  validateArticleQualitySubmission,
} from '../../lib/article/articleQualityScores.js'

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../../migrations')

function makeDb() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync(join(migrationsDir, '0179_article_quality_scores.sql'), 'utf8'))
  return {
    prepare(sql) {
      return {
        bind(...values) {
          const stmt = sqlite.prepare(sql)
          return {
            async first() {
              return stmt.get(...values) || null
            },
            async run() {
              return stmt.run(...values)
            },
          }
        },
      }
    },
  }
}

function samplePayload(overrides = {}) {
  return {
    contentKey: 'research:topics:sample-article',
    rubricVersion: ACTIVE_ARTICLE_QUALITY_RUBRIC.version,
    rater: { label: '文章评分助手', model: 'example-model' },
    dimensions: ACTIVE_ARTICLE_QUALITY_RUBRIC.dimensions.map((dim, index) => ({
      id: dim.id,
      score: 16 + (index % 3),
      reason: `${dim.label}样例理由。`,
    })),
    ...overrides,
  }
}

test('rubric registry exposes five twenty-point dimensions', () => {
  assert.equal(ACTIVE_ARTICLE_QUALITY_RUBRIC.scale, 100)
  assert.equal(ACTIVE_ARTICLE_QUALITY_RUBRIC.pointsPerDimension, 20)
  assert.equal(ACTIVE_ARTICLE_QUALITY_RUBRIC.dimensions.length, 5)
  assert.match(ACTIVE_ARTICLE_QUALITY_RUBRIC.dimensions[0].label, /中文感/)
})

test('validateArticleQualitySubmission requires every rubric dimension', () => {
  const incomplete = validateArticleQualitySubmission({
    ...samplePayload(),
    dimensions: samplePayload().dimensions.slice(0, 4),
  })
  assert.equal(incomplete.error, 'MISSING_DIMENSION')

  const ok = validateArticleQualitySubmission(samplePayload())
  assert.equal(ok.error, undefined)
  assert.equal(ok.value.totalScore, ok.value.dimensions.reduce((sum, item) => sum + item.score, 0))
})

test('upsert and read article quality score by content key', async () => {
  const db = makeDb()
  const payload = samplePayload()
  const write = await upsertArticleQualityScore(db, payload)
  assert.ok(write.score)
  assert.equal(write.score.contentKey, payload.contentKey)
  assert.equal(write.score.dimensions.length, 5)

  const read = await getArticleQualityScore(db, payload.contentKey)
  assert.equal(read.totalScore, write.score.totalScore)
  assert.equal(read.dimensions[0].label, ACTIVE_ARTICLE_QUALITY_RUBRIC.dimensions[0].label)

  const missing = await getArticleQualityScore(db, 'research:topics:missing')
  assert.equal(missing, null)
})