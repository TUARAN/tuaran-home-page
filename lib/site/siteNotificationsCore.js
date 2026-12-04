/**
 * 站内通知纯逻辑（可单测）。
 * 与 lib/site/siteNotifications.js 保持同一套 key 与摘要口径。
 * 买家展示名复用 lib/auth/userDisplayName.js，与支付后台同一套昵称。
 */

import { displayNameForUserId } from '../auth/userDisplayName.js'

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

export function payOrderEventFromArticleKey(articleKey = '') {
  const parts = String(articleKey || '').split(':')
  if (parts[0] !== 'paid-order' || parts.length < 3) return ''
  return parts.slice(2).join(':')
}

/**
 * 签名版书名。与 lib/pay/bookOrders.mjs 的 SIGNATURE_BOOKS 对齐，
 * 不从那边引入，避免和通知写入形成循环依赖。
 */
const SIGNATURE_BOOK_TITLES = {
  'seedance-guide': '《Seedance：电影级AI视频创作指南》',
  'llm-underlying-logic': '《AI大模型的底层逻辑》',
  'programmer-growth-notes': '《程序员成长手记》',
}

export function payResourceLabel(resourceKey = '') {
  const key = String(resourceKey || '').trim()
  if (!key.startsWith('signature:')) return key
  const slug = key.slice('signature:'.length)
  return SIGNATURE_BOOK_TITLES[slug] || key
}

/** 站内姓名优先；没有姓名时用与支付后台相同的趣味昵称，不展示 acct_ / guest:。 */
export function payBuyerLabel(userId = '', storedName = '') {
  const name = String(storedName || '').trim()
  if (name) return name.slice(0, 40)
  const id = String(userId || '').trim()
  if (!id) return ''
  const display = displayNameForUserId(id)
  return `${display.emoji} ${display.name}`.trim()
}

export function buildPayOrderExcerpt({
  event = '',
  amountFen = 0,
  resourceKey = '',
  resourceLabel = '',
  userId = '',
  buyerName = '',
  contactEmail = '',
} = {}) {
  const yuan = (Math.max(0, Number(amountFen) || 0) / 100).toFixed(2)
  const key = String(resourceLabel || payResourceLabel(resourceKey) || '').slice(0, 80)
  const buyer = payBuyerLabel(userId, buyerName).slice(0, 40)
  if (event === 'paid') return `¥${yuan} · ${key || '内容'} 已支付${buyer ? ` · ${buyer}` : ''}`.slice(0, 160)
  if (event === 'created') return `¥${yuan} · ${key || '内容'} 待支付${buyer ? ` · ${buyer}` : ''}`.slice(0, 160)
  if (event === 'contact') {
    const mail = String(contactEmail || '').slice(0, 64)
    return mail ? `联系邮箱 ${mail}` : '买家已留联系邮箱'
  }
  if (event === 'failed') return `¥${yuan} · ${key || '内容'} 下单失败`.slice(0, 160)
  return `${key || '订单'} · ${event}`.slice(0, 160)
}

/**
 * 已入库的收款通知摘要里买家往往是截断的账号 ID。
 * 读的时候用订单上的完整 user_id 和书名重拼，查不到订单就保留原文。
 */
export function presentPaidOrderExcerpt(articleKey, excerpt, order) {
  const event = payOrderEventFromArticleKey(articleKey)
  if (!order || !event || event === 'contact') return String(excerpt || '')
  if (event !== 'paid' && event !== 'created' && event !== 'failed') return String(excerpt || '')
  return buildPayOrderExcerpt({
    event,
    amountFen: order.amountFen,
    resourceKey: order.resourceKey,
    userId: order.userId,
    buyerName: order.buyerName,
  })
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
