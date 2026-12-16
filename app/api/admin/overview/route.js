import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { readThroughEdgeCache } from '../../../../lib/db/edgeCache.mjs'
import { loadAdminBadges } from '../../../../lib/admin/badgeCounts.mjs'
import { listSiteUsers } from '../../../../lib/auth/userDirectory'
import { getD1QuickStatus } from '../../../../lib/admin/dbAdmin'
import { RESEARCH_STYLE_TEMPLATES } from '../../../../lib/research/researchStyleTemplates'
import { loadOverviewTodayRankings } from '../../../../lib/admin/overviewTodayRankings.mjs'
import { countLoginsToday } from '../../../../lib/admin/overviewLoginCounts.mjs'
import { summarizePaidOrders } from '../../../../lib/pay/summary.mjs'
import { shanghaiDayStartMs } from '../../../../lib/site/analyticsSources.mjs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

/**
 * Dashboard 总览聚合：用户数 / PV / UV / 支付汇总 / D1 状态 / 最近活动。
 * 复用各业务模块的取数函数，不另起一套查询。Ops 健康仍由
 * /api/admin/ops-console 单独提供（dashboard 并行取）。
 *
 * `?fields=badges` 是侧栏计数专用分支：AdminShell 每次进后台页面都会请求，
 * 只用到用户数。走这个分支时不再执行 research_pv_hits 的三条聚合
 * （表约 1.5 万行，每次切页面白扫一遍），只做一次 site_users 的 COUNT。
 */

function activeStyleSummary() {
  const active = [...RESEARCH_STYLE_TEMPLATES].find((t) => t.status === 'active')
  return active ? { id: active.id, label: active.label, date: active.date } : null
}

const BADGES_TTL_SECONDS = 60

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response

  const wantBadgesOnly = new URL(req.url).searchParams.get('fields') === 'badges'
  const style = activeStyleSummary()

  let db = null
  try {
    db = getD1()
  } catch {
    return Response.json({
      status: 'unavailable',
      generatedAt: Date.now(),
      badges: {},
      users: { count: null, loginsToday: null, registrationsToday: null },
      pv: { total: null, today: null },
      uv: { total: null, today: null },
      db: { status: 'unavailable', tables: null, name: null },
      recent: { users: [], style },
      today: { topContent: [], topReaders: [], topLoggedInReaders: [], audience: { breakdown: [] } },
      pay: null,
    })
  }

  if (wantBadgesOnly) {
    try {
      const payload = await readThroughEdgeCache('admin:overview:badges', BADGES_TTL_SECONDS, async () => ({
        status: 'ok',
        generatedAt: Date.now(),
        badges: await loadAdminBadges(db),
      }))
      return Response.json(payload)
    } catch (error) {
      return Response.json(
        {
          status: 'error',
          generatedAt: Date.now(),
          error: 'OVERVIEW_BADGES_FAILED',
          detail: String(error?.message || error),
        },
        { status: 500 }
      )
    }
  }

  try {
    const payload = await readThroughEdgeCache(
      `admin:overview:${shanghaiDayStartMs()}`,
      60,
      async () => {
        const todayStart = shanghaiDayStartMs()
        const [users, dbSnap, pvTotalRow, pvTodayRow, uvRow, pay, activeLoginRows] = await Promise.all([
          listSiteUsers(db).catch(() => []),
          getD1QuickStatus(db).catch(() => ({ status: 'error', tableCount: null })),
          db.prepare("SELECT COUNT(*) AS total FROM research_pv_hits WHERE quality = 'qualified'").first().catch(() => null),
          db
            .prepare("SELECT COUNT(*) AS today FROM research_pv_hits WHERE quality = 'qualified' AND created_at >= ?1")
            .bind(todayStart)
            .first()
            .catch(() => null),
          db
            .prepare(
              `SELECT
                 COUNT(DISTINCT CASE WHEN user_id <> '' THEN user_id ELSE visitor_hash END) AS total,
                 COUNT(DISTINCT CASE
                   WHEN created_at >= ?1
                   THEN CASE WHEN user_id <> '' THEN user_id ELSE visitor_hash END
                 END) AS today
               FROM research_pv_hits WHERE quality = 'qualified'`
            )
            .bind(todayStart)
            .first()
            .catch(() => null),
          summarizePaidOrders(db, todayStart).catch(() => null),
          db
            .prepare(
              `SELECT DISTINCT user_id AS id
               FROM research_pv_hits
               WHERE quality = 'qualified'
                 AND created_at >= ?1
                 AND visitor_type = 'user'
                 AND user_id <> ''`
            )
            .bind(todayStart)
            .all()
            .catch(() => ({ results: [] })),
        ])

        // 今日登录：今天完成登录的账号，加上今天以登录身份产生有效阅读的账号。同一个人只计一次。
        // 会话最长 7 天，last_seen_at 只在登录握手时更新，只看目录会漏掉仍在登录态里阅读的人。
        const loginsToday = countLoginsToday(
          users,
          (activeLoginRows?.results || []).map((row) => row.id),
          todayStart,
        )
        const registrationsToday = users.reduce(
          (sum, user) => sum + (Number(user.firstSeenAt) >= todayStart ? 1 : 0),
          0,
        )
        const recentUsers = users.slice(0, 5).map((u) => ({
          id: u.id,
          name: u.name || u.login || u.id,
          image: u.image || null,
          provider: u.provider || '',
          role: u.role,
          lastSeenAt: u.lastSeenAt,
        }))

        const todayRankings = await loadOverviewTodayRankings(db, todayStart)

        return {
          status: 'ok',
          generatedAt: Date.now(),
          badges: { users: users.length },
          users: { count: users.length, loginsToday, registrationsToday },
          pv: {
            total: Math.max(0, Number(pvTotalRow?.total) || 0),
            today: Math.max(0, Number(pvTodayRow?.today) || 0),
          },
          uv: {
            total: Math.max(0, Number(uvRow?.total) || 0),
            today: Math.max(0, Number(uvRow?.today) || 0),
          },
          db: {
            status: dbSnap?.status || 'unknown',
            tables: dbSnap?.tableCount ?? null,
            name: null,
          },
          recent: { users: recentUsers, style },
          today: todayRankings,
          pay: pay
            ? {
                total: pay.total,
                paid: pay.paid,
                pending: pay.pending,
                abnormal: pay.abnormal,
                revenueFen: pay.revenueFen,
                todayPaid: pay.todayPaid,
                todayRevenueFen: pay.todayRevenueFen,
              }
            : null,
        }
      },
    )
    return Response.json(payload)
  } catch (error) {
    return Response.json(
      {
        status: 'error',
        generatedAt: Date.now(),
        error: 'OVERVIEW_FAILED',
        detail: String(error?.message || error),
      },
      { status: 500 }
    )
  }
}
