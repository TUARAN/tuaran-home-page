import { instructions, mask, sensitive, plan, offline } from './aran.mjs'

function safeText(text) {
  return typeof text === 'string' && text.trim() && text.length <= 3000 &&
    !sensitive(text) && !/^工作事项/.test(text.trim())
}

export async function handleAran(req, { getOwnerOrReject, callDeepSeekJson }) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const body = await req.json().catch(() => null)
  const text = body?.text
  if (!safeText(text)) {
    return Response.json({ error: '请去掉敏感信息，指令限 3000 字。' }, { status: 400 })
  }
  const history = Array.isArray(body.history) ? body.history.slice(-3).flatMap(turn =>
    safeText(turn?.user) && safeText(turn?.reply) ? [
      { role: 'user', content: mask(turn.user) },
      { role: 'assistant', content: JSON.stringify({ tool: 'chat', reply: mask(turn.reply) }) },
    ] : []) : []
  let proposal
  try {
    const result = await callDeepSeekJson({
      messages: [{ role: 'system', content: instructions }, ...history, { role: 'user', content: mask(text) }],
      temperature: 0.2, maxTokens: 1200, disableThinking: true, timeoutMs: 30000,
      task: { source: 'admin-aran', taskType: 'chat', title: '阿燃对话', inputSummary: '站长后台对话' },
    })
    proposal = result.json
  } catch (error) {
    const fallback = offline(text)
    if (fallback) return Response.json(plan(text, fallback))
    const reply = error?.code === 'MISSING_DEEPSEEK_API_KEY'
      ? '后台未配置可用的 DeepSeek 密钥，请在后台密钥管理中检查。'
      : '暂时无法连接在线 DeepSeek，请稍后重试。'
    return Response.json({ tool: 'error', reply })
  }
  if (proposal?.tool === 'chat' && typeof proposal.reply === 'string' && proposal.reply.trim()) {
    return Response.json({ tool: 'chat', reply: proposal.reply.trim() })
  }
  try {
    return Response.json(plan(text, proposal))
  } catch {
    return Response.json({ tool: 'ask', question: '我没能核对名称，请重新说一遍。' })
  }
}
