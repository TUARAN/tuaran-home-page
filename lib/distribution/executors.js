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

// 快速档 / 轻量档模型：名字里带这些词的，长流程多平台任务里容易赶进度、跳过手册核对。
const FAST_MODEL_RE = /(?:^|[-_.\s/])(?:fast|mini|flash|haiku|lite|nano|instant|small)(?:$|[-_.\s/\d])/i

export function isFastModel(model) {
  return FAST_MODEL_RE.test(String(model || ''))
}

// 收尾和后台统计共用的执行建议；全部成功且非快速档时返回空串。
export function executorAdvice({ agent = '', model = '', succeeded = 0, total = 0 } = {}) {
  const who = executorLabel({ agent, model }) || '本次执行者'
  const allDone = total > 0 && succeeded >= total
  if (allDone) return ''
  const ratio = total ? `${succeeded}/${total} 个平台成功` : '未全部成功'
  if (isFastModel(model)) {
    return `${who} 是快速档模型，${ratio}。快速档在多平台长流程里容易赶进度、跳过手册核对。建议下次换用非快速档：Codex 选 gpt-5.5，Claude Code 选 claude-opus-5-5，Cursor 关掉 fast 选同系列标准档；或把任务拆成每批不超过 3 个平台。`
  }
  if (total > 4) {
    return `${who}：${ratio}。平台多时后段容易失手，建议把任务拆成每批不超过 4 个平台，失败的平台单独开新任务。`
  }
  return `${who}：${ratio}。查看各平台「问题与处理」和「手册偏差」，按偏差更新手册后再开任务。`
}
