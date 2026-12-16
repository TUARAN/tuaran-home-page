import { getD1 } from '../../../../lib/db/d1'
import { callDeepSeek } from '../../../../lib/ai/deepseek'
import { COMMUNITY_ACTION_SECRET_HEADER } from '../../../../lib/community/communityActions'
import { authorizeCommunitySecret } from '../../../../lib/content/xReplyPersonInvite.mjs'
import {
  normalizeXModelChatRequest,
  toOpenAiChatResponse,
  xModelChatActor,
  X_MODEL_CHAT_HOURLY_LIMIT,
  X_MODEL_CHAT_MAX_BODY,
  X_MODEL_CHAT_SOURCE,
  X_MODEL_CHAT_TASK_TYPE,
} from '../../../../lib/community/xModelChat'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function errorJson(code, status, message = code) {
  return Response.json({ error: { code, message } }, { status })
}

export async function POST(request) {
  let db
  try {
    db = getD1()
  } catch {
    return errorJson('DB_UNAVAILABLE', 503)
  }

  const authorized = await authorizeCommunitySecret(db, request.headers.get(COMMUNITY_ACTION_SECRET_HEADER), { bind: false })
  if (!authorized.ok) return errorJson(authorized.error, authorized.status)

  if (Number(request.headers.get('content-length') || 0) > X_MODEL_CHAT_MAX_BODY) return errorJson('PAYLOAD_TOO_LARGE', 413)
  const text = await request.text()
  if (text.length > X_MODEL_CHAT_MAX_BODY) return errorJson('PAYLOAD_TOO_LARGE', 413)
  let body
  try { body = JSON.parse(text) } catch { body = null }
  const input = normalizeXModelChatRequest(body)
  if (!input) return errorJson('INVALID_REQUEST', 400)

  const actor = xModelChatActor(authorized)
  const hourAgo = Date.now() - 60 * 60 * 1000
  const recent = await db.prepare(
    'SELECT COUNT(*) AS total FROM deepseek_tasks WHERE source = ? AND task_type = ? AND actor_id = ? AND started_at >= ?',
  ).bind(X_MODEL_CHAT_SOURCE, X_MODEL_CHAT_TASK_TYPE, actor.actorId, hourAgo).first()
  if (Number(recent?.total) >= X_MODEL_CHAT_HOURLY_LIMIT[actor.kind]) return errorJson('HOURLY_LIMIT', 429, '本小时默认模型额度已用完')

  try {
    const result = await callDeepSeek({
      messages: input.messages,
      temperature: input.temperature,
      maxTokens: input.maxTokens,
      responseFormat: input.responseFormat,
      timeoutMs: 45_000,
      disableThinking: true,
      signal: request.signal,
      task: {
        source: X_MODEL_CHAT_SOURCE,
        taskType: X_MODEL_CHAT_TASK_TYPE,
        title: 'X 大互动智能体 · 默认模型',
        actorId: actor.actorId,
        actorName: actor.label,
        inputSummary: `${input.messages.length} 条消息，共 ${input.messages.reduce((n, m) => n + m.content.length, 0)} 字；不保存正文。`,
      },
    })
    return Response.json(toOpenAiChatResponse(result))
  } catch (error) {
    const code = error?.code || 'MODEL_CHAT_FAILED'
    const status = code === 'MISSING_DEEPSEEK_API_KEY' ? 503 : code === 'DEEPSEEK_API_TIMEOUT' ? 504 : 502
    return errorJson(code, status, String(error?.message || error).slice(0, 300))
  }
}
