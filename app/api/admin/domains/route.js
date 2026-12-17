import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { handleDomainManagement } from '../../../../lib/site/domainAssetManagement'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export function GET(request) {
  return handleDomainManagement(request, { getOwnerOrReject, getD1 })
}

export function POST(request) {
  return handleDomainManagement(request, { getOwnerOrReject, getD1 })
}
