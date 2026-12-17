import { getD1 } from '../../../../lib/db/d1'
import { getUserFromRequest } from '../../../../lib/auth/edgeSession'
import { GUEST_USER_PREFIX, getOrIssueGuest } from '../../../../lib/auth/guestSession'
import { awardGuestSeed, isUnlocked, unlockResource } from '../../../../lib/ledger/points'
import { getR2, getPrivateDocumentsR2, publicUrlFor } from '../../../../lib/db/r2'
import { getResourceDelivery, requiresPrivateStorage } from '../../../../lib/content/resourceCatalog'
import { recordResourceEvent } from '../../../../lib/content/resourceEvents'
import { getUserRole } from '../../../../lib/auth/userDirectory'
import { readPrivateExtensionPackage } from '../../../../lib/content/privateExtensionPackage.mjs'
import { authorizeDownloadInvite, markPersonInviteDownloaded } from '../../../../lib/content/xReplyPersonInvite.mjs'
import { communitySecretLocalJson, injectZipStoredFile } from '../../../../lib/content/zipStoredAppend.mjs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'
import { BROWSER_EXTENSION_ARCHIVED, isManagedExtensionResource, privateExtensionReleaseForKey } from '../../../../lib/content/managedExtensions.mjs'

function jsonError(error, status, setCookie = null, details = {}) {
  const headers = setCookie ? { 'Set-Cookie': setCookie } : {}
  if (status === 405) headers.Allow = 'POST'
  return Response.json({ error, ...details }, { status, headers })
}

function attachmentHeader(fileName) {
  const safe = String(fileName || 'download').replace(/[\\/\r\n"]/g, '_')
  return `attachment; filename*=UTF-8''${encodeURIComponent(safe)}`
}

function isSameOriginRequest(req) {
  const requestOrigin = new URL(req.url).origin
  const origin = req.headers.get('origin')
  if (origin) return origin === requestOrigin
  const referer = req.headers.get('referer')
  if (referer) {
    try {
      return new URL(referer).origin === requestOrigin
    } catch {
      return false
    }
  }
  const secFetchSite = String(req.headers.get('sec-fetch-site') || '').toLowerCase()
  return secFetchSite === 'same-origin'
}

function rangeOptionsFor(req) {
  if (req.method !== 'GET') return undefined
  return req.headers.get('range') ? { range: req.headers } : undefined
}

function privateObjectResponse(req, object, fileName, setCookie) {
  const headers = new Headers({
    'Content-Type': object.httpMetadata?.contentType || 'application/octet-stream',
    'Content-Disposition': attachmentHeader(fileName),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  })
  if (object.httpEtag) headers.set('ETag', object.httpEtag)
  const requestedRange = req.headers.get('range')
  const range = object.range
  if (requestedRange && range && Number.isFinite(range.offset) && Number.isFinite(range.length)) {
    const end = range.offset + range.length - 1
    headers.set('Content-Range', `bytes ${range.offset}-${end}/${object.size}`)
    headers.set('Content-Length', String(range.length))
    if (setCookie) headers.set('Set-Cookie', setCookie)
    return new Response(object.body, { status: 206, headers })
  }
  if (object.size != null) headers.set('Content-Length', String(object.size))
  if (setCookie) headers.set('Set-Cookie', setCookie)
  return new Response(object.body, { status: 200, headers })
}

async function actorFor(req) {
  const user = await getUserFromRequest(req)
  if (user?.id) {
    const userId = String(user.id)
    if ((await getUserRole(userId)) === 'blocked') return { error: 'USER_BLOCKED', status: 403 }
    return { userId, setCookie: null }
  }
  const guest = await getOrIssueGuest(req)
  if (!guest) return { error: 'GUEST_UNAVAILABLE', status: 400 }
  return { userId: `${GUEST_USER_PREFIX}${guest.gid}`, setCookie: guest.setCookie }
}

async function deliver(req, options = {}) {
  const invite = String(options.invite || '').trim()
  try {
    const url = new URL(req.url)
    const resourceKey = String(url.searchParams.get('resourceKey') || '').trim()
    const fileKey = String(url.searchParams.get('file') || '').trim()
    const wallpaperId = String(url.searchParams.get('wallpaperId') || '').trim()
    const delivery = getResourceDelivery(resourceKey, fileKey || wallpaperId)
    if (!delivery) return jsonError('DELIVERY_NOT_FOUND', 404)
    const locked = isManagedExtensionResource(resourceKey)
    if (locked && fileKey === 'extension-zip') {
      return jsonError(BROWSER_EXTENSION_ARCHIVED.error, 410, null, { message: BROWSER_EXTENSION_ARCHIVED.message })
    }
    if (locked && !invite) return jsonError('PASSWORD_REQUIRED', 403)

    const db = getD1()
    const actor = await actorFor(req)
    if (actor.error) return jsonError(actor.error, actor.status)

    if (actor.userId.startsWith(GUEST_USER_PREFIX)) {
      await awardGuestSeed(db, actor.userId)
    }

    // 付费工具包只允许 POST + 同源校验时结算；GET 只服务已解锁用户，避免跨站扣燃币。
    const isPaidTool = delivery.kind === 'tool' && delivery.access !== 'free'
    if (isPaidTool) {
      if (req.method === 'POST') {
        const result = await unlockResource(db, actor.userId, resourceKey)
        if (!result.ok) {
          return jsonError(result.error || 'UNLOCK_FAILED', result.status || 400, actor.setCookie, {
            cost: Number(result.cost || 0),
            balance: Number(result.balance || 0),
            need: Number(result.need || 0),
          })
        }
      } else if (!(await isUnlocked(db, actor.userId, resourceKey))) {
        return jsonError('POST_REQUIRED', 405, actor.setCookie, {
          message: '领取付费资源请通过资源页按钮提交下载请求。',
        })
      }
    }

    if (delivery.delivery === 'external') {
      await recordResourceEvent(db, {
        userId: actor.userId,
        resourceKey,
        eventType: 'external_open',
      })
      const headers = new Headers({ Location: delivery.externalUrl, 'Cache-Control': 'no-store' })
      if (actor.setCookie) headers.set('Set-Cookie', actor.setCookie)
      return new Response(null, { status: 302, headers })
    }

    let objectKey = delivery.objectKey
    let fileName = delivery.fileName
    let itemKey = delivery.fileKey
    if (delivery.dynamicFile === 'wallpaper') {
      if (!wallpaperId) return jsonError('WALLPAPER_REQUIRED', 400, actor.setCookie)
      const wallpaper = await db
        .prepare('SELECT id, object_key, file_name FROM wallpapers WHERE id = ?1 AND published = 1')
        .bind(wallpaperId)
        .first()
      if (!wallpaper) return jsonError('WALLPAPER_NOT_FOUND', 404, actor.setCookie)
      objectKey = wallpaper.object_key
      fileName = wallpaper.file_name || `${wallpaper.id}.jpg`
      itemKey = wallpaper.id
      await db.prepare('UPDATE wallpapers SET downloads = downloads + 1 WHERE id = ?1').bind(wallpaper.id).run()
    }

    const privateStorage = locked || requiresPrivateStorage(delivery)
    let object = null
    let embedded = null
    if (locked) {
      embedded = await readPrivateExtensionPackage(getPrivateDocumentsR2(), objectKey, privateExtensionReleaseForKey(objectKey))
    } else if (privateStorage) {
      try {
        object = await getPrivateDocumentsR2().get(objectKey, rangeOptionsFor(req))
      } catch (error) {
        if (String(error?.message || error).includes('10039')) {
          return jsonError('RANGE_NOT_SATISFIABLE', 416, actor.setCookie)
        }
        throw error
      }
    } else {
      object = await getR2().get(objectKey)
      if (!object) {
        embedded = await readPrivateExtensionPackage(getPrivateDocumentsR2(), objectKey, privateExtensionReleaseForKey(objectKey))
      }
    }
    if (!object && !embedded) return jsonError('FILE_NOT_FOUND', 404, actor.setCookie)
    await recordResourceEvent(db, {
      userId: actor.userId,
      resourceKey,
      eventType: 'download',
      itemKey,
    })

    if (locked && options.personInviteId) {
      await markPersonInviteDownloaded(db, options.personInviteId).catch(() => {})
    }

    if (privateStorage && object) {
      return privateObjectResponse(req, object, fileName, actor.setCookie)
    }

    let body = embedded?.bytes || object.body
    let size = embedded?.size ?? object?.size
    if (locked && invite && embedded?.bytes) {
      body = injectZipStoredFile(embedded.bytes, 'community-secret.local', communitySecretLocalJson(invite))
      size = body.byteLength
    }

    // 公开 MEDIA 桶只保留免费资源；免费对象仍可跳转到 R2 让浏览器完整下载。
    if (!embedded && object) {
      const publicUrl = publicUrlFor(objectKey)
      if (publicUrl) {
        const headers = new Headers({
          Location: publicUrl,
          'Cache-Control': 'private, no-store',
        })
        if (actor.setCookie) headers.set('Set-Cookie', actor.setCookie)
        return new Response(null, { status: 302, headers })
      }
    }

    const headers = new Headers({
      'Content-Type': embedded?.contentType || object?.httpMetadata?.contentType || 'application/octet-stream',
      'Content-Disposition': attachmentHeader(fileName),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    if (size != null) headers.set('Content-Length', String(size))
    if (actor.setCookie) headers.set('Set-Cookie', actor.setCookie)
    return new Response(body, { headers })
  } catch (error) {
    return Response.json({ error: 'DELIVERY_FAILED', detail: String(error?.message || error) }, { status: 500 })
  }
}

export async function GET(req) {
  return deliver(req)
}

export async function POST(req) {
  if (!isSameOriginRequest(req)) return jsonError('INVALID_ORIGIN', 403)
  const url = new URL(req.url)
  const resourceKey = String(url.searchParams.get('resourceKey') || '').trim()
  const fileKey = String(url.searchParams.get('file') || '').trim()
  if (isManagedExtensionResource(resourceKey) && fileKey === 'extension-zip') {
    if (Number(req.headers.get('content-length') || 0) > 512) return jsonError('INVALID_PASSWORD', 400)
    let payload
    try {
      payload = await req.json()
    } catch {
      return jsonError('INVALID_PASSWORD', 400)
    }
    const invite = String(payload?.password || payload?.invite || '').trim()
    let auth
    try {
      auth = await authorizeDownloadInvite(getD1(), invite)
    } catch (error) {
      if (/no such table/i.test(String(error?.message || error))) {
        return jsonError('PASSWORD_STORE_UNAVAILABLE', 503)
      }
      throw error
    }
    if (!auth.ok) return jsonError(auth.error, auth.status || 403)
    return deliver(req, {
      invite,
      personInviteId: auth.kind === 'person' ? auth.invite?.id : '',
    })
  }
  return deliver(req)
}
