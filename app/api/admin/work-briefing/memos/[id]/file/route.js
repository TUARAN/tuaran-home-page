import { getOwnerOrReject } from '../../../../../../../lib/admin/adminAuth'
import { getPrivateDocumentsR2 } from '../../../../../../../lib/db/r2'
import { isMemoId, readMemoFile } from '../../../../../../../lib/admin/workBriefingMemos'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const PRIVATE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

function safeName(value) {
  return String(value || 'memo.xlsx').replace(/[\\/\r\n"]/g, '_').slice(0, 180)
}

export async function GET(req, { params }) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isMemoId(id)) return Response.json({ error: 'NOT_FOUND' }, { status: 404, headers: PRIVATE })
  let bucket
  try {
    bucket = getPrivateDocumentsR2()
  } catch {
    return Response.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503, headers: PRIVATE })
  }
  try {
    const file = await readMemoFile(bucket, id)
    if (!file) return Response.json({ error: 'NOT_FOUND' }, { status: 404, headers: PRIVATE })
    const fileName = safeName(file.fileName)
    return new Response(file.body, {
      headers: {
        ...PRIVATE,
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Length': String(file.size || ''),
        'Content-Disposition': `attachment; filename="${fileName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      },
    })
  } catch {
    return Response.json({ error: 'MEMO_READ_FAILED' }, { status: 500, headers: PRIVATE })
  }
}
