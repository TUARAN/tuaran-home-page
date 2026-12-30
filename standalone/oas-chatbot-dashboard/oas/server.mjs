import { approvals, decide, claim, progress } from './doc-approval.mjs'
import { schedule } from './doc-schedule.mjs'
import { receiveReport, signedPayload } from './sync.mjs'
import { onRequest } from '../functions/_middleware.js'
import { onRequestGet as history } from '../functions/api/history.js'
import { onRequestGet as status } from '../functions/api/status.js'
import { onRequestGet as summary } from '../functions/api/summary.js'
import { onRequestPost as visit } from '../functions/api/visit.js'

const routes = new Map([
  ['/api/history', history],
  ['/api/status', status],
  ['/api/summary', summary],
  ['/api/visit', visit],
  ['/robots.txt', () => new Response('User-agent: *\nDisallow: /\n')],
])

export const prefix = '/api/dashboard'

export function mountLinks(text) {
  return text
    .replaceAll('../lib/', './lib/')
    .replace(
      /(["'`])\/(?=api\/|card-images[./]|(?:details|message-audit|overview|login|logout)(?:[?#"'`])|(?:vendor\/)?[a-z0-9.-]+\.(?:css|md|js)["'`])/g,
      '$1' + prefix + '/',
    )
}

export function dashboard(origin, env) {
  if (new URL(origin).origin !== origin || !origin.startsWith('https://'))
    throw Error('Invalid dashboard origin')
  env = {
    ...env,
    docApproval: (input) => (input === undefined ? approvals(env.HEALTH) : decide(env.HEALTH, input)),
    docSchedule: (command) => schedule(env.HEALTH, command),
  }
  return async (req, res) => {
    const finish = (code) => res.writeHead(code, { 'Cache-Control': 'no-store' }).end()
    try {
      if (!req.url.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\'))
        return finish(400)
      const url = new URL(req.url, origin)
      if (url.pathname !== prefix && !url.pathname.startsWith(prefix + '/')) return finish(404)
      url.pathname = url.pathname.slice(prefix.length) || '/'
      if (url.origin !== origin) return finish(400)
      if (!['GET', 'HEAD', 'POST'].includes(req.method)) return finish(405)
      if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 32768)
        return finish(413)
      const headers = new Headers()
      for (const key of [
        'cookie',
        'origin',
        'content-type',
        'content-length',
        'x-audit-time',
        'x-audit-signature',
        'x-preview-button',
        'x-trial-scenario',
        'x-report-signature',
      ]) {
        if (req.headers[key]) headers.set(key, req.headers[key])
      }
      // No user-provided forwarding headers are trusted.
      headers.set('CF-Connecting-IP', req.socket.remoteAddress || 'unknown')
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      if (chunks.length && req.method !== 'POST') return finish(400)
      const request = new Request(url, {
        headers,
        method: req.method,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      })
      if (url.pathname === '/api/report' && req.method === 'POST')
        return finish(receiveReport(request, Buffer.concat(chunks), env))
      if (url.pathname === '/api/doc-worker' && req.method === 'POST') {
        const data = signedPayload(request, Buffer.concat(chunks), env)
        if (typeof data === 'number') return finish(data)
        if (
          data.source !== 'doc-worker' ||
          !['poll', 'finish', 'fail', 'claim', 'progress'].includes(data.command) ||
          Math.abs(Date.now() - data.sent) > 30000
        )
          return finish(400)
        const result =
          data.command === 'claim'
            ? { task: claim(env.HEALTH, data.run?.token) }
            : data.command === 'progress'
              ? { task: progress(env.HEALTH, data.run) }
              : schedule(env.HEALTH, data.command, Date.now(), data.run)
        return res
          .writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' })
          .end(JSON.stringify(result))
      }
      const next = () =>
        routes.get(url.pathname)?.({ request, env }) ?? new Response(null, { status: 404 })
      const response = await onRequest({ request, env, next })
      const location = response.headers.get('location')
      if (location?.startsWith('/')) response.headers.set('location', prefix + location)
      const html = response.headers.get('content-type')?.startsWith('text/html')
      const body =
        req.method === 'HEAD'
          ? null
          : html
            ? mountLinks(await response.text())
            : Buffer.from(await response.arrayBuffer())
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(body)
    } catch {
      finish(500)
    }
  }
}
