import { loadContentKeyMeta, resolveContentKeyLite } from '../../../lib/content/contentKeyLite'
import { getD1 } from '../../../lib/db/d1'
import { getUserFromRequest } from '../../../lib/auth/edgeSession'
import { resolveActorDisplay } from '../../../lib/site/notificationActorDisplay'
import { presentPaidOrderExcerpt } from '../../../lib/site/siteNotificationsCore'
import { payOrderNoFromArticleKey, presentNotification } from '../../../lib/site/siteNotificationsDisplay'
import { notificationOpenHref } from '../../../lib/site/notificationNavigation'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function resolveNotificationContent(row, metaMap) {
  const type = row.type || 'comment_reply'
  if (type === 'weekly_summary' || type === 'automation_monitor' || type === 'rss_update' || type === 'paid_order') {
    return { title: '', href: '' }
  }
  return resolveContentKeyLite(row.article_key, metaMap)
}

async function loadPaidOrderDisplay(db, rows) {
  const orderNos = [...new Set(
    (rows || [])
      .filter((row) => row?.type === 'paid_order')
      .map((row) => payOrderNoFromArticleKey(row.article_key))
      .filter(Boolean),
  )].slice(0, 100)
  if (!db || orderNos.length === 0) return new Map()

  try {
    const orderPlaceholders = orderNos.map((_, index) => `?${index + 1}`).join(', ')
    const ordersResult = await db
      .prepare(
        `SELECT out_trade_no, user_id, resource_key, amount_fen
         FROM paid_orders
         WHERE out_trade_no IN (${orderPlaceholders})`,
      )
      .bind(...orderNos)
      .all()
    const orders = ordersResult?.results || []
    const userIds = [...new Set(
      orders.map((order) => String(order.user_id || '').trim()).filter((id) => id && !id.startsWith('guest:')),
    )]
    const names = new Map()
    if (userIds.length > 0) {
      const userPlaceholders = userIds.map((_, index) => `?${index + 1}`).join(', ')
      const usersResult = await db
        .prepare(
          `SELECT platform_id, id, name
           FROM site_users
           WHERE platform_id IN (${userPlaceholders}) OR id IN (${userPlaceholders})`,
        )
        .bind(...userIds, ...userIds)
        .all()
      for (const user of usersResult?.results || []) {
        const name = String(user.name || '').trim()
        if (user.platform_id) names.set(String(user.platform_id), name)
        if (user.id) names.set(String(user.id), name)
      }
    }
    return new Map(orders.map((order) => {
      const userId = String(order.user_id || '')
      return [String(order.out_trade_no), {
        userId,
        resourceKey: String(order.resource_key || ''),
        amountFen: Number(order.amount_fen || 0),
        buyerName: names.get(userId) || '',
      }]
    }))
  } catch {
    return new Map()
  }
}

function withPaidOrderExcerpt(row, payOrders) {
  if (row?.type !== 'paid_order') return row
  const order = payOrders.get(payOrderNoFromArticleKey(row.article_key))
  return {
    ...row,
    message_excerpt: presentPaidOrderExcerpt(row.article_key, row.message_excerpt, order),
  }
}

function mapNotification(row, metaMap) {
  const actor = resolveActorDisplay({
    actorUserId: row.actor_user_id || '',
    actorUserProvider: row.actor_user_provider || '',
    actorUserName: row.actor_user_name || '',
    actorUserImage: row.actor_user_image || '',
  })
  const presented = presentNotification(
    { ...row, actor_user_name: actor.actorUserName },
    resolveNotificationContent(row, metaMap),
  )
  return {
    id: Number(row.id),
    type: presented.type,
    category: presented.category,
    typeLabel: presented.typeLabel,
    title: presented.title,
    actorUserId: actor.actorUserId,
    actorUserProvider: actor.actorUserProvider,
    actorUserName: actor.actorUserName,
    actorUserImage: actor.actorUserImage,
    avatarSeed: actor.avatarSeed,
    articleKey: row.article_key || '',
    articleTitle: presented.articleTitle,
    href: notificationOpenHref(presented.href, row.id),
    destinationLabel: presented.destinationLabel,
    commentId: Number(row.comment_id) || null,
    replyToCommentId: Number(row.reply_to_comment_id) || null,
    messageExcerpt: presented.messageExcerpt,
    readAt: Number(row.read_at) || null,
    createdAt: Number(row.created_at) || 0,
  }
}

export async function GET(req) {
  const user = await getUserFromRequest(req)
  if (!user?.id) return Response.json({ items: [], unread: 0, status: 'anonymous' })

  const url = new URL(req.url)
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20))
  const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0)
  const type = String(url.searchParams.get('type') || '')
  const articleKey = String(url.searchParams.get('articleKey') || '').trim()
  const notificationId = Number(url.searchParams.get('id'))
  const unreadOnly = url.searchParams.get('unreadOnly') === '1'
  let where = 'recipient_user_id = ?'
  const whereParams = [String(user.id)]
  if (url.searchParams.has('id')) {
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return Response.json({ error: 'INVALID_ID' }, { status: 400 })
    }
    where += ' AND id = ?'
    whereParams.push(notificationId)
  }
  if (articleKey) {
    if (articleKey.length > 180) return Response.json({ error: 'INVALID_ARTICLE_KEY' }, { status: 400 })
    where += ' AND article_key = ?'
    whereParams.push(articleKey)
  }
  if (type === 'automation') {
    where += " AND type = 'automation_monitor'"
  } else if (type === 'rss') {
    where += " AND type = 'rss_update'"
  } else if (type === 'interaction') {
    where += " AND type != 'automation_monitor' AND type != 'rss_update'"
  }
  if (unreadOnly) where += ' AND read_at IS NULL'

  let db
  try {
    db = getD1()
  } catch {
    return Response.json({ items: [], unread: 0, status: 'unavailable' })
  }

  try {
    const [itemsResult, summary] = await Promise.all([
      db
        .prepare(
          `SELECT id, type, actor_user_id, actor_user_provider, actor_user_name, actor_user_image,
                  article_key, comment_id, reply_to_comment_id, message_excerpt, read_at, created_at
           FROM comment_notifications
           WHERE ${where}
           ORDER BY created_at DESC
           LIMIT ? OFFSET ?`
        )
        .bind(...whereParams, limit, offset)
        .all(),
      db
        .prepare(
          `SELECT COUNT(*) AS total,
                  COALESCE(SUM(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END), 0) AS unread
           FROM comment_notifications
           WHERE ${where}`
        )
        .bind(...whereParams)
        .first(),
    ])
    const rows = itemsResult?.results || []
    const [metaMap, payOrders] = await Promise.all([
      loadContentKeyMeta(db, rows.map((row) => row.article_key)),
      loadPaidOrderDisplay(db, rows),
    ])

    return Response.json({
      status: 'ok',
      unread: Number(summary?.unread) || 0,
      total: Number(summary?.total) || 0,
      items: rows.map((row) => mapNotification(withPaidOrderExcerpt(row, payOrders), metaMap)),
    })
  } catch {
    return Response.json({ items: [], unread: 0, total: 0, status: 'error' }, { status: 500 })
  }
}

export async function PATCH(req) {
  const user = await getUserFromRequest(req)
  if (!user?.id) return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 })

  let body = {}
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'INVALID_JSON' }, { status: 400 })
  }

  let db
  try {
    db = getD1()
  } catch {
    return Response.json({ error: 'DB_UNAVAILABLE' }, { status: 503 })
  }

  const now = Date.now()
  try {
    if (body?.all) {
      const rssOnly = body?.category === 'rss'
      const interactionOnly = body?.category === 'interaction'
      const result = await db
        .prepare(
          `UPDATE comment_notifications
           SET read_at = ?1
           WHERE recipient_user_id = ?2 AND read_at IS NULL
             ${interactionOnly ? "AND type != 'automation_monitor' AND type != 'rss_update'" : ''}
             ${rssOnly ? "AND type = 'rss_update'" : ''}`
        )
        .bind(now, String(user.id))
        .run()
      return Response.json({ ok: true, changed: result?.meta?.changes || 0 })
    }

    if (body?.rssFeedId !== undefined) {
      const feedId = String(body.rssFeedId || '').trim()
      if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(feedId)) {
        return Response.json({ error: 'INVALID_RSS_FEED_ID' }, { status: 400 })
      }
      const result = await db
        .prepare(
          `UPDATE comment_notifications
           SET read_at = ?1
           WHERE recipient_user_id = ?2
             AND type = 'rss_update'
             AND read_at IS NULL
             AND substr(article_key, 1, length(?3)) = ?3`
        )
        .bind(now, String(user.id), `rss:${feedId}:`)
        .run()
      return Response.json({ ok: true, changed: result?.meta?.changes || 0 })
    }

    if (Array.isArray(body?.ids)) {
      const ids = [...new Set(body.ids.map(Number))]
      if (!ids.length || ids.length > 100 || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
        return Response.json({ error: 'INVALID_IDS' }, { status: 400 })
      }
      const placeholders = ids.map(() => '?').join(', ')
      const result = await db.prepare(
        `UPDATE comment_notifications SET read_at = ?
         WHERE recipient_user_id = ? AND read_at IS NULL AND id IN (${placeholders})`
      ).bind(now, String(user.id), ...ids).run()
      return Response.json({ ok: true, changed: result?.meta?.changes || 0 })
    }

    const id = Number(body?.id)
    if (!Number.isInteger(id) || id <= 0) {
      return Response.json({ error: 'INVALID_ID' }, { status: 400 })
    }
    const result = await db
      .prepare(
        `UPDATE comment_notifications
         SET read_at = ?1
         WHERE id = ?2 AND recipient_user_id = ?3 AND read_at IS NULL`
      )
      .bind(now, id, String(user.id))
      .run()
    return Response.json({ ok: true, changed: result?.meta?.changes || 0 })
  } catch {
    return Response.json({ error: 'INTERNAL_SERVER_ERROR' }, { status: 500 })
  }
}
