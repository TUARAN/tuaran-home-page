import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { displayNameForUserId } from '../lib/auth/userDisplayName.js'
import {
  buildPayOrderExcerpt,
  payBuyerLabel,
  payOrderNotificationKey,
  payResourceLabel,
  presentPaidOrderExcerpt,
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

test('paid order excerpts show the buyer name and signature book title', async () => {
  const buyerId = 'acct_ea69841cab694aee2bef000000000000'
  const fun = displayNameForUserId(buyerId)
  assert.equal(payBuyerLabel(buyerId, '阿然'), '阿然')
  assert.equal(payBuyerLabel(buyerId), `${fun.emoji} ${fun.name}`)
  assert.doesNotMatch(payBuyerLabel(buyerId), /acct_/)

  const bookOrdersSource = await readFile(new URL('../lib/pay/bookOrders.mjs', import.meta.url), 'utf8')
  const signatureTitles = [
    ['seedance-guide', '《Seedance：电影级AI视频创作指南》'],
    ['llm-underlying-logic', '《AI大模型的底层逻辑》'],
    ['programmer-growth-notes', '《程序员成长手记》'],
  ]
  for (const [slug, title] of signatureTitles) {
    assert.equal(payResourceLabel(`signature:${slug}`), title)
    assert.match(bookOrdersSource, new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }

  assert.equal(
    buildPayOrderExcerpt({
      event: 'created',
      amountFen: 5280,
      resourceKey: 'signature:seedance-guide',
      userId: buyerId,
      buyerName: '阿然',
    }),
    '¥52.80 · 《Seedance：电影级AI视频创作指南》 待支付 · 阿然',
  )

  const stored = '¥52.80 · signature:seedance-guide 待支付 · acct_ea69841cab694aee2be'
  assert.equal(
    presentPaidOrderExcerpt('paid-order:T20260101120000abcd:created', stored, {
      amountFen: 5280,
      resourceKey: 'signature:seedance-guide',
      userId: buyerId,
      buyerName: '阿然',
    }),
    '¥52.80 · 《Seedance：电影级AI视频创作指南》 待支付 · 阿然',
  )
  assert.equal(
    presentPaidOrderExcerpt('paid-order:T20260101120000abcd:created', stored, null),
    stored,
  )
  assert.equal(
    presentPaidOrderExcerpt('paid-order:T20260101120000abcd:contact', '联系邮箱 buyer@example.com', {
      amountFen: 5280,
      resourceKey: 'signature:seedance-guide',
      userId: buyerId,
      buyerName: '阿然',
    }),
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
