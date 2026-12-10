import { toPublicSharePayload } from '../../../../lib/content/shareDocument'
import { bumpViewCount, getSharedNote } from '../../../../lib/content/sharedNotes'
import { isAdminLocalPreviewEnabled } from '../../../../lib/admin/adminLocalPreview'
import { getUserFromRequest } from '../../../../lib/auth/edgeSession'
import { isOwnerUser } from '../../../../lib/auth/ownerAuth'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

async function isOwnerRequest(req) {
  if (isAdminLocalPreviewEnabled()) return true
  const user = await getUserFromRequest(req)
  return isOwnerUser(user)
}

/**
 * 公共接口。没设密码时直接返回正文；设了密码时只返回密文信封。
 * owner 打开同一链接时直接带出明文。
 */
export async function GET(req, context) {
  const { slug } = await context.params
  const owner = await isOwnerRequest(req)
  const note = await getSharedNote(slug, { includeContent: true })
  if (!note) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
  if (note.expired) return Response.json({ error: 'EXPIRED' }, { status: 410 })

  const payload = toPublicSharePayload(note, { owner })
  if (payload.protected && !payload.envelope) {
    return Response.json({ error: 'CORRUPTED_ENVELOPE' }, { status: 500 })
  }

  await bumpViewCount(slug)
  return Response.json(payload)
}
