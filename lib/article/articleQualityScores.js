import {
  ACTIVE_ARTICLE_QUALITY_RUBRIC,
  getArticleQualityRubric,
} from './articleQualityRubric.js'

const CONTENT_KEY_RE = /^[a-z0-9][a-z0-9:_-]{0,179}$/i
const MAX_REASON_LEN = 500

export function normalizeContentKey(value) {
  const key = String(value || '').trim()
  if (!key || !CONTENT_KEY_RE.test(key)) return null
  return key
}

function parseDimensionsJson(raw) {
  if (!raw) return null
  try {
    const parsed = JSON.parse(String(raw))
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function rowToArticleQualityScore(row) {
  if (!row) return null
  const contentKey = normalizeContentKey(row.content_key)
  const rubricVersion = String(row.rubric_version || '').trim()
  const dimensionsRaw = parseDimensionsJson(row.dimensions_json)
  if (!contentKey || !rubricVersion || !dimensionsRaw?.length) return null

  const rubric = getArticleQualityRubric(rubricVersion)
  const dimensionById = new Map(
    dimensionsRaw.map((item) => [String(item?.id || '').trim(), item]).filter(([id]) => id),
  )

  const dimensions = (rubric?.dimensions || []).map(({ id, label, hint }) => {
    const hit = dimensionById.get(id)
    const score = Number(hit?.score)
    const reason = String(hit?.reason || '').trim()
    if (!Number.isFinite(score) || !reason) return null
    return { id, label: label || id, hint: hint || '', score, reason }
  })

  if (dimensions.some((item) => !item)) return null

  const totalScore = dimensions.reduce((sum, item) => sum + item.score, 0)
  const storedTotal = Number(row.total_score)
  if (Number.isFinite(storedTotal) && storedTotal !== totalScore) return null

  return {
    contentKey,
    rubricVersion,
    rubricUpdatedAt: rubric?.updatedAt || null,
    scale: rubric?.scale || ACTIVE_ARTICLE_QUALITY_RUBRIC.scale,
    pointsPerDimension: rubric?.pointsPerDimension || ACTIVE_ARTICLE_QUALITY_RUBRIC.pointsPerDimension,
    totalScore,
    dimensions,
    rater: {
      label: String(row.rater_label || '文章评分助手').trim() || '文章评分助手',
      model: String(row.rater_model || '').trim(),
    },
    ratedAt: Number(row.rated_at) || null,
  }
}

export function validateArticleQualitySubmission(body, { rubric = ACTIVE_ARTICLE_QUALITY_RUBRIC } = {}) {
  const contentKey = normalizeContentKey(body?.contentKey)
  if (!contentKey) return { error: 'INVALID_CONTENT_KEY' }

  const rubricVersion = String(body?.rubricVersion || rubric.version || '').trim()
  const resolvedRubric = getArticleQualityRubric(rubricVersion)
  if (!resolvedRubric) return { error: 'INVALID_RUBRIC_VERSION' }

  const inputDimensions = Array.isArray(body?.dimensions) ? body.dimensions : null
  if (!inputDimensions?.length) return { error: 'INVALID_DIMENSIONS' }

  const byId = new Map()
  for (const item of inputDimensions) {
    const id = String(item?.id || '').trim()
    if (!id || byId.has(id)) return { error: 'INVALID_DIMENSIONS' }
    byId.set(id, item)
  }

  const max = resolvedRubric.pointsPerDimension
  const dimensions = []
  for (const def of resolvedRubric.dimensions) {
    const hit = byId.get(def.id)
    if (!hit) return { error: 'MISSING_DIMENSION', detail: def.id }
    const score = Number(hit.score)
    const reason = String(hit.reason || '').trim()
    if (!Number.isInteger(score) || score < 0 || score > max) {
      return { error: 'INVALID_DIMENSION_SCORE', detail: def.id }
    }
    if (!reason || reason.length > MAX_REASON_LEN) {
      return { error: 'INVALID_DIMENSION_REASON', detail: def.id }
    }
    dimensions.push({ id: def.id, score, reason })
  }

  const totalScore = dimensions.reduce((sum, item) => sum + item.score, 0)
  const raterLabel = String(body?.rater?.label || body?.raterLabel || '文章评分助手').trim() || '文章评分助手'
  const raterModel = String(body?.rater?.model || body?.raterModel || '').trim()
  const ratedAt = Number(body?.ratedAt)
  const now = Date.now()

  return {
    value: {
      contentKey,
      rubricVersion: resolvedRubric.version,
      totalScore,
      dimensions,
      dimensionsJson: JSON.stringify(dimensions),
      raterLabel,
      raterModel,
      ratedAt: Number.isFinite(ratedAt) && ratedAt > 0 ? Math.floor(ratedAt) : now,
      createdAt: now,
      updatedAt: now,
    },
  }
}

export async function getArticleQualityScore(db, contentKey) {
  const key = normalizeContentKey(contentKey)
  if (!key) return null
  const row = await db
    .prepare(
      `SELECT content_key, rubric_version, total_score, dimensions_json, rater_label, rater_model, rated_at
       FROM article_quality_scores WHERE content_key = ?`,
    )
    .bind(key)
    .first()
  return rowToArticleQualityScore(row)
}

export async function upsertArticleQualityScore(db, submission) {
  const validated = validateArticleQualitySubmission(submission)
  if (validated.error) return validated
  const { value } = validated
  const existing = await db
    .prepare('SELECT created_at FROM article_quality_scores WHERE content_key = ?')
    .bind(value.contentKey)
    .first()
  const createdAt = Number(existing?.created_at) || value.createdAt

  await db
    .prepare(
      `INSERT INTO article_quality_scores (
         content_key, rubric_version, total_score, dimensions_json,
         rater_label, rater_model, rated_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(content_key) DO UPDATE SET
         rubric_version = excluded.rubric_version,
         total_score = excluded.total_score,
         dimensions_json = excluded.dimensions_json,
         rater_label = excluded.rater_label,
         rater_model = excluded.rater_model,
         rated_at = excluded.rated_at,
         updated_at = excluded.updated_at`,
    )
    .bind(
      value.contentKey,
      value.rubricVersion,
      value.totalScore,
      value.dimensionsJson,
      value.raterLabel,
      value.raterModel,
      value.ratedAt,
      createdAt,
      value.updatedAt,
    )
    .run()
  return { score: await getArticleQualityScore(db, value.contentKey) }
}