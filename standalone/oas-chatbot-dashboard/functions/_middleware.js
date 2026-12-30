import { docCheckHistory } from '../lib/doc-check-history.js'
import { trial } from '../lib/mango-trial.js'
import {lookupActor} from '../lib/audit-user.js'
import {grade,ingest,listAudit} from '../lib/message-audit.js'
import { privateAssets } from '../lib/assets.js'
const cookie = '__Host-oas-session'
const seconds = 12 * 60 * 60
const bytes = (s) => new TextEncoder().encode(s)
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  // Native form POSTs need a same-origin Origin header for the CSRF check.
  'Referrer-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
}

const readerPaths = new Set([
  '/', '/index.html', '/overview', '/details', '/login', '/api/summary', '/api/history', '/api/status',
  '/overview.css', '/overview.js', '/panel.css', '/panel.js', '/charts.js', '/vendor/echarts.min.js',
  '/app.js', '/monitor.js', '/monitor.css', '/styles.css', '/data.js',
])

const auditLogin = '/login?next=/message-audit'

function form(audit, failed = false, overview = false) {
  const title = audit ? '消息审计' : overview ? '工作台' : '联调详情'
  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>登录 · OAS ${title}</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:radial-gradient(ellipse at top,#dbedf2,#f4f7fa 70%);color:#172533;font:15px system-ui}
form{padding:36px;width:min(400px,92vw);border:1px solid #d8e2ea;border-radius:18px;background:white;box-shadow:0 18px 48px #19384c12}
small{font-weight:700;color:#17677e;letter-spacing:.13em}h1{margin:10px 0 26px;font-size:27px}
input,button{display:block;font:inherit;padding:12px;width:100%;border:1px solid #bccbd8;border-radius:9px;margin:7px 0 18px}
button{background:#17677e;color:white;font-weight:600;border:0;margin:25px 0 0;cursor:pointer}p{color:#a33a34}
</style></head><body><form action="${audit ? auditLogin : overview ? '/login?next=/overview' : '/login'}" method="post">
<small>OAS × ${audit ? '芒果卡' : 'CHATBOT'}　/　${title}</small><h1>登录查看${title}</h1>
${audit ? '<p>消息审计和自动测试需使用管理账号。</p>' : ''}
<label>账号<input name="username" autocomplete="username" maxlength="100" required></label>
<label>密码<input type="password" name="password" autocomplete="current-password" maxlength="256" required></label>
${failed ? '<p role="alert">账号或密码不正确</p>' : ''}<button>登录</button></form></body></html>`,
    {
      status: failed ? 401 : 200,
      headers: {
        ...headers,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
      },
    },
  )
}

function redirect(token = '', destination = '/') {
  return new Response(null, {
    status: 303,
    headers: {
      ...headers,
      Location: destination,
      'Set-Cookie':
        cookie + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + (token ? seconds : 0),
    },
  })
}

// Fixed windows. Persist only short-lived, keyed buckets, never raw addresses.
async function limited(env, request, sign, kind) {
  const now = Date.now()
  const period = kind === 'login' ? 600000 : 60000
  const end = (Math.floor(now / period) + 1) * period
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  const bucket = btoa(
    String.fromCharCode(...new Uint8Array(await sign('limit:' + kind + ':' + end + ':' + ip))),
  )
  const db = env.HEALTH
  const [, result] = await db.batch([
    db.prepare('DELETE FROM dashboard_limits WHERE until_ms <= ?').bind(now),
    db
      .prepare(
        `INSERT INTO dashboard_limits VALUES (?, ?, 1)
      ON CONFLICT(bucket) DO UPDATE SET hits = hits + 1 RETURNING hits`,
      )
      .bind(bucket, end),
  ])
  return result.results[0].hits > (kind === 'login' || kind === 'lookup' || kind === 'trial' ? 10 : 60)
}

export async function onRequest(context) {
  try {
    return await route(context)
  } catch {
    return new Response(null, { status: 503, headers })
  }
}

async function route({ request, env, next }) {
  const url = new URL(request.url)
  const path = url.pathname
  // Only fixed destinations. Never pass a user-supplied URL to Location or the form.
  const audit = path === '/login' && url.searchParams.get('next') === '/message-audit'
  const read = ['GET', 'HEAD'].includes(request.method)
  const home = path === '/' || path === '/index.html'
  const project = env.SHARE_PROJECT
  // Use only a configured Pages project. Clear the incoming query and fragment.
  if (read && home && typeof project === 'string' && /^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(project)) {
    const host = project + '.pages.dev'
    if (host !== url.hostname && project !== 'oas-chatbot-dashboard') {
      return new Response(null, {
        status: 302,
        headers: { ...headers, Location: 'https://' + host + '/#', 'Referrer-Policy': 'no-referrer' },
      })
    }
  }
  const overview = home || path === '/overview' ||
    (path === '/login' && ['/', '/overview'].includes(url.searchParams.get('next')))
  const destination = audit ? '/message-audit' : overview ? '/overview' : '/details'
  if (read && path === '/robots.txt') return next()
  if (path === '/api/mango-audit' && request.method === 'POST') return ingest(request, env, headers)
  if (!env.DASH_AUTH) return new Response('Login unavailable', { status: 503, headers })
  const { login, key, reader } = JSON.parse(env.DASH_AUTH)
  if (!login?.includes(':') || !key || key.length < 32) return new Response(null, { status: 503, headers })
  const mac = await crypto.subtle.importKey('raw', bytes(key), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])
  const sign = (s) => crypto.subtle.sign('HMAC', mac, bytes(s))
  const hasReader = typeof reader === 'string' && /^[^:]+:.+$/.test(reader) && reader !== login
  const session = (t, viewer) => viewer
    ? 'reader:' + url.host + ':' + reader + ':' + t
    : 'session:' + url.host + ':' + login + ':' + t
  const visit = request.method === 'POST' && url.pathname === '/api/visit'
  if (request.method === 'POST' && request.headers.get('Origin') !== url.origin)
    return new Response(null, { status: 403, headers })
  if (visit || (request.method === 'POST' && path === '/login')) {
    if (
      visit &&
      (url.search ||
        Number(request.headers.get('content-length') || 0) !== 0 ||
        request.headers.has('transfer-encoding') ||
        request.headers.has('content-type'))
    )
      return new Response(null, { status: 400, headers })
    if (!visit && (await limited(env, request, sign, 'login')))
      return new Response(null, { status: 429, headers })
  }
  const approval = path === '/api/doc-approval' && request.method === 'POST'
  const syncNow = path === '/api/doc-sync' && request.method === 'POST'
  const grading = path === '/api/mango-review' && request.method === 'POST'
  const testing = path === '/api/mango-trial' && request.method === 'POST'
  const lookup = path === '/api/mango-user' && request.method === 'POST'
  if (request.method === 'POST' && !approval && !syncNow && !lookup && !testing && !grading && !visit) {
    if (url.pathname === '/logout') return redirect('', '/login')
    if (
      url.pathname !== '/login' ||
      !request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded') ||
      Number(request.headers.get('content-length') || Infinity) > 4096
    )
      return new Response(null, { status: 400, headers })
    const data = await request.formData()
    const user = data.get('username'),
      pass = data.get('password')
    if (!user || user.includes(':') || !pass) return form(audit, true, overview)
    const supplied = bytes('login:' + user + ':' + pass)
    const matches = async (account) => crypto.subtle.verify('HMAC', mac, await sign('login:' + account), supplied)
    const viewer = !(await matches(login))
    if (viewer && (!hasReader || !(await matches(reader)))) return form(audit, true, overview)
    if (viewer && audit) return form(true, true, false)
    const expires = Date.now() + 1000 * seconds
    return redirect(
      expires + '.' + btoa(String.fromCharCode(...new Uint8Array(await sign(session(expires, viewer))))),
      destination,
    )
  }

  if (!read && !approval && !syncNow && !lookup && !testing && !grading && !visit) return new Response(null, { status: 405, headers })
  const raw =
    request.headers
      .get('cookie')
      ?.split(/;\s*/)
      .find((x) => x.startsWith(cookie + '='))
      ?.slice(cookie.length + 1) || ''
  const parts = /^(\d{13})\.([A-Za-z0-9+/]{43}=)$/.exec(raw)
  const valid = async (viewer) => parts && Number(parts[1]) > Date.now() &&
    crypto.subtle.verify('HMAC', mac, Uint8Array.from(atob(parts[2]), (c) => c.charCodeAt(0)),
      bytes(session(parts[1], viewer)))
  const admin = await valid(false)
  const viewer = !admin && hasReader && await valid(true)
  if (!admin && !viewer) {
    if (path === '/message-audit')
      return new Response(null, { status: 303, headers: { ...headers, Location: auditLogin, 'X-Mango-Parts': '1', 'X-Mango-Loop': '1', 'X-Mango-Memory': '1', 'X-Mango-Postback': '1', 'X-Mango-Progress': '1', 'X-Mango-Menu': '1' } })
    if (overview || ['/details', '/login'].includes(path)) return form(audit, false, overview)
    return new Response(null, { status: 401, headers })
  }
  if (viewer) {
    if (read && path === '/message-audit')
      return new Response(null, { status: 303, headers: { ...headers, Location: auditLogin } })
    if (read && path === '/login') return form(audit, false, overview)
    if (!visit && (!read || !readerPaths.has(path))) return new Response(null, { status: 403, headers })
    if (path === '/details' || overview) {
      const asset = privateAssets.get(overview ? '/reader-overview' : '/reader-details')
      if (!asset) return new Response(null, { status: 503, headers })
      return new Response(request.method === 'HEAD' ? null : asset[1], {
        headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
      })
    }
  }
  if (visit) {
    if (await limited(env, request, sign, 'visit')) return new Response(null, { status: 429, headers })
    return next()
  }
  if (path === '/api/doc-approval' && (read || approval)) {
    if (!admin || !env.docApproval) return new Response(null,{status:403,headers})
    if (read) return Response.json(env.docApproval(),{headers})
    if (request.headers.get('content-type') !== 'application/json') return new Response(null,{status:400,headers})
    const input=await request.json().catch(()=>null)
    const result=env.docApproval(input)
    return Response.json(result || {error:'stale'},{status:result?200:409,headers})
  }
  if (path === '/api/doc-sync' && (read || syncNow)) {
    if (!admin || !env.docSchedule) return new Response(null, {status:403,headers})
    if (syncNow && (url.search || request.body)) return new Response(null,{status:400,headers})
    const state = env.docSchedule(syncNow ? 'request' : 'status')
    return Response.json(state,{status: state.error ? 503 : syncNow ? 202 : 200,headers})
  }
  if (grading) {
    if (await limited(env, request, sign, 'grade')) return new Response(null, { status:429, headers })
    return grade(request,env,headers)
  }
  if (testing) {
    if (await limited(env, request, sign, 'trial')) return new Response(null, {status:429,headers})
    return trial(request, env, headers)
  }
  if (lookup) {
    if (await limited(env, request, sign, 'lookup')) return new Response(null, {status:429,headers})
    return lookupActor(request,env,headers)
  }
  if (path === '/login')
    return new Response(null, { status: 303, headers: { ...headers, Location: destination } })
  if (path === '/api/doc-checks') return docCheckHistory(url, env, headers)
  if (path === '/api/mango-audit') return listAudit(url, env, headers)
  if (['/api/history', '/api/status', '/api/summary'].includes(path)) {
    const res = await next()
    const out = new Response(res.body, res)
    for (const [key, value] of Object.entries(headers)) out.headers.set(key, value)
    return out
  }
  const aliases = new Map([['/charts.js', '/vendor/echarts.min.js'], ['/panel.css', '/monitor.css']])
  const asset = privateAssets.get(overview ? '/' : (aliases.get(path) || path))
  if (!asset) return new Response(null, { status: 404, headers })
  return new Response(request.method === 'HEAD' ? null : asset[1], {
    headers: { ...headers, 'Content-Type': asset[0] + '; charset=utf-8' },
  })
}
