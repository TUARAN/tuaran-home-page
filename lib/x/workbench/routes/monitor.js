import { getUserFromRequest } from '../../../auth/edgeSession'
import { isOwnerUser } from '../../../auth/ownerAuth'
import { readExtensionMonitor } from '../../../community/communityActions'
import { getD1 } from '../../../db/d1'
import { isWorkbenchPlatform, workbenchPlatform } from '../platforms.mjs'
import { publicMonitorPayload } from '../monitorPublic'
import { showcaseAccounts } from '../showcase'
import { handleWorkbench, workbenchPreflight } from '../workbenchHttp'

const services = { getD1, getUserFromRequest }

// 只有站长从运维台请求完整视图。首页始终展示同一批公开账号。
export function GET(request) {
  return handleWorkbench(request, services, async (db, userId, req) => {
    const url = new URL(req.url)
    const ops = url.searchParams.get('scope') === 'ops'
    const user = ops && userId ? await getUserFromRequest(req) : null
    const owner = ops && isOwnerUser(user)
    try {
      const platformParam = url.searchParams.get('platform') || 'x'
      if (!isWorkbenchPlatform(platformParam)) return { ok: false, status: 400, error: 'INVALID_PLATFORM' }
      const platform = workbenchPlatform(platformParam).monitorPlatform
      const data = await readExtensionMonitor(db, {
        platform,
        date: url.searchParams.get('date') || undefined,
        accountHandle: url.searchParams.get('account') || '',
        showcase: owner ? null : showcaseAccounts(platform),
      })
      return { ok: true, ...publicMonitorPayload(data, { owner }) }
    } catch (error) {
      if (error instanceof RangeError && error.message === 'ACCOUNT_NOT_PUBLIC') {
        return { ok: false, status: 404, error: 'ACCOUNT_NOT_PUBLIC' }
      }
      if (error instanceof RangeError && error.message === 'INVALID_DATE') {
        return { ok: false, status: 400, error: 'INVALID_DATE' }
      }
      if (/no such table/i.test(String(error?.message || error))) {
        return { ok: false, status: 503, error: 'MIGRATION_REQUIRED' }
      }
      console.error('Public plugin monitor read failed:', error)
      return { ok: false, status: 500, error: 'MONITOR_READ_FAILED' }
    }
  }, { allowAnonymousGet: true })
}

export function OPTIONS(request) {
  return workbenchPreflight(request, ['GET'])
}
