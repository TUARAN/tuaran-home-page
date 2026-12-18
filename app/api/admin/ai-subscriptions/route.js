import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { handleLedger } from '../../../../lib/admin/aiSubscriptionStore'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export function GET(request) {
  return handleLedger(request, { getOwnerOrReject, getD1 })
}

export const POST = GET
