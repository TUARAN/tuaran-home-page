import { AUTOMATION_REGISTRY } from '../admin/adminOpsRegistry.js'
import { workflowIdFromAlertKey, workflowIdFromEntry } from '../automation/automationLastRun.js'
import { parseRssArticleKey, rssUpdateHref } from '../rss/rssUpdateCore.js'

export { isInteractionNotification } from './siteNotificationsCore.js'

export const NOTIFICATION_TYPE_META = {
  comment_reply: {
    category: 'interaction',
    typeLabel: '回复',
    actionLabel: '查看回复',
    fallbackHref: '/community',
  },
  content_comment: {
    category: 'interaction',
    typeLabel: '评论',
    actionLabel: '查看评论',
    fallbackHref: '/community',
  },
  content_like: {
    category: 'interaction',
    typeLabel: '点赞',
    actionLabel: '打开内容',
    fallbackHref: '/',
  },
  weekly_summary: {
    category: 'interaction',
    typeLabel: '周报',
    actionLabel: '打开周报',
    href: '/admin/content-weekly?days=7#notification-destination',
  },
  automation_monitor: {
    category: 'automation',
    typeLabel: '监控',
    actionLabel: '查看这次失败',
    fallbackHref: '/admin/ops',
  },
  rss_update: {
    category: 'rss',
    typeLabel: '订阅',
    actionLabel: '打开订阅源',
    fallbackHref: '/resources/rss',
  },
  paid_order: {
    category: 'interaction',
    typeLabel: '收款',
    actionLabel: '查看支付订单',
    fallbackHref: '/admin/pay',
  },
}

export function payOrderNoFromArticleKey(articleKey = '') {
  const parts = String(articleKey || '').split(':')
  if (parts[0] !== 'paid-order' || !parts[1]) return ''
  return parts[1]
}

export function notificationTypeMeta(type) {
  return NOTIFICATION_TYPE_META[type] || NOTIFICATION_TYPE_META.comment_reply
}

export function notificationTitle(type, actorName, articleKey = '') {
  const name = String(actorName || '').trim()
  if (type === 'content_like') return `${name || '有人'} 点赞了你的内容`
  if (type === 'content_comment') return `${name || '有人'} 评论了你的内容`
  if (type === 'weekly_summary') return '上周站点总结已生成'
  if (type === 'automation_monitor') {
    if (String(articleKey).startsWith('cloudflare-usage:')) return name || 'Cloudflare 用量预警'
    if (name.startsWith('Cloudflare 用量')) return name
    return name.startsWith('X 插件') ? `${name} 出现异常` : `${name || '自动化任务'} 运行失败`
  }
  if (type === 'rss_update') return `${name || '订阅源'} 有新更新`
  if (type === 'paid_order') {
    if (name === '支付成功') return '有一笔订单已支付'
    if (name === '新订单') return '有新订单待支付'
    if (name === '联系邮箱') return '买家已留联系邮箱'
    if (name === '下单失败') return '有一笔订单创建失败'
    return '支付订单有更新'
  }
  return `${name || '有人'} 回复了你`
}

export function notificationArticleTitle(type, actorName, resolvedTitle) {
  if (type === 'weekly_summary') return '站点周报'
  if (type === 'automation_monitor') return String(actorName || '自动化任务').trim()
  if (type === 'rss_update') return String(actorName || 'RSS').trim()
  if (type === 'paid_order') return String(actorName || '支付订单').trim()
  return String(resolvedTitle || '').trim()
}

export function automationMonitorHref(articleKey) {
  const key = String(articleKey || '')
  if (key.startsWith('extension:x:')) return '/admin/community-actions?tab=extension'
  if (key.startsWith('cloudflare-usage:')) return '/admin/site-health?tab=usage'
  const workflow = workflowIdFromAlertKey(articleKey)
  if (!workflow) return '/admin/ops'
  const item = AUTOMATION_REGISTRY.find((entry) => entry.id === workflow || workflowIdFromEntry(entry.entry) === workflow)
  if (!item?.id) return '/admin/ops'
  return `/admin/ops?task=${encodeURIComponent(item.id)}`
}

export function notificationHref({ type, articleKey, commentId, contentHref } = {}) {
  if (type === 'weekly_summary') {
    const week = /^system:weekly:(\d{4}-\d{2}-\d{2})$/.exec(articleKey)?.[1]
    if (week) return `/admin/content-weekly?week=${week}#notification-destination`
  }
  if (type === 'automation_monitor') return automationMonitorHref(articleKey)
  if (type === 'paid_order') {
    const orderNo = payOrderNoFromArticleKey(articleKey)
    return orderNo ? `/admin/pay?orderNo=${encodeURIComponent(orderNo)}` : '/admin/pay'
  }
  const meta = notificationTypeMeta(type)
  if (meta.href) return meta.href

  if (type === 'rss_update') {
    const { feedId, guid } = parseRssArticleKey(articleKey)
    const href = rssUpdateHref(feedId, guid)
    return feedId ? `${href}#rss-feed-${feedId}` : href
  }

  const pageHref = String(contentHref || '').trim().split('#')[0]
  if (!pageHref) return meta.fallbackHref || '/messages'

  if (type === 'content_like') return `${pageHref}#article-like`
  const id = Number(commentId) || 0
  return id > 0 ? `${pageHref}#comment-${id}` : `${pageHref}#comments`
}

export function notificationDestinationLabel(type, articleTitle, articleKey = '') {
  if (type === 'automation_monitor' && String(articleKey).startsWith('extension:x:')) return '打开插件台'
  if (type === 'automation_monitor' && String(articleKey).startsWith('cloudflare-usage:')) return '查看用量监控'
  const action = notificationTypeMeta(type).actionLabel
  const title = String(articleTitle || '').trim()
  if (!title) return action
  if (type === 'weekly_summary' || type === 'automation_monitor' || type === 'paid_order') return action
  return `${action} · ${title}`
}

export function presentNotification(row = {}, resolved = {}) {
  const type = row.type || 'comment_reply'
  const meta = notificationTypeMeta(type)
  const actorName = row.actor_user_name || ''
  const articleKey = row.article_key || ''
  const articleTitle = notificationArticleTitle(type, actorName, resolved.title)
  return {
    type,
    category: meta.category,
    typeLabel: meta.typeLabel,
    title: notificationTitle(type, actorName, articleKey),
    articleTitle,
    href: notificationHref({
      type,
      articleKey,
      commentId: row.comment_id,
      contentHref: resolved.href,
    }),
    destinationLabel: notificationDestinationLabel(type, articleTitle, row.article_key),
    messageExcerpt: row.message_excerpt || '',
  }
}
