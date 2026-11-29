import { getOwnerOrReject } from '../../../../../lib/admin/adminAuth'
import { BROWSER_EXTENSION_ARCHIVED } from '../../../../../lib/content/managedExtensions.mjs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function noStore(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  return noStore(BROWSER_EXTENSION_ARCHIVED, 410)
}

export async function POST(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  return noStore(BROWSER_EXTENSION_ARCHIVED, 410)
}