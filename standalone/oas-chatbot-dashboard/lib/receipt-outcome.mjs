// Used by the OAS audit writer and by offline replay. No sending or network calls.
const exceptions = new Set([
  'TemplateIDNotMatched', 'TemplateCheckFail', 'TemplateExpired', 'ServerBusy',
  'BlacklistPhone', 'Applet2ShortLinkFailed', 'PhoneFormatIncorrect', 'DeliveryMsgInterception',
])

function lane(rows, name) {
  const events = rows.filter(r => r.channel === name)
  const first = status => events.find(r => r.status === status)?.elapsed ?? null
  const read = first('MessageDisplayed')
  const delivered = first('DeliveredToTerminal')
  const state = read !== null ? 'read' : delivered !== null ? 'delivered'
    : first('DeliveryImpossible') !== null ? 'failed' : events.length ? 'pending' : 'none'
  return { state, delivered: delivered ?? read }
}

export function segment(events, fallback = 'accepted') {
  const rows = [...events].sort((a, b) => a.elapsed - b.elapsed)
  const mobile = lane(rows, '5GMessage')
  const web = lane(rows, 'H5Message')
  const channels = { mobile: mobile.state, web: web.state }
  const accepted = rows.find(r => r.channel === 'api')?.elapsed ?? null
  const callbacks = rows.filter(r => r.channel !== 'api')
  const receipt = callbacks.at(-1)?.elapsed ?? null
  const read = mobile.state === 'read' || web.state === 'read'
  const delivered = [mobile.delivered, web.delivered].filter(t => t !== null).sort((a,b) => a-b)[0] ?? null
  let state = fallback, channel = 'none'
  if (delivered !== null) {
    const viaWeb = read ? web.state === 'read' && mobile.state !== 'read' : mobile.delivered === null
    channel = viaWeb ? 'H5' : '5G'
    state = viaWeb ? (read ? 'web_read' : 'web') : (read ? 'read' : 'delivered')
  } else if (callbacks.some(r => exceptions.has(r.status))) {
    state = 'rejected'
    channel = 'other'
  } else if (mobile.state === 'failed') {
    state = 'failed'
    channel = '5G'
  } else if (callbacks.some(r => r.status === 'MessageWaiting')) {
    state = 'waiting'
  }
  return { part: { state, accepted, delivered, receipt }, channel, channels }
}

export function combine(segments, error = 'none') {
  const parts = segments.map(s => s.part)
  const channels = segments.map(s => s.channels)
  const all = parts.every(p => p.delivered !== null)
  const max = key => {
    const values = parts.map(p => p[key]).filter(v => v !== null)
    return values.length ? Math.max(...values) : null
  }
  let { state, accepted } = parts.at(-1)
  let { channel } = segments.at(-1)
  if (all) {
    error = 'none'
    const read = parts.every(p => ['read', 'web_read'].includes(p.state))
    const via = new Set(segments.map(s => s.channel))
    channel = via.size > 1 ? 'mixed' : segments[0].channel
    state = channel === 'mixed' ? (read ? 'mixed_read' : 'mixed')
      : channel === 'H5' ? (read ? 'web_read' : 'web') : (read ? 'read' : 'delivered')
  } else {
    const failed = segments.find(s => ['failed', 'rejected'].includes(s.part.state))
    const missing = failed || segments.find(s => s.part.delivered === null)
    channel = missing.channel
    state = missing.part.state
    if (failed) {
      if (state === 'rejected') error = 'validation'
      else if (error === 'none') error = 'delivery'
      if (parts.length > 1) state = 'failed'
    }
    if (state === 'skipped') state = 'unconfirmed'
  }
  return { state, accepted, delivered: all ? max('delivered') : null, receipt: max('receipt'),
    channel, error, channels, ...(parts.length === 2 ? { parts } : {}) }
}
