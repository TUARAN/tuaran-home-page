import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { BROWSER_EXTENSION_ARCHIVED } from '../../../../lib/content/managedExtensions.mjs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

async function archived(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  return Response.json(BROWSER_EXTENSION_ARCHIVED, { status: 410, headers: { 'Cache-Control': 'private, no-store' } })
}

export const GET = archived
export const POST = archived
export const PUT = archived