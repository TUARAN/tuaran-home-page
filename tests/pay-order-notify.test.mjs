import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildPayOrderExcerpt,
  payOrderNotificationKey,
} from '../lib/site/siteNotificationsCore.js'
import {
  notificationHref,
  notificationTitle,
  presentNotification,
} from '../lib/site/siteNotificationsDisplay.js'

test('pay order notification keys are stable per order and event', () => {
  assert.equal(payOrderNotificationKey('AR-20260101-abc', 'paid'), 'paid-order:AR-20260101-abc:paid')
  assert.equal(payOrderNotificationKey('AR-20260101-abc', 'created'), 'paid-order:AR-20260101-abc:created')
})

test('paid order excerpts include amount and resource', () => {
  assert.match(
    buildPayOrderExcerpt({
      event: 'paid',
      amountFen: 100,
      resourceKey: 'gated:community:pro',
      userId: 'guest:abc',
    }),
    /¥1\.00.*已支付/,
  )
  assert.equal(
    buildPayOrderExcerpt({ event: 'contact', contactEmail: 'buyer@example.com' }),
    '联系邮箱 buyer@example.com',
  )
})

test('paid order notifications map to the admin pay console', () => {
  const item = presentNotification({
    type: 'paid_order',
    actor_user_name: '支付成功',
    article_key: 'paid-order:AR-99-1:paid',
    message_excerpt: '¥1.00 · gated:demo 已支付',
  })
  assert.equal(notificationTitle('paid_order', '支付成功'), '有一笔订单已支付')
  assert.equal(item.href, '/admin/pay?orderNo=AR-99-1')
  assert.equal(item.typeLabel, '收款')
  assert.equal(item.destinationLabel, '查看支付订单')
  assert.equal(
    notificationHref({ type: 'paid_order', articleKey: 'paid-order:AR-1:contact' }),
    '/admin/pay?orderNo=AR-1',
  )
})
