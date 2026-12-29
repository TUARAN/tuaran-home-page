// Retire the Pages UI. No credentials, POST bodies or search parameters go to OAS.
export function redirect(request, origin) {
  if (!/^https:\/\/oas-[a-z0-9-]+\.oas\.139\.com$/.test(origin)) return new Response(null, { status: 503 })
  const path = new URL(request.url).pathname.replace(/\/+$/, '')
  const headers = { 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  if (!['GET', 'HEAD'].includes(request.method) || path.startsWith('/api/') || path === '/pulse')
    return new Response(null, { status: 410, headers })
  const target = ['/details', '/message-audit', '/overview'].includes(path) ? path : '/'
  return new Response(null, {
    status: 302,
    headers: { ...headers, Location: origin + '/api/dashboard' + target },
  })
}
