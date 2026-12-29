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
  search_rate: '检索服务限频',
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
  return Array.isArray(value) && value.length > 0 && value.length <= 8 &&
    value.every(code => typeof code === 'string' && Object.hasOwn(labels, code))
}

export function diagnosticText(value) {
  return validDiagnostics(value) ? value.map(code => labels[code]).join(' → ') : ''
}
