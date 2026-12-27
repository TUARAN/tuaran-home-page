import { instructions, mask, sensitive, plan, offline } from './aran.mjs'

export async function handleAran(req, { getOwnerOrReject, getD1, callOllama }) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  const body = await req.json().catch(() => null)
  const text = body?.text
  if (typeof text !== 'string' || !text.trim() || text.length > 3000 || sensitive(text)) {
    return Response.json({ error: '请去掉敏感信息，指令限 3000 字。' }, { status: 400 })
  }
  if (!/短链|缩短|rss|订阅|待办|任务/i.test(text) || /^工作事项/.test(text.trim())) {
    return Response.json(plan(text, null))
  }
  let proposal
  try {
    const provider = await getD1().prepare(
      "SELECT id, name, default_model FROM llm_providers WHERE provider_type='ollama' AND status='active' ORDER BY id"
    ).all()
    // Do not send instructions to an arbitrary endpoint when several are configured.
    const selected = provider.results.find(row => row.id === body.providerId)
    if (!selected && provider.results.length > 1) {
      const options = provider.results.map(row => ({ id: row.id, label: row.name + ' · ' + row.default_model }))
      return Response.json({ tool: 'provider', options })
    }
    if (selected || provider.results.length === 1) {
      const result = await callOllama({
        providerId: selected?.id || provider.results[0].id,
        messages: [{ role: 'system', content: instructions }, { role: 'user', content: mask(text) }],
        temperature: 0, maxTokens: 400, reasoningEffort: 'none', timeoutMs: 20000,
      })
      proposal = JSON.parse(result.content)
    }
  } catch { /* Keep explicit commands available during model outages. */ }
  try {
    return Response.json(plan(text, proposal || offline(text)))
  } catch {
    return Response.json({ tool: 'ask', question: '我没能核对名称，请重新说一遍。' })
  }
}
