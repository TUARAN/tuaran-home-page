import { activityNames } from '../../../../lib/admin/readerNames.mjs'
import { isOwnerUser } from '../../../../lib/auth/ownerAuth'
import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { READER_USER_PREFIX } from '../../../../lib/automation/engagementBot'
import { displayNameForVoterKey } from '../../../../lib/site/notificationActorDisplay'

const BOT_VOTER_KEY_PATTERN = `user:${READER_USER_PREFIX}%`

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function normalizeArticleKey(value) {
  const articleKey = typeof value === 'string' ? value.trim() : ''
  if (!articleKey || articleKey.length > 180) return ''
  return articleKey
}

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response

  const articleKey = normalizeArticleKey(new URL(req.url).searchParams.get('articleKey'))
  if (!articleKey) {
    return Response.json({ error: 'INVALID_ARTICLE_KEY' }, { status: 400 })
  }

  const url = new URL(req.url)
  const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit')) || 50))
  const since = Math.max(0, Number(url.searchParams.get('since')) || 0)
  const until = Math.max(0, Number(url.searchParams.get('until')) || 0)
  const includeBots = url.searchParams.get('includeBots') === '1'

  let db
  try {
    db = getD1()
  } catch {
    return Response.json({ error: 'DB_UNAVAILABLE' }, { status: 503 })
  }

  try {
    const result = await db
      .prepare(
        `SELECT id, article_key, voter_key, user_id, created_at
         FROM article_likes
         WHERE article_key = ?1
           AND (?2 = 1 OR voter_key NOT LIKE ?3)
           AND (?4 = 0 OR created_at >= ?4)
           AND (?5 = 0 OR created_at <= ?5)
         ORDER BY created_at DESC
         LIMIT ?6`,
      )
      .bind(
        articleKey,
        includeBots ? 1 : 0,
        BOT_VOTER_KEY_PATTERN,
        since,
        until,
        limit,
      )
      .all()

    const items = (result?.results || []).map((row) => {
      const who = displayNameForVoterKey(row.voter_key)
      return {
        id: Number(row.id),
        articleKey: row.article_key || '',
        voterKey: row.voter_key || '',
        userId: row.user_id || who.userId || '',
        displayName: who.label || row.voter_key || '',
        provider: who.provider || '',
        avatarSeed: who.avatarSeed || row.voter_key || '',
        createdAt: Number(row.created_at) || 0,
      }
    })

    const names = await activityNames(db, items, isOwnerUser)
    items.forEach((item, i) => {
      if (names[i].name) item.displayName = names[i].name
    })

    const totalRow = await db
      .prepare(
        `SELECT COUNT(*) AS count FROM article_likes
         WHERE article_key = ?1
           AND (?2 = 1 OR voter_key NOT LIKE ?3)
           AND (?4 = 0 OR created_at >= ?4)
           AND (?5 = 0 OR created_at <= ?5)`,
      )
      .bind(articleKey, includeBots ? 1 : 0, BOT_VOTER_KEY_PATTERN, since, until)
      .first()

    return Response.json({
      status: 'ok',
      articleKey,
      total: Math.max(0, Number(totalRow?.count) || 0),
      window: { since: since || null, until: until || null, excludeBots: !includeBots },
      items,
    })
  } catch (error) {
    return Response.json(
      { error: 'ARTICLE_LIKES_LIST_FAILED', detail: String(error?.message || error) },
      { status: 500 },
    )
  }
}