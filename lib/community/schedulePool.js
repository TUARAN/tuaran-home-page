// A compact, per-account projection. No persona, prompt, message or raw task
// detail is accepted from the worker. Use the same action names as the cards.
import taxonomy from '../../tools/x-reply-clipboard-extension/actionTaxonomy.js'
import { X_EXTENSION_TASK_SHELF } from './xExtensionTaskShelf.js'

const labels = tasks => Object.fromEntries(tasks.map(({ id, label }) => [id, label]))
const TASKS = {
  x: labels(X_EXTENSION_TASK_SHELF),
  juejin: { checkin: '签到补签', pin: '发布沸点', article: '写文章草稿', ...labels(taxonomy.buildActionTasks('juejin')) },
  xhs: { comment: '评论推荐页', poster: '发布笔记', private: '调整笔记可见' },
  csdn: labels(taxonomy.buildActionTasks('csdn')),
  zhihu: labels(taxonomy.buildActionTasks('zhihu')),
  toutiao: labels(taxonomy.buildActionTasks('toutiao')),
}
const ACTION = '(?:私信|群发|对话|创作|表态|连接|传播|收束|维护)'
const GROUP = `${ACTION}(?:、${ACTION}){0,8}`
const STRATEGY = new RegExp(`^(?:均衡轮换|${GROUP}优先(?: · 减少${GROUP})?|减少${GROUP})$`, 'u')
const STATES = new Set(['running', 'paused', 'blocked', 'quota', 'cooling', 'waiting', 'ready'])
const MAX_AGE = 5 * 60 * 1000

export function normalizePoolReport(platform, raw, now) {
  if (!raw || !Object.hasOwn(TASKS, platform) || !Array.isArray(raw.tasks)) return null
  if (!Number.isSafeInteger(raw.at) || raw.at > now + 60000 || raw.at < now - MAX_AGE) return null
  if (typeof raw.strategy !== 'string' || !STRATEGY.test(raw.strategy)) return null
  const seen = new Set()
  const tasks = []
  for (const row of raw.tasks.slice(0, 48)) {
    if (typeof row?.id !== 'string' || !Object.hasOwn(TASKS[platform], row.id) || seen.has(row.id)) continue
    if (!STATES.has(row.state) || !Number.isInteger(row.score) || row.score < -3 || row.score > 22 || ![0, 4, -4].includes(row.weight)) continue
    seen.add(row.id)
    tasks.push({ id: row.id, state: row.state, score: row.score, weight: row.weight })
  }
  return tasks.length ? { at: raw.at, strategy: raw.strategy, tasks } : null
}

export async function readOwnerTaskPool(db, now = Date.now()) {
  // A device can change accounts between heartbeats. Never attach an old
  // schedule to a new login, or combine different platforms by handle alone.
  const { results } = await db.prepare(`SELECT d.platform, d.account_handle, r.tasks_json
    FROM x_extension_runtime r JOIN community_action_devices d
      ON d.id = r.device_id AND d.account_handle = r.account_handle
    WHERE r.reported_at >= ? AND d.last_seen_at >= ? AND d.account_handle != '' AND d.attention != 'login'
      AND d.platform IN (${Object.keys(TASKS).map(() => '?').join(', ')})
    ORDER BY r.reported_at DESC LIMIT 120`).bind(now - MAX_AGE, now - MAX_AGE, ...Object.keys(TASKS)).all()
  const accounts = []
  const seen = new Set()
  for (const row of results || []) {
    const key = row.platform + ':' + row.account_handle
    if (seen.has(key)) continue
    let snapshot
    try { snapshot = JSON.parse(row.tasks_json) } catch { continue }
    if (snapshot?.poolPlatform !== row.platform) continue
    const pool = normalizePoolReport(row.platform, snapshot.pool, now)
    if (!pool) continue
    seen.add(key)
    accounts.push({
      platform: row.platform, account: row.account_handle, at: pool.at, strategy: pool.strategy,
      tasks: pool.tasks.map(task => ({
        ...task,
        label: TASKS[row.platform][task.id],
        action: taxonomy.labelOf(row.platform, task.id),
      })),
    })
  }
  return accounts
}
