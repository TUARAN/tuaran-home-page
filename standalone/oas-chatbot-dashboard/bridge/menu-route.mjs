// Use the platform keyword, never the display title, to select a business action.
export function menuDecoder(decode, routes, db) {
  const byKeyword = new Map(routes.map(r => [r.keyword, r]))
  if (byKeyword.size !== routes.length) throw Error('Duplicate menu keyword')
  return event => {
    const b = event.button
    const x = decode(event)
    if (!b || b.invalid || b.type !== 'reply' || b.p !== 'menu' || x.postback.result === 'retired') return x
    const route = byKeyword.get(b.k)
    if (route) {
      const items = route.key.startsWith('B') ? db.business : db.play
      const row = items.find(v => v.id === Number(route.key.slice(1)))
      if (row?.name) {
        x.text = row.name
        x.postback = { source: 'menu', type: 'reply', key: route.key, result: 'matched',
          label: b.title === route.title ? 'menu' + route.key : 'none' }
        return x
      }
    } else if (x.postback.result !== 'unknown') return x
    // Keep opaque command IDs out of chat. Only short business phrases can enter guard().
    if (!/\p{Script=Han}/u.test(b.k)) return x
    const semantic = !route && /^[\p{Script=Han}AI？? ]{2,40}$/u.test(b.k) &&
      /芒果|资费|套餐|会员|权益|流量|订单|玩法|活动|话费|宽带/.test(b.k) &&
      !/绑定|解绑|重置|清空|忘记|新会话|授权|验证码|密码|指令/.test(b.k)
    x.text = semantic ? b.k : '请说明需要咨询的业务'
    x.postback = { source: 'menu', type: 'reply', key: 'none', label: 'none',
      result: semantic ? 'semantic' : 'clarify' }
    return x
  }
}

export function inspectMenu(root, routes) {
  const seen = new Set()
  const report = { replies: 0, unknown: 0, renamed: 0, duplicate: 0, invalid: 0, missing: [] }
  function walk(item) {
    if (item.menu) for (const child of item.menu.entries) walk(child)
    if (!item.reply) return
    report.replies++
    const raw = item.reply.postback?.data
    let data
    try { data = typeof raw === 'string' ? JSON.parse(raw) : raw } catch {}
    if (data?.p !== 'menu' || typeof data.k !== 'string' || !data.k.trim()) return report.invalid++
    if (seen.has(data.k)) report.duplicate++
    seen.add(data.k)
    const route = routes.find(r => r.keyword === data.k)
    if (!route) report.unknown++
    else if (route.title !== item.reply.displayText) report.renamed++
  }
  walk(root)
  report.missing = routes.filter(r => !seen.has(r.keyword)).map(r => r.key)
  return report
}
