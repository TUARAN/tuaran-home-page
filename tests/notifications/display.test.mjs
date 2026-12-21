import assert from 'node:assert/strict'
import test from 'node:test'

import {
  isInteractionNotification,
  notificationDestinationLabel,
  notificationHref,
  notificationTitle,
  presentNotification,
} from '../../lib/site/siteNotificationsDisplay.js'
import { notificationOpenHref } from '../../lib/site/notificationNavigation.js'

test('notification links carry the notification id without losing query or anchor', () => {
  assert.equal(
    notificationOpenHref('/resources/rss?feed=v2ex#rss-feed-v2ex', 42),
    '/resources/rss?feed=v2ex&notification=42#rss-feed-v2ex'
  )
  assert.equal(notificationOpenHref('/articles/hello#comment-9', 8), '/articles/hello?notification=8#comment-9')
})

test('interaction notifications jump to the content comment, not the inbox', () => {
  assert.equal(
    notificationHref({
      type: 'comment_reply',
      commentId: 42,
      contentHref: '/articles/hello',
    }),
    '/articles/hello#comment-42'
  )
  assert.equal(
    notificationHref({
      type: 'content_comment',
      commentId: 0,
      contentHref: '/articles/hello',
    }),
    '/articles/hello#comments'
  )
  assert.equal(
    notificationHref({
      type: 'content_like',
      contentHref: '/articles/hello',
    }),
    '/articles/hello#article-like'
  )
})

test('broken content keys still land on a real page per type', () => {
  assert.equal(notificationHref({ type: 'comment_reply' }), '/community')
  assert.equal(notificationHref({ type: 'content_like' }), '/')
  assert.equal(notificationHref({ type: 'weekly_summary' }), '/admin/content-weekly?days=7#notification-destination')
  assert.equal(notificationHref({ type: 'automation_monitor' }), '/admin/ops')
  assert.equal(notificationHref({ type: 'rss_update' }), '/resources/rss')
})

test('automation failures open the matching ops task', () => {
  assert.equal(
    notificationHref({
      type: 'automation_monitor',
      articleKey: 'system:automation:pages-deploy-alert:CloudflarePages-tuaran-abc123',
    }),
    '/admin/ops?task=pages-deploy-alert',
  )
})

test('X extension alerts open plugin monitoring', () => {
  const item = presentNotification({
    type: 'automation_monitor',
    actor_user_name: 'X 插件 · 时间线回复',
    article_key: 'extension:x:device-x-001:timeline-reply:x-transient-error',
    message_excerpt: 'X 页面提示临时错误',
  })
  assert.equal(item.title, 'X 插件 · 时间线回复 出现异常')
  assert.equal(item.href, '/admin/community-actions?tab=extension')
  assert.equal(item.category, 'automation')
  assert.equal(item.destinationLabel, '打开插件台')
})

test('Cloudflare usage alerts open the usage monitor', () => {
  const item = presentNotification({
    type: 'automation_monitor',
    actor_user_name: 'Cloudflare 用量 · D1 读取行数 达 80%',
    article_key: 'cloudflare-usage:2026-10-28:d1-read:warn',
    message_excerpt: 'D1 读取行数 超过 80%',
  })
  assert.equal(item.title, 'Cloudflare 用量 · D1 读取行数 达 80%')
  assert.equal(item.href, '/admin/site-health?tab=usage')
  assert.equal(item.destinationLabel, '查看用量监控')
})

test('RSS updates open the matching feed card', () => {
  assert.equal(
    notificationHref({
      type: 'rss_update',
      articleKey: 'rss:v2ex-newsletter:guid-1',
    }),
    '/resources/rss?feed=v2ex-newsletter&entry=guid-1#rss-feed-v2ex-newsletter'
  )
})

test('titles and destinations stay distinct so the row is scannable', () => {
  assert.equal(notificationTitle('comment_reply', '阿然'), '阿然 回复了你')
  assert.equal(
    notificationDestinationLabel('comment_reply', '一篇调研'),
    '查看回复 · 一篇调研'
  )
  assert.equal(notificationDestinationLabel('weekly_summary', '站点周报'), '打开周报')
  assert.equal(notificationDestinationLabel('automation_monitor', 'RSS 轮询'), '查看这次失败')
})

test('paid order updates open admin pay console with order hint', () => {
  const item = presentNotification({
    type: 'paid_order',
    actor_user_name: '新订单',
    article_key: 'paid-order:AR-new-2:created',
    message_excerpt: '¥3.00 · gated:plan 待支付',
  })
  assert.equal(item.title, '有新订单待支付')
  assert.equal(item.href, '/admin/pay?orderNo=AR-new-2')
  assert.equal(item.category, 'interaction')
  assert.equal(isInteractionNotification(item.type), false)
})

test('presentNotification fills type label, href and destination together', () => {
  const item = presentNotification(
    {
      type: 'content_comment',
      actor_user_name: '访客甲',
      article_key: 'article:hello',
      comment_id: 9,
      message_excerpt: '写得清楚',
    },
    { title: '你好', href: '/articles/hello' }
  )
  assert.equal(item.typeLabel, '评论')
  assert.equal(item.title, '访客甲 评论了你的内容')
  assert.equal(item.href, '/articles/hello#comment-9')
  assert.equal(item.destinationLabel, '查看评论 · 你好')
  assert.equal(item.messageExcerpt, '写得清楚')
  assert.equal(isInteractionNotification(item.type), true)
  assert.equal(isInteractionNotification('rss_update'), false)
  assert.equal(isInteractionNotification('automation_monitor'), false)
})

test('weekly notification carries its original Monday through the open link', () => {
  const row = presentNotification({ type: 'weekly_summary', article_key: 'system:weekly:2026-12-14' }, {})
  assert.equal(notificationOpenHref(row.href, 21), '/admin/content-weekly?week=2026-12-14&notification=21#notification-destination')
})
