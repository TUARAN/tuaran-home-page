import { isSuccessfulAutomationStatus, lastRunSettingKey } from '../automation/automationLastRun'
import { isOwnerUser } from '../auth/ownerAuth'
import { listSiteUsers } from '../auth/userDirectory'
import {
  automationAlertKey,
  buildAutomationAlertExcerpt,
  buildPayOrderExcerpt,
  payOrderNotificationKey,
} from './siteNotificationsCore'
import {
  buildCloudflareUsageAlertExcerpt,
  cloudflareUsageAlertKey,
  evaluateUsageAlerts,
} from './cloudflareUsage'

export {
  automationAlertKey,
  buildAutomationAlertExcerpt,
  buildPayOrderExcerpt,
  payOrderNotificationKey,
} from './siteNotificationsCore'

export async function findOwnerAccount(db) {
  try {
    const users = await listSiteUsers(db)
    return users.find((user) => isOwnerUser(user)) || null
  } catch {
    return null
  }
}

const PAID_ORDER_ACTOR_NAMES = {
  paid: '支付成功',
  created: '新订单',
  contact: '联系邮箱',
  failed: '下单失败',
}

async function lookupBuyerName(db, userId) {
  const id = String(userId || '').trim()
  if (!db || !id || id.startsWith('guest:')) return ''
  try {
    const row = await db
      .prepare('SELECT name FROM site_users WHERE platform_id = ?1 OR id = ?1 LIMIT 1')
      .bind(id)
      .first()
    return String(row?.name || '').trim()
  } catch {
    return ''
  }
}

/**
 * 支付订单变动：写入站长消息中心（type = paid_order）。
 * 同一订单 + 事件只通知一次（幂等）。
 */
export async function createPaidOrderNotification(db, {
  event,
  orderNo,
  resourceKey = '',
  amountFen = 0,
  userId = '',
  contactEmail = '',
  createdAt = Date.now(),
} = {}) {
  const kind = String(event || '').trim()
  const tradeNo = String(orderNo || '').trim()
  if (!db || !kind || !tradeNo) return { created: false, reason: 'invalid' }

  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { created: false, reason: 'owner_not_found' }

  const articleKey = payOrderNotificationKey(tradeNo, kind)
  if (!articleKey) return { created: false, reason: 'invalid_key' }

  const existing = await db
    .prepare(
      `SELECT id FROM comment_notifications
       WHERE type = 'paid_order' AND recipient_user_id = ?1 AND article_key = ?2
       LIMIT 1`,
    )
    .bind(String(owner.id), articleKey)
    .first()
  if (existing?.id) return { created: false, reason: 'already_created', id: Number(existing.id) }

  const buyerName = await lookupBuyerName(db, userId)
  const excerpt = buildPayOrderExcerpt({
    event: kind,
    amountFen,
    resourceKey,
    userId,
    buyerName,
    contactEmail,
  })
  const actorName = PAID_ORDER_ACTOR_NAMES[kind] || '支付订单'

  const row = await db
    .prepare(
      `INSERT INTO comment_notifications
         (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
          actor_user_image, article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
       VALUES ('paid_order', ?1, 'system:pay', 'system', ?2, NULL, ?3, 0, 0, ?4, ?5)
       RETURNING id`,
    )
    .bind(String(owner.id), actorName.slice(0, 80), articleKey, excerpt, createdAt)
    .first()

  return { created: Boolean(row?.id), id: Number(row?.id) || null, recipientUserId: owner.id }
}

export async function notifyOwner(db, {
  type,
  actor,
  articleKey,
  commentId = 0,
  replyToCommentId = 0,
  messageExcerpt,
  createdAt = Date.now(),
  skipRecipientUserId = '',
}) {
  if (!db || !type || !articleKey) return { created: false, reason: 'invalid' }
  if (actor?.isOwner || isOwnerUser(actor)) return { created: false, reason: 'owner_action' }

  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { created: false, reason: 'owner_not_found' }
  if (String(owner.id) === String(skipRecipientUserId || '')) {
    return { created: false, reason: 'already_notified' }
  }
  if (actor?.id && String(owner.id) === String(actor.id)) {
    return { created: false, reason: 'owner_action' }
  }

  const result = await db
    .prepare(
      `INSERT INTO comment_notifications
         (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
          actor_user_image, article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
    )
    .bind(
      type,
      String(owner.id),
      String(actor?.id || 'visitor'),
      String(actor?.provider || 'guest'),
      String(actor?.name || '一位访客'),
      actor?.image ? String(actor.image) : null,
      articleKey,
      Number(commentId) || 0,
      Number(replyToCommentId) || 0,
      String(messageExcerpt || '').slice(0, 160),
      createdAt
    )
    .run()

  return { created: Boolean(result?.meta?.changes), recipientUserId: owner.id }
}

function isUniqueConstraintError(error) {
  const message = String(error?.message || error?.cause?.message || '')
  return /UNIQUE constraint failed/i.test(message)
}

/**
 * 点赞通知：同一读者、同一篇文章只写一条。
 * 再次点赞不会再插一行；已读的历史记录也算已通知过。
 */
export async function notifyContentLike(db, {
  actor,
  articleKey,
  commentId = 0,
  messageExcerpt = '点赞了这篇内容',
  createdAt = Date.now(),
} = {}) {
  if (!db || !articleKey) return { created: false, reason: 'invalid' }
  if (actor?.isOwner || isOwnerUser(actor)) return { created: false, reason: 'owner_action' }

  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { created: false, reason: 'owner_not_found' }
  const actorId = String(actor?.id || '').trim()
  if (!actorId) return { created: false, reason: 'invalid' }
  if (String(owner.id) === actorId) return { created: false, reason: 'owner_action' }

  const existing = await db
    .prepare(
      `SELECT id FROM comment_notifications
       WHERE type = 'content_like'
         AND recipient_user_id = ?1
         AND actor_user_id = ?2
         AND article_key = ?3
       LIMIT 1`,
    )
    .bind(String(owner.id), actorId, articleKey)
    .first()
  if (existing?.id) return { created: false, reason: 'already_created', id: Number(existing.id) }

  try {
    const row = await db
      .prepare(
        `INSERT INTO comment_notifications
           (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
            actor_user_image, article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
         VALUES ('content_like', ?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?9)
         RETURNING id`,
      )
      .bind(
        String(owner.id),
        actorId,
        String(actor?.provider || 'guest'),
        String(actor?.name || '一位访客'),
        actor?.image ? String(actor.image) : null,
        articleKey,
        Number(commentId) || 0,
        String(messageExcerpt || '').slice(0, 160),
        createdAt,
      )
      .first()
    return { created: Boolean(row?.id), id: Number(row?.id) || null, recipientUserId: owner.id }
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { created: false, reason: 'already_created' }
    }
    throw error
  }
}

/** 取消赞时撤掉还没读的点赞通知。已读的留下，避免再赞一次又出现第二条。 */
export async function retractUnreadContentLike(db, {
  actor,
  articleKey,
} = {}) {
  if (!db || !articleKey) return { removed: 0, reason: 'invalid' }
  const actorId = String(actor?.id || '').trim()
  if (!actorId) return { removed: 0, reason: 'invalid' }

  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { removed: 0, reason: 'owner_not_found' }

  const result = await db
    .prepare(
      `DELETE FROM comment_notifications
       WHERE type = 'content_like'
         AND recipient_user_id = ?1
         AND actor_user_id = ?2
         AND article_key = ?3
         AND read_at IS NULL`,
    )
    .bind(String(owner.id), actorId, articleKey)
    .run()

  return { removed: Number(result?.meta?.changes) || 0, recipientUserId: owner.id }
}

export async function createWeeklySummaryNotification(db, {
  weekKey,
  messageExcerpt,
  createdAt = Date.now(),
}) {
  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { created: false, reason: 'owner_not_found' }

  const articleKey = `system:weekly:${weekKey}`
  const existing = await db
    .prepare(
      `SELECT id FROM comment_notifications
       WHERE type = 'weekly_summary' AND recipient_user_id = ?1 AND article_key = ?2
       LIMIT 1`
    )
    .bind(String(owner.id), articleKey)
    .first()
  if (existing?.id) return { created: false, reason: 'already_created', id: Number(existing.id) }

  const row = await db
    .prepare(
      `INSERT INTO comment_notifications
         (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
          actor_user_image, article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
       VALUES ('weekly_summary', ?1, 'system:weekly', 'system', '周总结', NULL, ?2, 0, 0, ?3, ?4)
       RETURNING id`
    )
    .bind(String(owner.id), articleKey, String(messageExcerpt || '').slice(0, 160), createdAt)
    .first()

  return { created: Boolean(row?.id), id: Number(row?.id) || null, recipientUserId: owner.id }
}

const EXTENSION_ALERT_LABELS = {
  'x-transient-error': 'X 页面提示临时错误，插件正在重连',
  'x-network-unreachable': '插件无法连接 X，正在自动重试',
  'x-draft-blocked': '回复框有未发送内容，安全重连正在等待',
}

export async function createExtensionAlertNotification(db, {
  deviceId,
  task,
  errorCode,
  accountHandle = '',
  extensionVersion = '',
  targetId = '',
  createdAt = Date.now(),
}) {
  const detail = EXTENSION_ALERT_LABELS[errorCode]
  if (!detail || !deviceId || !task) return { created: false, reason: 'unsupported' }
  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { created: false, reason: 'owner_not_found' }
  const articleKey = `extension:x:${deviceId}:${task}:${errorCode}`
  const existing = await db.prepare(
    `SELECT id FROM comment_notifications
     WHERE type = 'automation_monitor' AND recipient_user_id = ?1 AND article_key = ?2 AND created_at >= ?3
     LIMIT 1`
  ).bind(String(owner.id), articleKey, createdAt - 30 * 60 * 1000).first()
  if (existing?.id) return { created: false, reason: 'recently_notified', id: Number(existing.id) }

  const taskName = {
    'timeline-reply': '评论首页',
    'notification-reply': '评论回复',
  }[task] || task
  const excerpt = [detail, accountHandle ? `@${accountHandle}` : '', extensionVersion ? `v${extensionVersion}` : '', targetId ? `帖子 ${targetId}` : '']
    .filter(Boolean).join('；').slice(0, 160)
  const row = await db.prepare(
    `INSERT INTO comment_notifications
       (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
        actor_user_image, article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
     VALUES ('automation_monitor', ?1, 'system:extension', 'system', ?2, NULL, ?3, 0, 0, ?4, ?5)
     RETURNING id`
  ).bind(String(owner.id), `X 插件 · ${taskName}`, articleKey, excerpt, createdAt).first()
  return { created: Boolean(row?.id), id: Number(row?.id) || null, recipientUserId: owner.id }
}

/**
 * 自动化任务失败告警：写入站长消息中心（type = automation_monitor）。
 * 同一 workflow + runId 只写一条（幂等），避免失败重试时重复打扰。
 */
async function recordAutomationLastRun(db, {
  workflow,
  runId,
  taskName = '',
  status = 'failed',
  error = '',
  runUrl = '',
  createdAt = Date.now(),
}) {
  if (!db) return
  const workflowId = String(workflow || '').trim()
  if (!workflowId) return
  await db
    .prepare(
      `INSERT INTO site_settings (key, value, updated_at, updated_by)
       VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    )
    .bind(
      lastRunSettingKey(workflowId),
      JSON.stringify({
        ok: isSuccessfulAutomationStatus(status),
        at: Number(createdAt) || Date.now(),
        runId: String(runId || ''),
        runUrl: String(runUrl || '').slice(0, 500),
        error: String(error || '').slice(0, 200),
        taskName: String(taskName || '').slice(0, 80),
        status: String(status || 'failed').slice(0, 20),
      }),
      Number(createdAt) || Date.now(),
      'automation',
    )
    .run()
}

export async function createAutomationAlertNotification(db, {
  workflow,
  runId,
  taskName = '',
  status = 'failed',
  error = '',
  runUrl = '',
  createdAt = Date.now(),
}) {
  try {
    await recordAutomationLastRun(db, { workflow, runId, taskName, status, error, runUrl, createdAt })
  } catch {
    // 最近运行回写失败不阻断告警本身。
  }
  if (isSuccessfulAutomationStatus(status)) {
    return { created: false, reason: 'success_recorded' }
  }

  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { created: false, reason: 'owner_not_found' }

  const articleKey = automationAlertKey(workflow, runId)
  const existing = await db
    .prepare(
      `SELECT id FROM comment_notifications
       WHERE type = 'automation_monitor' AND recipient_user_id = ?1 AND article_key = ?2
       LIMIT 1`
    )
    .bind(String(owner.id), articleKey)
    .first()
  if (existing?.id) return { created: false, reason: 'already_created', id: Number(existing.id) }

  const excerpt = buildAutomationAlertExcerpt({ taskName, status, error, runUrl })
  const row = await db
    .prepare(
      `INSERT INTO comment_notifications
         (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
          actor_user_image, article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
       VALUES ('automation_monitor', ?1, 'system:automation', 'system', ?2, NULL, ?3, 0, 0, ?4, ?5)
       RETURNING id`
    )
    .bind(
      String(owner.id),
      String(taskName || '自动化任务').slice(0, 80),
      articleKey,
      excerpt,
      createdAt
    )
    .first()

  return { created: Boolean(row?.id), id: Number(row?.id) || null, recipientUserId: owner.id }
}

/**
 * Cloudflare Free 日额度预警：写入站长消息中心。
 * 同一 UTC 日 + 指标 + 档位只通知一次；需在额度真正耗尽前发出（默认 80% / 95%）。
 */
export async function createCloudflareUsageAlertNotification(db, alert, createdAt = Date.now()) {
  if (!db || !alert?.date || !alert?.metric || !alert?.level) return { created: false, reason: 'invalid' }
  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { created: false, reason: 'owner_not_found' }

  const articleKey = cloudflareUsageAlertKey(alert.date, alert.metric, alert.level)
  const existing = await db
    .prepare(
      `SELECT id FROM comment_notifications
       WHERE type = 'automation_monitor' AND recipient_user_id = ?1 AND article_key = ?2
       LIMIT 1`,
    )
    .bind(String(owner.id), articleKey)
    .first()
  if (existing?.id) return { created: false, reason: 'already_created', id: Number(existing.id) }

  const levelLabel = alert.level === 'exhausted' ? '已耗尽' : alert.level === 'critical' ? '接近耗尽' : '达 80%'
  const actorName = `Cloudflare 用量 · ${alert.label || alert.metric} ${levelLabel}`
  const excerpt = buildCloudflareUsageAlertExcerpt(alert)
  const row = await db
    .prepare(
      `INSERT INTO comment_notifications
         (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
          actor_user_image, article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
       VALUES ('automation_monitor', ?1, 'system:cloudflare-usage', 'system', ?2, NULL, ?3, 0, 0, ?4, ?5)
       RETURNING id`,
    )
    .bind(String(owner.id), actorName.slice(0, 80), articleKey, excerpt, createdAt)
    .first()

  return { created: Boolean(row?.id), id: Number(row?.id) || null, recipientUserId: owner.id }
}

export async function notifyCloudflareUsageAlerts(db, report) {
  if (!db || !report) return { created: 0, alerts: [] }
  const alerts = evaluateUsageAlerts(report)
  let created = 0
  const results = []
  for (const alert of alerts) {
    try {
      const result = await createCloudflareUsageAlertNotification(db, alert)
      if (result.created) created += 1
      results.push({ ...alert, ...result })
    } catch (error) {
      results.push({ ...alert, created: false, reason: String(error?.message || error).slice(0, 120) })
    }
  }
  return { created, alerts: results }
}

/**
 * X 大互动每日对账（#915）：有缺口时给站长写一条消息，同一天只写一条。
 * article_key 走 extension:x: 前缀，消息中心直接链到插件台。
 */
export async function createXReconcileNotification(db, { date, summary, createdAt = Date.now() }) {
  const day = String(date || '').trim()
  if (!db || !/^\d{4}-\d{2}-\d{2}$/u.test(day) || !summary) return { created: false, reason: 'invalid' }
  const owner = await findOwnerAccount(db)
  if (!owner?.id) return { created: false, reason: 'owner_not_found' }
  const articleKey = `extension:x:reconcile:${day}`
  const existing = await db.prepare(
    `SELECT id FROM comment_notifications
     WHERE type = 'automation_monitor' AND recipient_user_id = ?1 AND article_key = ?2
     LIMIT 1`
  ).bind(String(owner.id), articleKey).first()
  if (existing?.id) return { created: false, reason: 'already_created', id: Number(existing.id) }
  const row = await db.prepare(
    `INSERT INTO comment_notifications
       (type, recipient_user_id, actor_user_id, actor_user_provider, actor_user_name,
        actor_user_image, article_key, comment_id, reply_to_comment_id, message_excerpt, created_at)
     VALUES ('automation_monitor', ?1, 'system:extension', 'system', 'X 插件 · 每日对账', NULL, ?2, 0, 0, ?3, ?4)
     RETURNING id`
  ).bind(String(owner.id), articleKey, String(summary).slice(0, 160), createdAt).first()
  return { created: Boolean(row?.id), id: Number(row?.id) || null, recipientUserId: owner.id }
}
