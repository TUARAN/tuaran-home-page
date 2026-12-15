import { blankOutcomeMetrics, loadXOutcomeMetrics } from './actionOutcomes.js'
import { shanghaiDateKey } from '../automation/dailyGreeting.js'

const DAY = 86400000
export const EXPERIMENT_ID = 'reply-specific-point-v1'

export function baselineStatus(rows, now = Date.now()) {
  const dates = new Set(rows.map(row => row.date))
  const required = Array.from({ length: 14 }, (_, i) => shanghaiDateKey(now - (i + 1) * DAY))
  const days = required.filter(date => dates.has(date)).length
  return { ready: days === 14, days, requiredDays: 14, from: required[13], to: required[0] }
}

export async function readOutcomeLoop(db, accountHandle, now = Date.now()) {
  const account = String(accountHandle || '').replace(/^@/, '').toLowerCase()
  if (!/^[a-z0-9_]{1,15}$/.test(account)) return { ok: false, error: 'INVALID_ACCOUNT' }
  try {
    const result = await db.prepare(`SELECT snapshot_date AS date FROM x_follower_snapshots
      WHERE account_handle = ? AND snapshot_date >= ? ORDER BY snapshot_date`).bind(account, shanghaiDateKey(now - 14 * DAY)).all()
    const baseline = baselineStatus(result.results || [], now)
    const outcomes = await loadXOutcomeMetrics(db, { handles: [account], now })
    const metrics = outcomes.metrics.get(account) || blankOutcomeMetrics()
    baseline.missingMetrics = Object.keys(metrics).filter(key => metrics[key] == null)
    baseline.ready = baseline.ready && !baseline.missingMetrics.length && !outcomes.unavailable
    const first = await db.prepare(`SELECT MIN(e.occurred_at) AS at FROM x_action_context c
      JOIN community_action_events e ON e.id = c.event_id WHERE c.account_handle = ? AND c.experiment_id = ?`)
      .bind(account, EXPERIMENT_ID).first()
    const startedAt = Number(first?.at) || null
    const groups = await db.prepare(`SELECT c.market, c.source, c.variant, c.prompt_hash AS promptHash, COUNT(*) AS actions,
      SUM(CASE WHEN o.observed_at IS NOT NULL THEN 1 ELSE 0 END) AS observed,
      SUM(CASE WHEN o.replies > 0 THEN 1 ELSE 0 END) AS replied
      FROM x_action_context c JOIN community_action_events e ON e.id = c.event_id
      LEFT JOIN (SELECT e2.id, MAX(p.replies) AS replies, MAX(p.observed_at) AS observed_at
        FROM community_action_events e2 JOIN x_post_observations p
        ON p.account_handle = e2.account_handle AND p.post_id = e2.result_id
        AND p.observed_at >= e2.occurred_at + 86400000 AND p.observed_at <= e2.occurred_at + 604800000
        WHERE e2.account_handle = ? GROUP BY e2.id) o ON o.id = e.id
      WHERE c.account_handle = ? AND c.experiment_id = ? AND e.result = 'success' AND e.occurred_at <= ?
      GROUP BY c.market, c.source, c.variant, c.prompt_hash ORDER BY c.market, c.source, c.variant LIMIT 12`)
      .bind(account, account, EXPERIMENT_ID, now - 7 * DAY).all()
    const finished = startedAt && now >= startedAt + 14 * DAY
    return {
      ok: true, account, asOf: now, unavailable: outcomes.unavailable,
      metrics, baseline,
      experiment: { id: EXPERIMENT_ID, status: finished ? 'review' : baseline.ready ? 'eligible' : 'baseline', startedAt, endsAt: startedAt ? startedAt + 14 * DAY : null, groups: groups.results || [], allocation: '50/50', variable: 'reply-prompt' },
      limitations: ['粉丝列表仅覆盖已加载账号，回关率是已观察到的下限。', '评论读数不是完整抓取，缺采不等于无人回复。', '净增粉不能归因到单条评论或实验组。', '策略修改只提议，由站长确认后生效。'],
    }
  } catch (error) {
    if (!/no such table|no such column/i.test(String(error?.message || error))) throw error
    return { ok: true, account, asOf: now, unavailable: true, metrics: blankOutcomeMetrics(), baseline: { ready: false, days: 0, requiredDays: 14 }, experiment: { status: 'unavailable' } }
  }
}
