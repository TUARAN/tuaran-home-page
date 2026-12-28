import { getUserFromRequest } from '../../../lib/auth/edgeSession'
import { getD1 } from '../../../lib/db/d1'
import { changeTask, readTasks } from '../../../lib/ai/resetTasks.mjs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function reply(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function identity(req) {
  const user = await getUserFromRequest(req)
  return user?.id ? String(user.id) : null
}

export async function GET(req) {
  try {
    return reply(await readTasks(getD1(), await identity(req), Date.now()))
  } catch {
    return reply({ error: '任务大厅暂不可用，请稍后重试' }, 503)
  }
}

export async function POST(req) {
  // Next normalizes loopback URLs to localhost while Host preserves the browser address.
  const url = new URL(req.url)
  const origin = url.protocol + '//' + (req.headers.get('host') || url.host)
  if (req.headers.get('origin') !== origin ||
    req.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return reply({ error: '请从本站提交' }, 403)
  }
  try {
    const user = await identity(req)
    if (!user) return reply({ error: '请重新登录' }, 401)
    const raw = await req.text()
    if (raw.length > 16000) return reply({ error: '内容过长' }, 413)
    const data = JSON.parse(raw)
    if (!data?.action) return reply({ error: '请求无效' }, 400)
    if (!await changeTask(getD1(), user, data, Date.now())) {
      return reply({ error: '任务已变更、已截止或无操作权限，请刷新' }, 409)
    }
    return reply({ ok: true })
  } catch (error) {
    if (error instanceof RangeError) return reply({ error: error.message }, 400)
    if (error instanceof SyntaxError) return reply({ error: '请求无效' }, 400)
    return reply({ error: '提交失败，请刷新确认任务状态' }, 503)
  }
}
