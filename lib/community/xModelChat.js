// X 大互动智能体默认模型：插件把标准 OpenAI chat 请求发到站点，
// 站点用后台托管的 DeepSeek 密钥转发。密钥只在服务端，插件包里没有。
export const X_MODEL_CHAT_SOURCE = 'x-reply-clipboard-extension'
export const X_MODEL_CHAT_TASK_TYPE = 'chat'
export const X_MODEL_CHAT_MAX_BODY = 48_000
export const X_MODEL_CHAT_MAX_MESSAGES = 16
export const X_MODEL_CHAT_MAX_CHARS = 40_000
export const X_MODEL_CHAT_MAX_TOKENS = 2400
export const X_MODEL_CHAT_HOURLY_LIMIT = { owner: 600, person: 240 }

const ROLES = new Set(['system', 'user', 'assistant'])

export function normalizeXModelChatRequest(body) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.messages)) return null
  if (!body.messages.length || body.messages.length > X_MODEL_CHAT_MAX_MESSAGES) return null
  let total = 0
  const messages = []
  for (const message of body.messages) {
    if (!message || !ROLES.has(message.role)) return null
    const content = String(message.content ?? '')
    if (!content.trim()) return null
    total += content.length
    messages.push({ role: message.role, content })
  }
  if (total > X_MODEL_CHAT_MAX_CHARS) return null
  if (!messages.some((m) => m.role === 'user')) return null
  const requested = Number(body.max_tokens)
  const maxTokens = Number.isFinite(requested) && requested > 0
    ? Math.min(Math.floor(requested), X_MODEL_CHAT_MAX_TOKENS)
    : 512
  const rawTemperature = Number(body.temperature)
  const temperature = Number.isFinite(rawTemperature) ? Math.min(Math.max(rawTemperature, 0), 1.5) : 0.8
  const json = body.response_format?.type === 'json_object'
  return { messages, maxTokens, temperature, responseFormat: json ? { type: 'json_object' } : undefined }
}

export function xModelChatActor(authorized) {
  if (authorized?.kind === 'owner') return { actorId: 'owner', kind: 'owner', label: '站长' }
  const id = String(authorized?.invite?.id || '').trim()
  return { actorId: id ? `invite:${id}` : 'invite:unknown', kind: 'person', label: String(authorized?.invite?.label || '社区成员') }
}

export function toOpenAiChatResponse({ model, content, usage }) {
  return {
    object: 'chat.completion',
    model: String(model || ''),
    choices: [{ index: 0, message: { role: 'assistant', content: String(content || '') }, finish_reason: 'stop' }],
    ...(usage ? { usage } : {}),
  }
}
