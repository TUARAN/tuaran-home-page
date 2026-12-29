module.exports = {
  id: 'oas-dashboard',
  name: 'OAS × 智能消息联调智能体',
  register(api) {
    let runtime
    api.registerHttpRoute({
      path: '/api/dashboard',
      match: 'prefix',
      auth: 'plugin',
      async handler(req, res) {
        try {
          runtime ??= import('./oas/start.mjs')
          await (await runtime).handle(req, res)
        } catch {
          runtime = undefined
          if (!res.headersSent) res.writeHead(503, { 'Cache-Control': 'no-store' })
          res.end()
        }
        return true
      },
    })
  },
}
