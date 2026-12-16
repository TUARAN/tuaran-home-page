import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { listIndexNowRuns } from '../../../../lib/seo/indexNowStore'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

/**
 * 后台 SEO 页读取 IndexNow 运行记录。
 * 页面本身保持静态，D1 只在这条 Edge 路由里读，避免 getOptionalRequestContext 在构建期抛错。
 */
export async function GET(request) {
  const guard = await getOwnerOrReject(request)
  if (!guard.ok) return guard.response
  try {
    const data = await listIndexNowRuns(getD1(), 15)
    return Response.json({ ok: true, ...data })
  } catch (error) {
    const detail = String(error?.message || error).slice(0, 300)
    const missingTable = /no such table/i.test(detail)
    return Response.json({
      ok: false,
      error: missingTable ? 'INDEXNOW_TABLE_MISSING' : 'INDEXNOW_RUNS_READ_FAILED',
      detail,
    }, { status: missingTable ? 503 : 500 })
  }
}
