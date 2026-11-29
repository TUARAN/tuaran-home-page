import { getOwnerOrReject } from '../../../../../lib/admin/adminAuth'
import { BROWSER_EXTENSION_ARCHIVED } from '../../../../../lib/content/managedExtensions.mjs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  return reply(BROWSER_EXTENSION_ARCHIVED, 410)
}