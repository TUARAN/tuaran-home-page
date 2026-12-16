import { isAdminLocalPreviewEnabled } from '../../../../../lib/admin/adminLocalPreview'
import { getUserFromRequest } from '../../../../../lib/auth/edgeSession'
import { isOwnerUser } from '../../../../../lib/auth/ownerAuth'
import { isPublicShareEnvelope, parseStoredShare, shareKeyMatches } from '../../../../../lib/content/shareDocument'
import { getSharedNote } from '../../../../../lib/content/sharedNotes'
import { getD1 } from '../../../../../lib/db/d1'
import { getPrivateDocumentsR2 } from '../../../../../lib/db/r2'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function isOwnerRequest(req) {
  if (isAdminLocalPreviewEnabled()) return true
  const user = await getUserFromRequest(req)
  return isOwnerUser(user)
}

export async function GET(req, context) {
  const { slug } = await context.params
  const note = await getSharedNote(slug, { includeContent: true })
  if (!note) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  if (note.expired) return Response.json({ error: 'EXPIRED' }, { status: 410 })

  const parsed = parseStoredShare(note.content || '')
  if (parsed.sourceType !== 'pdf' || !FILE_ID.test(parsed.sourceId)) {
    return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  }

  const owner = await isOwnerRequest(req)
  const isPublic = isPublicShareEnvelope(note.envelope)
  if (!owner && !isPublic) {
    const key = req.headers.get('x-share-key') || ''
    if (!(await shareKeyMatches(key, parsed.fileKeyHash))) {
      return Response.json({ error: 'FORBIDDEN' }, { status: 403 })
    }
  }

  let db
  let bucket
  try {
    db = getD1()
    bucket = getPrivateDocumentsR2()
  } catch {
    return Response.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503 })
  }
  const row = await db
    .prepare('SELECT object_key, file_name FROM private_document_files WHERE id = ?')
    .bind(parsed.sourceId)
    .first()
  if (!row) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  const object = await bucket.get(row.object_key)
  if (!object) return Response.json({ error: 'OBJECT_NOT_FOUND' }, { status: 404 })

  const fallbackName = String(row.file_name || 'document.pdf').replace(/["\\\r\n]/g, '_')
  return new Response(object.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(object.size),
      'Content-Disposition': `inline; filename="${fallbackName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fallbackName)}`,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  })
}
