import { gateArticleRequest } from './lib/article/articleRequestGate'
import { NextResponse } from 'next/server'

import { ADMIN_HOST, ADMIN_LEGACY_REDIRECTS, isAdminHostPathAllowed, isRevertDraftApi, revertDraftCorsHeaders, revertDraftCorsOrigin } from './lib/admin/adminRoutes'
import { getUserFromRequest } from './lib/auth/edgeSession'
import { DEFAULT_LOCALE, LOCALE_COOKIE } from './lib/site/i18n'
import { getLegacyPathRedirect, shouldNoindexPath } from './lib/site/indexingPolicy'
import { xRouteDecision } from './lib/site/xSiteRoutes'
import { isAdminLocalPreviewEnabled } from './lib/admin/adminLocalPreview'
import { isOwnerUser } from './lib/auth/ownerAuth'
import { isTuaranOfficialPreviewHost } from './lib/site/tuaranPreviewHosts'

/**
 * 默认语言固定为中文，不跟随访客 IP 国家或浏览器语言。
 * 仅在 cookie 不存在时写入，之后以用户在站内的手动选择为准。
 */
function applyDefaultLocaleCookie(request, response) {
  if (request.cookies.get(LOCALE_COOKIE)) return
  response.cookies.set(LOCALE_COOKIE, DEFAULT_LOCALE, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  })
}

const CANONICAL_HOST = '2aran.com'
const RANK_HOST = 'rank.2aran.com'
const BOOKMARKS_HOST = 'bookmarks.2aran.com'
const X_WORKBENCH_HOST = 'x.2aran.com'
const OPS_LEGACY_HOST = 'ops.2aran.com'
const LEGACY_HOSTS = new Set(['tuaran.me', 'www.tuaran.me', 'tuaran.pages.dev'])
const ADS_TXT = 'google.com, pub-7037125126940820, DIRECT, f08c47fec0942fa0\n'

function adminLoginUrl(request) {
  const host = (request.headers.get('host') || '').split(':')[0].toLowerCase()
  if (isTuaranOfficialPreviewHost(host)) {
    const returnTo = new URL(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      request.url
    ).toString()
    const url = new URL('/login', request.url)
    url.searchParams.set('returnTo', returnTo)
    return url
  }

  const returnTo = `https://${ADMIN_HOST}${request.nextUrl.pathname}${request.nextUrl.search}`
  const url = new URL('/login', `https://${CANONICAL_HOST}`)
  url.searchParams.set('returnTo', returnTo)
  return url
}

function isAdminPageRequest(pathname) {
  return pathname === '/admin'
    || pathname === '/admin.rsc'
    || pathname.startsWith('/admin/')
}

async function requireAdminPageOwner(request) {
  if (isAdminLocalPreviewEnabled()) return null
  const user = await getUserFromRequest(request)
  if (isOwnerUser(user)) return null
  return NextResponse.redirect(adminLoginUrl(request), 307)
}

export async function middleware(request) {
  const { pathname } = request.nextUrl
  const host = (request.headers.get('host') || '').split(':')[0].toLowerCase()

  if (host === RANK_HOST && pathname === '/') {
    const url = request.nextUrl.clone()
    url.pathname = '/rank'
    return NextResponse.rewrite(url)
  }

  if (host === X_WORKBENCH_HOST && pathname === '/') {
    const url = request.nextUrl.clone()
    url.pathname = '/x-workbench'
    return NextResponse.rewrite(url)
  }

  const xDecision = xRouteDecision(host, pathname)
  if (xDecision?.action === 'rewrite') {
    const url = request.nextUrl.clone()
    url.pathname = xDecision.pathname
    return NextResponse.rewrite(url)
  }
  if (xDecision?.action === 'redirect') {
    const url = xDecision.location.startsWith('http')
      ? new URL(xDecision.location)
      : new URL(xDecision.location, request.url)
    url.search = request.nextUrl.search
    return NextResponse.redirect(url, xDecision.status)
  }

  const isBookmarkNavPath = pathname === '/bookmark-nav' || pathname.startsWith('/bookmark-nav/')
  if ((host === BOOKMARKS_HOST && pathname === '/') || isBookmarkNavPath) {
    return NextResponse.redirect(new URL('/admin/bookmark-nav', `https://${ADMIN_HOST}`), 301)
  }

  if (pathname === '/ads.txt') {
    return new Response(ADS_TXT, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  }

  const legacyAdminTarget = ADMIN_LEGACY_REDIRECTS[pathname]
  if (legacyAdminTarget) {
    const url = request.nextUrl.clone()
    const [targetPathname, targetSearch = ''] = legacyAdminTarget.split('?')
    url.pathname = targetPathname
    const mergedSearch = new URLSearchParams(targetSearch)
    request.nextUrl.searchParams.forEach((value, key) => mergedSearch.set(key, value))
    url.search = mergedSearch.toString() ? `?${mergedSearch.toString()}` : ''
    return NextResponse.redirect(url, 301)
  }

  if (pathname === '/admin/articles' && request.nextUrl.searchParams.get('panel') === 'import') {
    const url = request.nextUrl.clone()
    const rawPath = request.nextUrl.searchParams.get('path')
    url.pathname = '/admin/articles/research-import'
    url.search = ''
    if (rawPath) url.searchParams.set('path', rawPath)
    return NextResponse.redirect(url, 307)
  }

  if (host === ADMIN_HOST) {
    if (pathname === '/') {
      const url = request.nextUrl.clone()
      url.pathname = '/admin'
      return NextResponse.redirect(url)
    }
    if (!isAdminHostPathAllowed(pathname)) {
      const url = new URL(pathname + request.nextUrl.search, `https://${CANONICAL_HOST}`)
      return NextResponse.redirect(url)
    }
    if (isAdminPageRequest(pathname)) {
      const rejection = await requireAdminPageOwner(request)
      if (rejection) return rejection
    }
  }

  // Cloudflare preview deployments use a *.pages.dev host. Keep the same
  // owner boundary there; only explicit local preview mode may bypass it.
  if (host !== CANONICAL_HOST && host !== ADMIN_HOST && isAdminPageRequest(pathname)) {
    const rejection = await requireAdminPageOwner(request)
    if (rejection) return rejection
  }

  if (host === OPS_LEGACY_HOST) {
    const url = new URL('/admin/ops', `https://${CANONICAL_HOST}`)
    return NextResponse.redirect(url, 301)
  }

  if (host === CANONICAL_HOST && isAdminPageRequest(pathname)) {
    const url = new URL(pathname + request.nextUrl.search, `https://${ADMIN_HOST}`)
    return NextResponse.redirect(url, 302)
  }

  const shouldCanonicalizeHost = LEGACY_HOSTS.has(host)
  const legacyPathRedirect = getLegacyPathRedirect(pathname)
  const shouldRedirectPoetry = pathname === '/poetry'
  const shouldRedirectThreeKingdoms = pathname === '/history/three-kingdoms'
  const shouldRedirectLongCompass = pathname === '/about/long-compass' || pathname.startsWith('/about/long-compass/')
  const shouldRedirectXMutualAidCircle = pathname === '/resources/x-mutual-aid-circle'

  if (shouldCanonicalizeHost || legacyPathRedirect || shouldRedirectPoetry || shouldRedirectThreeKingdoms || shouldRedirectLongCompass || shouldRedirectXMutualAidCircle) {
    const url = request.nextUrl.clone()
    if (shouldCanonicalizeHost) {
      url.protocol = 'https'
      url.host = CANONICAL_HOST
    }
    if (shouldRedirectPoetry) {
      url.pathname = '/classical-masterpieces'
    } else if (shouldRedirectThreeKingdoms) {
      url.pathname = '/history/ming-qing'
      url.hash = '#sanguo'
    } else if (shouldRedirectLongCompass) {
      url.pathname = pathname.replace(/^\/about\/long-compass/, '/long-compass')
    } else if (shouldRedirectXMutualAidCircle) {
      url.pathname = '/x-mutual-aid-circle'
    } else if (legacyPathRedirect) {
      url.pathname = legacyPathRedirect.pathname
      url.hash = legacyPathRedirect.hash || ''
    }
    return NextResponse.redirect(url, 301)
  }

  const articleRejection = await gateArticleRequest(pathname, request.nextUrl.search, request.nextUrl.origin)
  if (articleRejection) return articleRejection

  const response = NextResponse.next()
  if (shouldNoindexPath(pathname)) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  }
  // 这个接口要按 Cache-Control 被 CDN 缓存。Set-Cookie 会让 Cloudflare 标成 DYNAMIC，
  // 每次打开页面都去打 AIHOT，完整历史很快被限流，日历就会退回旧备用快照。
  if (pathname === '/api/codex-resets') return response
  if (host === ADMIN_HOST && isRevertDraftApi(pathname, request.method)) {
    const origin = revertDraftCorsOrigin(request.headers.get('origin') || '')
    if (origin) {
      for (const [key, value] of Object.entries(revertDraftCorsHeaders(origin))) {
        response.headers.set(key, value)
      }
    }
  }
  applyDefaultLocaleCookie(request, response)
  return response
}

export const config = {
  matcher: [
    '/ads.txt',
    '/admin/:path*',
    '/((?!_next/static|_next/image|favicon.ico|site.webmanifest|sw.js|robots.txt|.*\\.(?:png|jpg|jpeg|webp|svg|ico|mp3|mp4|webm|m4v|xml|txt)$).*)',
  ],
}
