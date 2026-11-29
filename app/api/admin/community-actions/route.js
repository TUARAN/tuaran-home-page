import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { BROWSER_EXTENSION_ARCHIVED } from '../../../../lib/content/managedExtensions.mjs'
import {
  presentCommunityActionCenter,
  readCommunityActionCenter,
} from '../../../../lib/community/communityActions'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function dbOrNull() {
  try {
    return getD1()
  } catch {
    return null
  }
}

function isMissingTable(error) {
  return /no such table/i.test(String(error?.message || error))
}

export async function GET(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  const db = dbOrNull()
  if (!db) return Response.json({ ok: false, error: 'DB_UNAVAILABLE' }, { status: 503 })

  try {
    const center = await readCommunityActionCenter(db)
    return Response.json({ ok: true, archived: true, migrationRequired: '', ...center })
  } catch (error) {
    if (!isMissingTable(error)) throw error
    return Response.json({
      ok: true,
      archived: true,
      migrationRequired: '请先应用数据库迁移 0109_community_actions.sql。',
      ...presentCommunityActionCenter(),
    })
  }
}

export async function POST(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  return Response.json(BROWSER_EXTENSION_ARCHIVED, { status: 410 })
}
