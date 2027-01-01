import { getUserFromRequest } from '../../../auth/edgeSession'
import { isOwnerUser } from '../../../auth/ownerAuth'
import { readOwnerTaskPool } from '../../../community/schedulePool'
import { getD1 } from '../../../db/d1'
import { handleWorkbench, workbenchPreflight } from '../workbenchHttp'

export function GET(request) {
  return handleWorkbench(request, { getD1, getUserFromRequest }, async (db, _id, req) => {
    if (!isOwnerUser(await getUserFromRequest(req))) return { ok: false, error: 'FORBIDDEN', status: 403 }
    return { ok: true, accounts: await readOwnerTaskPool(db) }
  })
}

export function OPTIONS(request) {
  return workbenchPreflight(request, ['GET'])
}
