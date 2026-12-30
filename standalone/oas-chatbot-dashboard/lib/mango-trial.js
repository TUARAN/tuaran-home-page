import { safePlan } from './card-preview.js'
import { validDiagnostics } from './answer-diagnostics.js'

// The browser supplies only text. The preview endpoint accepts no recipient or delivery flags.
export async function trial(request, env, headers, send = fetch) {
  const fail = (status) => new Response(null, { status, headers })
  if (
    new URL(request.url).search ||
    !/^text\/plain(;|$)/i.test(request.headers.get('content-type') || '') ||
    !(Number(request.headers.get('content-length')) <= 1200 && request.headers.has('content-length'))
  )
    return fail(400)
  const text = (await request.text()).trim()
  if (!text || text.length > 300 || /[\x00-\x1f\x7f]|(?:\d[ -]?){11}/.test(text)) return fail(400)
  if (!env.MANGO_TRIAL) return fail(503)
  const { host, key } = JSON.parse(env.MANGO_TRIAL)
  if (!/^oas-[a-z0-9-]+\.oas\.139\.com$/.test(host)) return fail(503)
  const signer = await crypto.subtle.importKey('jwk', key, 'Ed25519', false, ['sign'])
  const position = request.headers.get('X-Preview-Button')
  if (position && !['card','float'].includes(position)) return fail(400)
  const scenario = request.headers.get('X-Trial-Scenario')
  if (scenario && (position || !(
    (scenario === 'variety-follow' && text === '有没有推荐') ||
    (scenario === 'plan-follow' && text === '你能干嘛')
  ))) return fail(400)
  const body = JSON.stringify({ ...(scenario?{scenario}:{}), ts: Date.now(), id: crypto.randomUUID(), text, ...(position ? {position} : {}) })
  const signature = await crypto.subtle.sign('Ed25519', signer, new TextEncoder().encode(body))
  try {
    const res = await send('https://' + host + '/api/mango/preview-v1', {
      method: 'POST',
      // Workers supports manual redirects. Reject 3xx below without forwarding signed text.
      redirect: 'manual',
      signal: AbortSignal.timeout(28000),
      headers: {
        'Content-Type': 'application/json',
        'X-Trial': btoa(String.fromCharCode(...new Uint8Array(signature))),
      },
      body,
    })
    if (!res.ok) return fail([429, 503, 504].includes(res.status) ? res.status : 502)
    const result = await res.json()
    if (!result || typeof result !== 'object') return fail(422)
    if (scenario === 'plan-follow') {
      const count = n => Number.isSafeInteger(n) && n >= 0
      if (!count(result.ms) || !Array.isArray(result.turns) || result.turns.length !== 4 ||
          !result.turns.every(t => t && typeof t.matched === 'boolean' && typeof t.history === 'boolean'
            && count(t.calls) && count(t.web))) return fail(422)
      const turns = result.turns.map(({ history, matched, calls, web }) => ({ history, matched, calls, web }))
      return Response.json({
        turns, ms: result.ms, decision: 'preview', route: 'plan_follow', cards: [],
        calls: turns.reduce((n, t) => n + t.calls, 0), web: turns.reduce((n, t) => n + t.web, 0),
        text: turns.map((t, i) => '第 ' + (i + 1) + ' 轮 · ' + (t.matched ? '答复匹配' : '答复偏离') +
          (t.history ? ' · 有上下文' : ' · 无上下文') + ' · 模型 ' + t.calls + ' 次 · 联网 ' + t.web + ' 次').join('\n'),
      }, { headers })
    }
    const { decision, route, level, calls, web, ms, text: reply, cards } = result
    if (
      ![decision, route, level].every((x) => typeof x === 'string' && /^[a-z_]{1,32}$/.test(x)) ||
      ![calls, web, ms].every((x) => Number.isSafeInteger(x) && x >= 0) ||
      typeof reply !== 'string' ||
      reply.length > 600 ||
      !Array.isArray(cards) ||
      cards.length > 5 ||
      !cards.every((x) => typeof x === 'string' && x.length <= 100)
    )
      return fail(422)
    let cardPlan
    try { if (result.cardPlan !== undefined) cardPlan = safePlan(result.cardPlan, cards) }
    catch { return fail(422) }
    const diagnostics = validDiagnostics(result.diagnostics) ? result.diagnostics : undefined
    return Response.json({ decision, route, level, calls, web, ms, text: reply, cards, diagnostics, cardPlan }, { headers })
  } catch (error) {
    if (error.name === 'TimeoutError') return fail(504)
    if (error.name === 'SyntaxError') return fail(422)
    return fail(502)
  }
}
