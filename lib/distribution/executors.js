// 分发任务的执行者（智能体客户端 + 模型，#711）：后台任务台显示与筛选共用。

export function executorLabel({ agent = '', model = '' } = {}) {
  const parts = [String(agent || '').trim(), String(model || '').trim()].filter(Boolean)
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
