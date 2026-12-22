// 发布后自动分发（#1171）：普通文章首次发布成功后，按主阵地白名单在分发任务台排一条待审核任务。
// 这里的任何失败都只记录原因，不影响文章发布本身。
import { createDistributionJob } from './jobs.js'
import { DISTRIBUTION_PLATFORMS } from './platforms.js'

// 默认不开：白名单由站长在 Cloudflare 环境变量 DISTRIBUTION_FANOUT_PLATFORMS 里显式填写（逗号分隔平台 id）。
export const DEFAULT_FANOUT_PLATFORMS = []
// 自动任务的计划时间推迟一个审核窗口，窗口内智能体不会领取，站长可在任务台取消或改期。
export const DEFAULT_FANOUT_REVIEW_HOURS = 24
export const FANOUT_CREATED_BY = 'publish-fanout'

const KNOWN_PLATFORM_IDS = new Set(DISTRIBUTION_PLATFORMS.map((platform) => platform.id))

export function resolveFanoutConfig(env = {}) {
  const raw = String(env.DISTRIBUTION_FANOUT_PLATFORMS ?? '').trim()
  const requested = raw
    ? raw.split(/[\s,，]+/).map((id) => id.trim().toLowerCase()).filter(Boolean)
    : DEFAULT_FANOUT_PLATFORMS
  const platformIds = [...new Set(requested)].filter((id) => KNOWN_PLATFORM_IDS.has(id))
  const hours = Number(env.DISTRIBUTION_FANOUT_REVIEW_HOURS)
  const reviewHours = Number.isFinite(hours) && hours >= 0 && hours <= 24 * 14 ? hours : DEFAULT_FANOUT_REVIEW_HOURS
  return { platformIds, reviewHours, enabled: platformIds.length > 0 }
}

// 只在「这次保存把文章从未发布变成已发布」时触发，后续编辑不重复排任务。
export function isFirstPublish(previous, next) {
  return next?.status === 'published' && !previous?.published_at
}

export function buildFanoutJobInput({ slug, title, summary, tags, markdown }, { platformIds, reviewHours, now = Date.now() }) {
  return {
    contentKey: `article:${slug}`,
    contentShape: 'article',
    title,
    url: `https://2aran.com/articles/${encodeURIComponent(slug)}`,
    summary: summary || '',
    tags: Array.isArray(tags) ? tags : [],
    markdown,
    platformIds,
    plannedAt: now + reviewHours * 3600000,
  }
}

/**
 * @returns {Promise<{status: 'created'|'reused'|'skipped'|'failed', reason?: string, jobId?: string, platformIds?: string[]}>}
 */
export async function fanoutPublishedArticle(db, article, { env = {}, now = Date.now() } = {}) {
  const config = resolveFanoutConfig(env)
  if (!config.enabled) return { status: 'skipped', reason: 'NO_PLATFORMS' }
  const markdown = article?.content?.type === 'markdown' ? String(article.content.markdown || '').trim() : ''
  if (!markdown) return { status: 'skipped', reason: 'NOT_MARKDOWN' }
  if (!article?.slug || !article?.title) return { status: 'skipped', reason: 'MISSING_FIELDS' }
  try {
    const input = buildFanoutJobInput({ ...article, markdown }, { ...config, now })
    const job = await createDistributionJob(db, input, {
      createdBy: FANOUT_CREATED_BY,
      duplicatePolicy: 'reuse',
      now,
    })
    return { status: job.reused ? 'reused' : 'created', jobId: job.id, platformIds: job.platformIds }
  } catch (error) {
    return { status: 'failed', reason: String(error?.message || error).slice(0, 200) }
  }
}
