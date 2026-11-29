/**
 * 站内通知纯逻辑（无外部依赖，可单测）。
 * 与 lib/site/siteNotifications.js 保持同一套 key 与摘要口径。
 */

/** 自动化任务告警的通知去重 key：system:automation:<workflow>:<runId>。 */
export function automationAlertKey(workflow, runId) {
  const workflowId = String(workflow || 'unknown')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  const id = String(runId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
  return `system:automation:${workflowId || 'unknown'}:${id || 'unknown'}`
}

const INTERACTION_NOTIFICATION_TYPES = new Set(['comment_reply', 'content_comment', 'content_like'])

export function isInteractionNotification(type) {
  return INTERACTION_NOTIFICATION_TYPES.has(String(type || ''))
}

/** 告警摘要：任务名 + 状态 + 错误摘要 + 运行链接，控制在 160 字内。 */
/** 支付订单通知去重 key：paid-order:<orderNo>:<event> */
export function payOrderNotificationKey(orderNo, event) {
  const id = String(orderNo || '').trim().slice(0, 64)
  const kind = String(event || 'update').trim().slice(0, 24)
  if (!id || !kind) return ''
  return `paid-order:${id}:${kind}`
}

export function buildPayOrderExcerpt({
  event = '',
  amountFen = 0,
  resourceKey = '',
  userId = '',
  contactEmail = '',
} = {}) {
  const yuan = (Math.max(0, Number(amountFen) || 0) / 100).toFixed(2)
  const key = String(resourceKey || '').slice(0, 48)
  const buyer = String(userId || '').replace(/^guest:/, '游客 ').slice(0, 24)
  if (event === 'paid') return `¥${yuan} · ${key || '内容'} 已支付${buyer ? ` · ${buyer}` : ''}`.slice(0, 160)
  if (event === 'created') return `¥${yuan} · ${key || '内容'} 待支付${buyer ? ` · ${buyer}` : ''}`.slice(0, 160)
  if (event === 'contact') {
    const mail = String(contactEmail || '').slice(0, 64)
    return mail ? `联系邮箱 ${mail}` : '买家已留联系邮箱'
  }
  if (event === 'failed') return `¥${yuan} · ${key || '内容'} 下单失败`.slice(0, 160)
  return `${key || '订单'} · ${event}`.slice(0, 160)
}

export function buildAutomationAlertExcerpt({ taskName = '', status = 'failed', error = '', runUrl = '' } = {}) {
  const ok = ['ok', 'success'].includes(String(status || '').toLowerCase())
  const head = `${String(taskName || '自动化任务').slice(0, 30)} 运行${ok ? '成功' : '失败'}`
  const errText = String(error || '').trim().replace(/\s+/g, ' ').slice(0, 100)
  const urlText = String(runUrl || '').trim().slice(0, 90)
  const parts = [head]
  if (errText) parts.push(errText)
  if (urlText) parts.push(urlText)
  return parts.join('\n').slice(0, 160)
}
