import { writeQuota } from '../../../../lib/admin/taskPool/onlineQuota.mjs'
import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { handlePool } from '../../../../lib/admin/taskPool/store.mjs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export function GET(request) {
  return handlePool(request, { getOwnerOrReject, getD1 })
}

export const POST = GET

export function PUT(request) {
  return writeQuota(request, getD1)
}
