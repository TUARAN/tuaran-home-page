import { createHash, randomUUID } from 'node:crypto'
import { connect } from './mcp.mjs'

const mem = 'https://test.yun.139.com/ai/ai-test/oas/memory/'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const need = (ok, code = 'unexpected') => {
  if (!ok) throw Error(code)
}

// Only fixed codes and numerical timings can be persisted, never remote text.
export function reason(e) {
  if (/TLS|SSL|CERT/.test(e?.cause?.code || '')) return 'tls'
  const code = e?.message
  if (e?.name === 'TimeoutError') return 'timeout'
  if (
    /^(http[45]\d\d|redirect|auth|dns|unexpected|rpc|tool|pending|cleanup|stale|limit|missing|nohit|irrelevant|duplicate|empty)$/.test(
      code,
    )
  )
    return code
  return 'network'
}

async function request(url, body, headers = {}, timeout = 18000) {
  const res = await fetch(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(timeout),
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    if (res.status >= 300 && res.status < 400) throw Error('redirect')
    const msg = await res.text()
    if (res.status === 502 && /ENOTFOUND/.test(msg)) throw Error('dns')
    if (res.status === 502 && /401/.test(msg)) throw Error('auth')
    throw Error('http' + res.status)
  }
  return res
}

function recorder() {
  const out = {}
  const check = async (key, fn) => {
    const t = Date.now()
    try {
      const status = (await fn()) || 'ok'
      out[key] = { status, ms: Date.now() - t }
    } catch (e) {
      const code = reason(e)
      out[key] = { status: code === 'missing' ? 'skip' : 'fail', code, ms: Date.now() - t }
    }
  }
  return { out, check }
}

// Production has no UAT credentials or mutation probes. Follow only the public
// entrypoint's own, same-origin JS and CSS references, never redirects.
export async function collectProduction(get = fetch, runtime = {}) {
  const { out, check } = recorder()
  const root = 'https://oas.139.com/'
  async function read(url, type) {
    const res = await get(url, { redirect: 'manual', signal: AbortSignal.timeout(18000) })
    if (res.status >= 300 && res.status < 400) throw Error('redirect')
    if (!res.ok) throw Error('http' + res.status)
    need(type.test(res.headers.get('content-type') || ''))
    const content = await res.text()
    need(content.trim().length > 0, 'empty')
    return content
  }
  let html
  await check('portal', async () => {
    const page = await read(root, /^text\/html/i)
    need(page.includes('智能体平台'))
    html = page
  })
  if (html) {
    for (const [key, pattern, type] of [
      ['script', /<script\b[^>]*\bsrc=["']([^"']+\.js(?:\?[^"']*)?)["']/i, /^(text|application)\/javascript/i],
      ['style', /<link\b[^>]*\bhref=["']([^"']+\.css(?:\?[^"']*)?)["']/i, /^text\/css/i],
    ]) {
      await check(key, async () => {
        const path = html.match(pattern)?.[1]
        need(path)
        const url = new URL(path, root)
        need(url.origin === new URL(root).origin && url.pathname.startsWith('/assets/'))
        await read(url.href, type)
      })
    }
  }
  // Only configured OAS origins may receive the signed challenge. No redirects or message POSTs.
  const validHost = (host) => typeof host === 'string' && /^[a-z0-9-]+\.oas\.139\.com$/.test(host)
  async function probe(key, host, path, validate) {
    if (!host) return
    await check(key, async () => {
      need(validHost(host), 'missing')
      const body = await read('https://' + host + path, /^application\/json\b/i)
      need(validate(JSON.parse(body)))
    })
  }
  const { base, custom, callback } = runtime
  await Promise.all([
    probe('clawLive', base, '/healthz', (r) => r.ok === true && r.status === 'live'),
    probe('clawReady', base, '/readyz', (r) => r.ready === true),
    probe('customLive', custom, '/healthz', (r) => r.ok === true),
    probe('customReady', custom, '/readyz', (r) => r.ok === true),
    base && callback && check('mangoVerify', async () => {
      need(validHost(base), 'missing')
      const { route, token } = callback
      need(typeof route === 'string' && /^[a-zA-Z0-9_-]{20,100}$/.test(route) && token, 'missing')
      const nonce = randomUUID()
      const timeStamp = String(Date.now())
      const confirmStr = randomUUID()
      const signature = createHash('sha1')
        .update('nonce=' + nonce + '&timeStamp=' + timeStamp + '&token=' + token)
        .digest('hex')
      const params = new URLSearchParams({ nonce, timeStamp, signature, confirmStr })
      const echo = await read('https://' + base + '/api/mango/' + route + '?' + params, /^text\/plain\b/i)
      need(echo === confirmStr)
    }),
  ])
  return out
}

export async function collect(env, send = request) {
  const { out, check } = recorder()
  const json = async (...args) => (await send(...args)).json()
  const root = env.UAT_URL
  need(/^https:\/\/oasrt-test\.139\.com\/[\w/-]+\/$/.test(root), 'missing')
  const login = async () => {
    const [username, ...rest] = env.UAT_LOGIN.split(':')
    const r = await send(root + 'api/login', { username, password: rest.join(':') })
    const cookie = r.headers.get('set-cookie')?.split(';')[0]
    need((await r.json()).ok && cookie, 'auth')
    return { cookie }
  }
  const memory = async (path, body) => {
    const j = await json(mem + path, body, { authorization: 'Bearer ' + env.MEM_KEY })
    need(j.success && j.data)
    return j.data
  }
  const recall = async (query) => {
    const r = await memory('recall', {
      query,
      customRecallQuota: 400,
      profileRecallQuota: 1200,
      factRecallQuota: 1500,
    })
    return [...r.customMemories, ...r.factMemories]
  }
  const application = async () => {
    let headers
    await check('login', async () => {
      headers = await login()
    })
    if (!headers) return
    const api = (path, body) => json(root + 'api/' + path, body, headers, 35000)
    await Promise.all([
      check('model', async () => {
        const r = await api('model/debug', {})
        need(r.ok && r.reply?.trim(), 'empty')
      }),
      check('chat', async () => {
        const r = await api('chat', { message: '查询记忆里的项目代号', stream: false })
        need(r.reply?.includes('Harness'), 'nohit')
      }),
      check('knowledge', async () => {
        const r = await api('knowledge?q=' + encodeURIComponent('发布说明'))
        need(r.official && r.items?.some((x) => x.body?.includes('版本发布前要先跑测试')), 'nohit')
      }),
    ])
  }
  const sandbox = async () => {
    const call = await connect(
      'https://testapi.cp.139.com/sandbox/mcp',
      { 'X-OAS-APIKEY': env.TOOLS_KEY },
      send,
    )
    const { sandbox_id } = await call('create_sandbox', {
      template_id: env.TEMPLATE,
      enable_persistence: false,
    })
    need(sandbox_id)
    const run = (name, args) => call(name, { sandbox_id, ...args })
    try {
      const file_path = '/tmp/probe-' + crypto.randomUUID()
      const content = crypto.randomUUID()
      await run('upload_file', { file_path, file_content: btoa(content) })
      const r = await run('execute_command', {
        command: 'cat ' + file_path + ' > ' + file_path + '.out && echo $((389*47))',
      })
      need(r.exit_code === 0 && r.stdout.trim() === '18283')
      need((await run('download_file', { file_path: file_path + '.out' })).file_content === btoa(content))
    } finally {
      await check('release', async () => {
        await run('destroy_sandbox')
        for (let i = 0; i < 2; i++) {
          if (i) await sleep(5000)
          const { items } = await call('list_sandboxes')
          const item = items.find((x) => x.sandbox_id === sandbox_id)
          if (item && ['Destroyed', 'AutoDestroyed'].includes(item.status)) return
        }
        throw Error('cleanup')
      })
    }
  }
  const disk = async () => {
    const call = await connect(
      'https://oas.yun.139.com/oas/file/mcp',
      { authorization: 'Bearer ' + env.TOOLS_KEY },
      send,
    )
    const data = await call('listDrive')
    const rows = Array.isArray(data) ? data : (data.list ?? data.items ?? data.drives)
    need(Array.isArray(rows) && rows.length, 'empty')
  }
  await Promise.all([
    check('image', async () => {
      const r = await json(root + 'healthz')
      need(r.ok && r.version)
    }),
    check('directModel', async () => {
      need(env.UAT_MODEL_KEY, 'missing')
      const result = await json(
        'https://vctest.cmccsign.com/cmato-api/v1/chat/completions',
        { model: 'GLM-5.3', messages: [{ role: 'user', content: '只回复 UAT-OK' }], stream: false },
        { authorization: 'Bearer ' + env.UAT_MODEL_KEY },
        35000,
      )
      need(result.choices?.[0]?.message?.content?.trim() === 'UAT-OK')
    }),
    application(),
    check('sandbox', sandbox),
    check('disk', disk),
    check('project', async () => {
      const rows = await recall('项目代号')
      need(
        rows.some((x) => x.content.includes('Harness')),
        'nohit',
      )
      if (rows.filter((x) => x.content.includes('Harness')).length > 1) throw Error('duplicate')
    }),
    check('drink', async () => {
      need(
        (await recall('饮品偏好')).some((x) => x.content.includes('喝茶')),
        'nohit',
      )
    }),
    check('negative', async () => {
      need(!(await recall('火星货架编号' + crypto.randomUUID())).length, 'irrelevant')
    }),
  ])
  await Promise.all(['custom', 'fact'].map((kind) => check(kind, () => overwrite(kind, memory, recall))))
  return out
}

export async function overwrite(kind, api, recall, pause = sleep) {
  const tag = 'OASPROBE' + crypto.randomUUID().replaceAll('-', '').slice(0, 12)
  const list = async () => (await api(kind + '/list?pageNo=1&pageSize=50')).list
  const before = await list()
  need(before.length < 45 && !before.some((x) => /OASPROBE/i.test(x.content)), 'stale')
  const custom = kind === 'custom'
  const content = '我的' + tag + '测试项目使用蓝色封面。'
  const matches = (x) => x.content.toUpperCase().includes(tag.toUpperCase())
  let id
  try {
    await api(
      custom ? 'custom/save' : 'fact/create',
      custom ? { content } : { messages: [{ role: 'user', content }], sessionId: crypto.randomUUID() },
    )
    for (const ms of [3500, 7000, 12000]) {
      await pause(ms)
      const rows = (await list()).filter(matches)
      if (rows.length === 1) {
        id = rows[0].memoryId
        need(!before.some((b) => b.memoryId === id) && rows[0].content.includes('蓝色'))
        break
      }
    }
    need(id, 'pending')
    await api(custom ? 'custom/save' : 'fact/update', {
      memoryId: id,
      content: '用户的' + tag + '测试项目使用橙色封面。',
    })
    for (const ms of [3500, 7000, 12000]) {
      await pause(ms)
      const rows = (await list()).filter(matches)
      if (rows.length !== 1 || rows[0].memoryId !== id || !rows[0].content.includes('橙色')) continue
      const hits = (await recall(tag + '项目封面颜色')).filter(matches)
      if (
        hits.length === 1 &&
        hits[0].memoryId === id &&
        hits[0].content.includes('橙色') &&
        !hits[0].content.includes('蓝色')
      )
        return
    }
    throw Error('pending')
  } finally {
    // Only the exact synthetic record from this invocation may be deleted.
    try {
      const owned = (await list()).filter(
        (x) => matches(x) && x.memoryId && !before.some((b) => b.memoryId === x.memoryId),
      )
      for (const row of owned) await api(kind + '/delete', { memoryId: row.memoryId })
      if (owned.length && (await list()).some(matches)) throw Error('cleanup')
    } catch {
      throw Error('cleanup')
    }
  }
}
