// Both JSON and SSE are used by the platform, sometimes within the same session.
async function* framesWithEnd(body) {
  yield* body
  // Some gateways close immediately after the final JSON byte.
  yield new TextEncoder().encode('\n\n')
}

export async function decode(response, id) {
  if (!response.headers.get('content-type')?.includes('text/event-stream')) {
    const msg = await response.json()
    if (msg.id === id && msg.result) return msg.result
    throw Error('rpc')
  }
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of framesWithEnd(response.body)) {
    buffer += decoder.decode(chunk, { stream: true })
    if (buffer.length > 512000) throw Error('rpc')
    const frames = buffer.split(/\r?\n\r?\n/)
    buffer = frames.pop()
    for (const frame of frames) {
      const data = frame
        .split(/\r?\n/)
        .filter((s) => s.startsWith('data:'))
        .map((s) => s.slice(5))
        .join('\n')
      if (!data) continue
      const msg = JSON.parse(data)
      if (msg.id !== id) continue
      if (!msg.result) throw Error('rpc')
      return msg.result
    }
  }
  throw Error('rpc')
}

export async function connect(url, auth, request) {
  let seq = 0
  const headers = { ...auth, accept: 'application/json, text/event-stream' }
  async function rpc(method, params) {
    const id = method.startsWith('notifications/') ? undefined : ++seq
    const res = await request(url, { jsonrpc: '2.0', method, params, id }, headers, 45000)
    const session = res.headers.get('mcp-session-id')
    if (session) headers['mcp-session-id'] = session
    if (!id) {
      await res.body?.cancel()
      return
    }
    return decode(res, id)
  }
  const info = await rpc('initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'oas-health', version: '1.0' },
  })
  headers['mcp-protocol-version'] = info.protocolVersion
  await rpc('notifications/initialized', {})
  const { tools } = await rpc('tools/list', {})
  return async (name, args = {}) => {
    if (!tools.some((t) => t.name === name)) throw Error('tool')
    const r = await rpc('tools/call', { name, arguments: args })
    if (r.isError) throw Error('tool')
    const data = r.structuredContent ?? JSON.parse(r.content[0].text)
    if (!data || data.error || data.success === false) throw Error('tool')
    return data.data ?? data
  }
}
