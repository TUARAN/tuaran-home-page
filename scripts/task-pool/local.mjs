import http from 'node:http'
import { spawn } from 'node:child_process'
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { quota } from './quota.mjs'
import { valid, schedule, prompt } from '../../lib/admin/taskPool/plan.mjs'
import { seed } from '../../lib/admin/taskPool/seed.mjs'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const dir = resolve(process.env.TONY_POOL_HOME || join(homedir(), '.tony-task-pool'))
const file = join(dir, 'pool.json')
const port = Number(process.env.TONY_PORT || 47831)
const host = '127.0.0.1:' + port
let auto = process.argv.includes('--auto')
const html =
  '<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>东尼任务池</title><body style="margin:0;background:#f6f7f9"><div id="pool"></div><script type="module" src="/boot.js"></script></body></html>'
const assets = { '/boot.js': "import {mount} from '/panel.mjs';mount(document.querySelector('#pool'),true)" }
for (const name of ['panel.mjs', 'plan.mjs', 'theme.mjs', 'followups.mjs'])
  assets['/' + name] = readFileSync(join(repo, 'lib/admin/taskPool', name), 'utf8')
mkdirSync(dir, { recursive: true, mode: 0o700 })
if (!existsSync(file)) writeFileSync(file, JSON.stringify(seed()), { mode: 0o600, flag: 'wx' })
let state = JSON.parse(readFileSync(file))
if (!valid(state)) throw Error('本机任务池数据异常，已停止')
function commit(next) {
  if (JSON.parse(readFileSync(file)).revision !== state.revision) throw Error('任务池已在别处更新')
  const updated = { ...next, revision: state.revision + 1 }
  if (!valid(updated)) throw Error('任务格式错误')
  copyFileSync(file, file + '.bak')
  writeFileSync(file + '.tmp', JSON.stringify(updated), { mode: 0o600 })
  renameSync(file + '.tmp', file)
  state = updated
}
let active = null
function tick() {
  if (!auto || active || state.tasks.some((t) => t.stage === '执行中')) return
  const now = Date.now(),
    live = quota()
  if (!live.length || live[0].at <= (state.lastRun || 0) || now - (state.lastRun || 0) < 30 * 60000) return
  const t = schedule(state, live, now, true).queue[0]
  if (!t) return
  const update = (stage, result) =>
    commit({
      ...state,
      lastRun: Date.now(),
      tasks: state.tasks.map((x) => (x.id === t.id ? { ...x, stage, result, auto: false } : x)),
    })
  const output = join(dir, t.id + '-' + now + '.md')
  update('执行中', '')
  active = t.id
  const child = spawn(
    'codex',
    [
      'exec',
      '--ignore-user-config',
      '--ephemeral',
      '--sandbox',
      'read-only',
      '--output-last-message',
      output,
      '-',
    ],
    { cwd: process.env.TONY_PROJECT || repo, stdio: ['pipe', 'ignore', 'ignore'], timeout: 1200000 },
  )
  child.stdin.on('error', () => {})
  child.stdin.end(
    '只读任务。仅阅读本项目公开代码，不访问个人文件、网络或凭据，不调用外部服务、不写文件。直接在最终回复提供完整交付物。\n' +
      prompt(t),
  )
  child.on('error', () => {})
  child.once('close', (code) => {
    active = null
    const content = existsSync(output) ? readFileSync(output, 'utf8').trim() : ''
    if (code === 0 && content)
      update('待验收', content.length > 15000 ? content.slice(0, 15000) + '\n完整文件 ' + output : content)
    else update('暂停', '执行未完成，请检查 Codex 登录、额度和本机环境。未自动重试。')
  })
}
const server = http.createServer(async (req, res) => {
  function send(status, data, type = 'application/json') {
    res.writeHead(status, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    })
    res.end(typeof data === 'string' ? data : JSON.stringify(data))
  }
  try {
    if (req.headers.host !== host) return send(403, {})
    if (req.url === '/') return send(200, html, 'text/html')
    if (Object.hasOwn(assets, req.url)) return send(200, assets[req.url], 'text/javascript')
    if (req.url !== '/api/admin/task-pool' || req.headers['x-tony-pool'] !== '1') return send(403, {})
    if (req.method === 'POST') {
      if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json')
        return send(403, {})
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        if ((size += chunk.length) > 1500000) return send(413, {})
        chunks.push(chunk)
      }
      const next = JSON.parse(Buffer.concat(chunks))
      if (!valid(next)) return send(400, { error: '请检查输入，已准备任务必须有验收要求' })
      if (next.revision !== state.revision || active)
        return send(409, { error: '队列已更新或执行中，请稍后刷新' })
      const { toggleAuto, ...pool } = next
      commit({ ...pool, lastRun: state.lastRun || 0 })
      if (typeof toggleAuto === 'boolean') auto = toggleAuto
    } else if (req.method !== 'GET') return send(405, {})
    send(200, { ...state, device: { live: quota(), auto, active } })
  } catch {
    send(500, { error: '本机任务池读写失败' })
  }
})
server.listen(port, '127.0.0.1', () => {
  console.log('东尼任务池 http://' + host, '存储', dir, '自动执行', auto)
  tick()
  setInterval(tick, 60000)
})
