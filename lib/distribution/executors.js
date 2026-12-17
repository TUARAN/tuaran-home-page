// 分发任务的执行者（智能体客户端 + 模型，#711）：后台任务台显示与筛选共用。

// Grok Bot 的默认模型在台账统一记这个 ID，不再记 unknown / 未知 / 不知道。
export const GROKBOT_DEFAULT_MODEL = 'grok-bot-default'

const GROK_BOT_AGENT_RE = /grok[\s_-]*bot/i
const PLACEHOLDER_MODEL_RE = /^(?:unknown|未知|不知道|default|默认|默认模型)$/i

export function normalizeExecutor({ agent = '', model = '' } = {}) {
  const nextAgent = String(agent || '').trim()
  const rawModel = String(model || '').trim()
  const nextModel = GROK_BOT_AGENT_RE.test(nextAgent) && (!rawModel || PLACEHOLDER_MODEL_RE.test(rawModel))
    ? GROKBOT_DEFAULT_MODEL
    : rawModel
  return { agent: nextAgent, model: nextModel }
}

export function executorLabel({ agent = '', model = '' } = {}) {
  const normalized = normalizeExecutor({ agent, model })
  const parts = [normalized.agent, normalized.model].filter(Boolean)
  return parts.join(' · ')
}

// 逐平台回报里出现过的执行者，按首次回报顺序去重；没有逐平台记录时退回任务级字段。
export function jobExecutors(job) {
  const seen = new Set()
  const labels = []
  for (const result of job?.results || []) {
    const label = executorLabel(result)
    if (label && !seen.has(label)) {
      seen.add(label)
      labels.push(label)
    }
  }
  if (!labels.length) {
    const fallback = executorLabel({ agent: job?.agentClient, model: job?.agentModel })
    if (fallback) labels.push(fallback)
  }
  return labels
}

// 快速档 / 轻量档模型：后台「执行者表现」展示用；不再作为建议换模型的依据。
const FAST_MODEL_RE = /(?:^|[-_.\s/])(?:fast|mini|flash|haiku|lite|nano|instant|small)(?:$|[-_.\s/\d])/i

export function isFastModel(model) {
  return FAST_MODEL_RE.test(String(model || ''))
}

// 收尾和后台统计共用的执行建议；全部成功时返回空串。
export function executorAdvice({ agent = '', model = '', succeeded = 0, total = 0 } = {}) {
  const who = executorLabel({ agent, model }) || '本次执行者'
  const allDone = total > 0 && succeeded >= total
  if (allDone) return ''
  const ratio = total ? `${succeeded}/${total} 个平台成功` : '未全部成功'
  if (total > 4) {
    return `${who}：${ratio}。平台多时后段容易失手，建议把任务拆成每批不超过 4 个平台，失败的平台单独开新任务。`
  }
  return `${who}：${ratio}。查看各平台「问题与处理」和「手册偏差」，按偏差更新手册后再开任务。`
}
