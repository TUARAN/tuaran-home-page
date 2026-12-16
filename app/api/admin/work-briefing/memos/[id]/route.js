import { getOwnerOrReject } from '../../../../../../lib/admin/adminAuth'
import { getPrivateDocumentsR2 } from '../../../../../../lib/db/r2'
import { isMemoId, readMemoPreview } from '../../../../../../lib/admin/workBriefingMemos'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const PRIVATE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: PRIVATE })
}

export async function GET(req, { params }) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isMemoId(id)) return json({ error: 'NOT_FOUND' }, 404)
  let bucket
  try {
    bucket = getPrivateDocumentsR2()
  } catch {
    return json({ error: 'STORAGE_UNAVAILABLE' }, 503)
  }
  try {
    const preview = await readMemoPreview(bucket, id)
    if (!preview) return json({ error: 'NOT_FOUND' }, 404)
    return json(preview)
  } catch {
    return json({ error: 'MEMO_READ_FAILED' }, 500)
  }
}
