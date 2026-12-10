import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { attachPublicUrls, findR2Bucket, listR2Objects, snapshotR2 } from '../../../../lib/admin/r2Buckets'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const PRIVATE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: PRIVATE })
}

function runtimeEnv() {
  return getOptionalRequestContext()?.env || {}
}

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const env = runtimeEnv()
  const url = new URL(req.url)
  const binding = url.searchParams.get('binding')
  if (!binding) return json(snapshotR2(env))

  const entry = findR2Bucket(binding)
  if (!entry) return json({ error: 'BUCKET_NOT_FOUND' }, 404)
  const bucket = env[entry.binding]
  if (typeof bucket?.list !== 'function') return json({ error: 'BUCKET_UNBOUND', binding }, 503)
  try {
    const page = await listR2Objects(bucket, {
      prefix: url.searchParams.get('prefix') || '',
      cursor: url.searchParams.get('cursor') || '',
    })
    return json({
      binding,
      bucket: entry.bucket,
      access: entry.access,
      truncated: page.truncated,
      cursor: page.cursor,
      objects: attachPublicUrls(entry, snapshotR2(env).publicBase, page.objects),
    })
  } catch (error) {
    const name = error?.message
    const status = name === 'R2_PREFIX' || name === 'R2_CURSOR' ? 400 : 500
    return json({ error: name || 'R2_LIST_FAILED' }, status)
  }
}
