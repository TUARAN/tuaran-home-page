// Shared by signed ingestion, preview and private dashboard assets. Never accept raw upstream errors.
const labels = {
  retry_intent: '意图识别超时 · 已重试一次',
  model_quota: '模型额度已耗尽',
  quota_paused: '额度耗尽 · 暂停调用',
  quota_restored: '模型调用已恢复',
  model_rate: '模型请求限流',
  intent_error: '意图判断未完成',
  intent_timeout: '意图判断超时',
  intent_blocked: '意图判断受限',
  search_timeout: '检索超时',
  search_error: '检索服务异常',
  search_rate: '检索服务受限（频率或额度）',
  search_empty: '未搜到结果',
  evidence_weak: '资料不足',
  evidence_conflict: '来源说法不一致',
  evidence_invalid: '答案与来源未通过核对',
  evidence_old: '时效性不足',
  summary_blocked: '摘要阶段触发内容限制',
  summary_invalid: '摘要格式异常',
  summary_timeout: '摘要生成超时',
  summary_error: '摘要服务异常',
  model_error: '回复生成失败',
  model_timeout: '回复生成超时',
  model_blocked: '回复生成受限',
  retry_search: '重试检索',
  retry_summary: '重新整理证据',
  recovered: '已恢复',
  fallback_rules: '改用规则判断',
  fallback_catalog: '改用知识库原文',
  internal_error: '处理过程异常',
}

export function validDiagnostics(value) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 8 &&
    value.every((code) => typeof code === 'string' && Object.hasOwn(labels, code))
  )
}

export function diagnosticText(value) {
  return validDiagnostics(value) ? value.map((code) => labels[code]).join(' → ') : ''
}

const stops = {
  done: '已回答',
  weak: '证据不足',
  error: '运行异常',
  limit: '达到调用上限',
  timeout: '超时',
  quota: '额度耗尽',
}
const outcomes = { ok: '有资料', empty: '无资料', denied: '校验拦截', error: '异常' }
const duration = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 600000
export function validLoop(x, calls) {
  return (
    !!x &&
    typeof x === 'object' &&
    Object.keys(x).length === (Object.hasOwn(x, 'retry') || Object.hasOwn(x, 'repair') ? 6 : 5) &&
    (!Object.hasOwn(x, 'repair') || (x.repair === true && x.tools?.length === 1)) &&
    (!Object.hasOwn(x, 'retry') || (x.retry === true && x.tools?.length === 2)) &&
    Number.isInteger(x.turns) &&
    x.turns >= 0 &&
    x.turns <= 5 &&
    typeof x.stop === 'string' &&
    Object.hasOwn(stops, x.stop) &&
    duration(x.ms) &&
    Array.isArray(x.models) &&
    x.models.length === calls &&
    calls <= 4 &&
    x.turns >= calls &&
    x.models.every(duration) &&
    Array.isArray(x.tools) &&
    x.tools.length <= 3 &&
    x.tools.every(
      (t) =>
        !!t &&
        Object.keys(t).length === 2 &&
        duration(t.ms) &&
        typeof t.status === 'string' &&
        Object.hasOwn(outcomes, t.status),
    )
  )
}
export function loopText(x, calls) {
  if (!validLoop(x, calls)) return ''
  const stages = [
    'OpenClaw 原生循环 ' + x.turns + ' 轮',
    '模型 ' + calls + ' 次',
    '检索工具 ' + x.tools.length + ' 次',
    stops[x.stop],
    '总计 ' + x.ms + ' ms',
  ]
  if (x.repair) stages.push('复用原资料整理引用')
  if (x.retry) stages.push(x.stop === 'done' ? '自动补查后已回答' : '已自动补查')
  else if (x.tools.length === 2 && x.tools.every((t) => t.status !== 'denied'))
    stages.push('模型主动二次检索')
  if (calls) stages.push('各次模型耗时 ' + x.models.join(' / ') + ' ms')
  if (x.tools.length)
    stages.push('工具执行 ' + x.tools.map((t) => outcomes[t.status] + ' ' + t.ms + ' ms').join(' / '))
  return stages.join(' · ')
}
