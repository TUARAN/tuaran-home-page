/**
 * 付费订单：创建、回调落地、补单、查询。
 *
 * 与燃币共用 resource_unlocks 一张权益表，靠 source 区分来源：
 *   ranbi  燃币解锁（由 lib/ledger/points.js 写入）
 *   paid   现金支付（由本文件写入，cost_points 记 0）
 *   admin  站长补单（同上）
 * 这样 isUnlocked / 评论区 / 相关阅读只需要判断一组 key，不必分叉。
 */

import { isUnlocked } from '../ledger/points.js'
import { grantEntitlement } from './settle.mjs'
import {
  createPayment,
  fenToYuan,
  isConfigured,
  notifyOrderNo,
  notifyPaid,
  readGatewayConfig,
  verifySign,
} from './gateways/xunhupay.js'
import { canReuseOrder, isAmountMatch, newOrderNo, normalizeResourceKey } from './rules.mjs'
import { resolvePayClientMode, shapePaymentForClient } from './clientMode.mjs'
import {
  isSignatureResourceKey,
  markBookOrderPaid,
  slugFromResourceKey,
} from './bookOrders.mjs'
import { createPaidOrderNotification } from '../site/siteNotifications.js'

export const ORDER_STATUS = {
  pending: 'pending',
  paid: 'paid',
  closed: 'closed',
  failed: 'failed',
}

/** 读现金价：只认 gated_resources 显式配置，不做前缀回退（没配就是不能买） */
export async function readPriceFen(db, resourceKey) {
  const key = normalizeResourceKey(resourceKey)
  if (!db || !key) return 0
  const row = await db
    .prepare('SELECT price_fen FROM gated_resources WHERE resource_key = ?1')
    .bind(key)
    .first()
  return Math.max(0, Math.trunc(Number(row?.price_fen || 0)))
}

/**
 * 创建支付订单。
 * @returns {Promise<{ok:boolean, orderNo?:string, qrCode?:string, payUrl?:string, amountFen?:number, alreadyUnlocked?:boolean, error?:string, raw?:unknown}>}
 */
function withClientFields(payload, clientMode) {
  const shaped = shapePaymentForClient(clientMode, payload)
  return { ...payload, ...shaped }
}

/**
 * #937：订单首次来源单独写，迁移 0171 未执行时列不存在，UPDATE 失败只跳过归因，不影响下单。
 * 复用的旧订单不改来源，保持首次下单时的口径。
 */
export async function recordOrderAttribution(db, orderNo, attribution) {
  if (!db || !orderNo || !attribution?.source) return false
  try {
    await db
      .prepare(
        `UPDATE paid_orders SET entry_source = ?2, entry_medium = ?3, entry_campaign = ?4, entry_path = ?5, entry_at = ?6
          WHERE out_trade_no = ?1`
      )
      .bind(orderNo, attribution.source, attribution.medium || '', attribution.campaign || '', attribution.path || '', attribution.at || null)
      .run()
    return true
  } catch {
    return false
  }
}

export async function createPaidOrder(
  db,
  {
    userId,
    resourceKey,
    title,
    clientIp,
    returnTo = '',
    clientMode: requestedClientMode = '',
    userAgent = '',
    attribution = null,
    config = readGatewayConfig(),
    now = Date.now(),
  } = {}
) {
  const clientMode = resolvePayClientMode({ requested: requestedClientMode, userAgent })
  const key = normalizeResourceKey(resourceKey)
  const id = String(userId || '').trim()
  if (!db || !id) return { ok: false, error: 'UNAUTHORIZED' }
  if (!key) return { ok: false, error: 'INVALID_RESOURCE' }
  if (!isConfigured(config)) return { ok: false, error: 'GATEWAY_NOT_CONFIGURED' }

  if (await isUnlocked(db, id, key)) return { ok: false, error: 'ALREADY_UNLOCKED' }
  const priceFen = await readPriceFen(db, key)
  if (priceFen <= 0) return { ok: false, error: 'PRICE_NOT_SET' }

  // 30 分钟内同一用户同一内容复用未支付订单，避免重复生成二维码
  const recent = await db
    .prepare(
      `SELECT out_trade_no, qr_code_url, pay_url, created_at FROM paid_orders
        WHERE user_id = ?1 AND resource_key = ?2 AND status = 'pending'
        ORDER BY created_at DESC LIMIT 1`
    )
    .bind(id, key)
    .first()
  if (
    canReuseOrder({
      createdAt: recent?.created_at,
      now,
      status: recent?.status || 'pending',
      hasQrCode: recent?.qr_code_url,
      hasPayUrl: recent?.pay_url,
      clientMode,
    })
  ) {
    await db
      .prepare(`UPDATE paid_orders SET client_mode = ?2 WHERE out_trade_no = ?1`)
      .bind(recent.out_trade_no, clientMode)
      .run()
      .catch(() => {})
    return {
      ok: true,
      ...withClientFields(
        {
          orderNo: recent.out_trade_no,
          amountFen: priceFen,
          reused: true,
          qrCode: recent.qr_code_url,
          payUrl: recent.pay_url || '',
        },
        clientMode
      ),
    }
  }

  const orderNo = newOrderNo(now)
  await db
    .prepare(
      `INSERT INTO paid_orders (out_trade_no, user_id, resource_key, amount_fen, channel, status, created_at, client_mode)
       VALUES (?1, ?2, ?3, ?4, 'xunhupay', 'pending', ?5, ?6)`
    )
    .bind(orderNo, id, key, priceFen, now, clientMode)
    .run()
  await recordOrderAttribution(db, orderNo, attribution)

  const notifyUrl = `${config.notifyBase}/api/pay/notify`
  // 游客也能下单，付完不能跳回需要登录的 /account；优先用下单页作为返回地址
  const returnUrl = returnTo
    ? `${config.notifyBase}${returnTo}`
    : `${config.notifyBase}/account?order=${orderNo}`
  const payment = await createPayment({
    orderNo,
    amountFen: priceFen,
    title,
    notifyUrl,
    returnUrl,
    clientIp,
    config,
  })

  if (!payment.ok) {
    await db
      .prepare(`UPDATE paid_orders SET status = 'failed' WHERE out_trade_no = ?1`)
      .bind(orderNo)
      .run()
    void createPaidOrderNotification(db, {
      event: 'failed',
      orderNo,
      resourceKey: key,
      amountFen: priceFen,
      userId: id,
      createdAt: now,
    }).catch(() => {})
    return { ok: false, error: payment.error || 'GATEWAY_FAILED', raw: payment.raw }
  }

  await db
    .prepare(
      `UPDATE paid_orders
          SET qr_code_url = ?2, pay_url = ?3, gateway_order_id = ?4
        WHERE out_trade_no = ?1`
    )
    .bind(orderNo, payment.qrCode || '', payment.payUrl || '', String(payment.orderId || ''))
    .run()

  void createPaidOrderNotification(db, {
    event: 'created',
    orderNo,
    resourceKey: key,
    amountFen: priceFen,
    userId: id,
    createdAt: now,
  }).catch(() => {})

  return {
    ok: true,
    ...withClientFields(
      {
        orderNo,
        amountFen: priceFen,
        qrCode: payment.qrCode,
        payUrl: payment.payUrl,
      },
      clientMode
    ),
  }
}

/**
 * 回调落地：验签 → 金额校验 → 幂等流转 → 写权益。
 * @returns {Promise<{ok:boolean, error?:string, orderNo?:string}>}
 */
export async function applyNotify(db, payload, { config = readGatewayConfig(), now = Date.now(), channel = 'xunhupay' } = {}) {
  if (!verifySign(payload, config.secret)) return { ok: false, error: 'INVALID_SIGN' }
  if (config.appid && payload.appid && String(payload.appid) !== config.appid) {
    return { ok: false, error: 'APPID_MISMATCH' }
  }
  if (!notifyPaid(payload)) return { ok: false, error: 'NOT_PAID' }

  const orderNo = notifyOrderNo(payload)
  if (!orderNo) return { ok: false, error: 'ORDER_NO_MISSING' }

  const order = await db
    .prepare(
      `SELECT out_trade_no, user_id, resource_key, amount_fen, status
         FROM paid_orders WHERE out_trade_no = ?1`
    )
    .bind(orderNo)
    .first()
  if (!order) return { ok: false, error: 'ORDER_NOT_FOUND' }

  // 金额必须与下单一致，防止改价（1 分钱下单换 10 元内容）
  if (!isAmountMatch(order.amount_fen, payload.total_fee)) {
    return { ok: false, error: 'AMOUNT_MISMATCH', expected: order.amount_fen, got: String(payload.total_fee || '') }
  }

  const transactionId = String(payload.transaction_id || payload.open_order_id || payload.trade_no || '')
  const updated = await db
    .prepare(
      `UPDATE paid_orders
          SET status = 'paid', paid_at = ?2, transaction_id = ?3,
              notify_count = notify_count + 1, raw_notify = ?4, channel = ?5
        WHERE out_trade_no = ?1 AND status != 'paid'`
    )
    .bind(orderNo, now, transactionId, JSON.stringify(payload).slice(0, 2000), channel)
    .run()

  // 已 paid 也要补权益（此前可能因异常漏写）
  if (!(Number(updated?.meta?.changes || 0) > 0)) {
    await db.prepare(`UPDATE paid_orders SET notify_count = notify_count + 1 WHERE out_trade_no = ?1`).bind(orderNo).run()
  }

  // 签名版实体书不写数字权益，改为 book_orders 状态流转（待填收货信息）
  if (isSignatureResourceKey(order.resource_key)) {
    await markBookOrderPaid(db, {
      orderNo,
      bookSlug: slugFromResourceKey(order.resource_key),
      now,
    })
  } else {
    await grantEntitlement(db, {
      userId: order.user_id,
      resourceKey: order.resource_key,
      orderNo,
      source: 'paid',
      now,
    })
  }

  if (Number(updated?.meta?.changes || 0) > 0) {
    void createPaidOrderNotification(db, {
      event: 'paid',
      orderNo,
      resourceKey: order.resource_key,
      amountFen: order.amount_fen,
      userId: order.user_id,
      createdAt: now,
    }).catch(() => {})
  }

  return { ok: true, orderNo, firstTime: Number(updated?.meta?.changes || 0) > 0 }
}

/** 站长补单：不依赖回调，直接写权益 */
export async function grantPaidOrder(db, outTradeNo, { now = Date.now(), note = 'manual' } = {}) {
  const orderNo = String(outTradeNo || '').trim()
  if (!db || !orderNo) return { ok: false, error: 'INVALID_ORDER' }
  const order = await db
    .prepare(`SELECT out_trade_no, user_id, resource_key, status FROM paid_orders WHERE out_trade_no = ?1`)
    .bind(orderNo)
    .first()
  if (!order) return { ok: false, error: 'ORDER_NOT_FOUND' }

  await db
    .prepare(
      `UPDATE paid_orders
          SET status = 'paid', paid_at = COALESCE(paid_at, ?2), transaction_id = COALESCE(transaction_id, ?3)
        WHERE out_trade_no = ?1 AND status != 'paid'`
    )
    .bind(orderNo, now, note)
    .run()

  if (isSignatureResourceKey(order.resource_key)) {
    await markBookOrderPaid(db, {
      orderNo,
      bookSlug: slugFromResourceKey(order.resource_key),
      now,
    })
  } else {
    await grantEntitlement(db, {
      userId: order.user_id,
      resourceKey: order.resource_key,
      orderNo,
      source: 'admin',
      now,
    })
  }

  return { ok: true, orderNo, resourceKey: order.resource_key, userId: order.user_id }
}

/** 本人订单状态（供前端轮询；只暴露必要字段） */
export async function getPaidOrderForUser(db, outTradeNo, userId) {
  const orderNo = String(outTradeNo || '').trim()
  const id = String(userId || '').trim()
  if (!db || !orderNo || !id) return null
  const row = await db
    .prepare(
      `SELECT out_trade_no, resource_key, amount_fen, status, qr_code_url, pay_url, paid_at, created_at
         FROM paid_orders WHERE out_trade_no = ?1 AND user_id = ?2`
    )
    .bind(orderNo, id)
    .first()
  if (!row) return null
  return {
    orderNo: row.out_trade_no,
    resourceKey: row.resource_key,
    amountFen: Number(row.amount_fen || 0),
    amountLabel: fenToYuan(row.amount_fen),
    status: row.status,
    qrCode: row.qr_code_url || '',
    payUrl: row.pay_url || '',
    paidAt: row.paid_at || null,
    createdAt: Number(row.created_at || 0),
    unlocked: row.status === 'paid' || (await isUnlocked(db, id, row.resource_key)),
  }
}

/**
 * 支付后留联系邮箱：允许覆盖，填错时能改。
 * 列由 0136 迁移添加；未执行迁移时明确报错，不影响支付主链路。
 */
export async function setOrderContactEmail(db, outTradeNo, email, now = Date.now()) {
  const orderNo = String(outTradeNo || '').trim()
  if (!db || !orderNo || !email) return { ok: false, error: 'INVALID_CONTACT' }
  try {
    await db
      .prepare(
        `UPDATE paid_orders SET contact_email = ?2, contact_email_at = ?3
          WHERE out_trade_no = ?1`
      )
      .bind(orderNo, email, now)
      .run()
    const meta = await db
      .prepare(
        `SELECT resource_key, amount_fen, user_id FROM paid_orders WHERE out_trade_no = ?1 LIMIT 1`,
      )
      .bind(orderNo)
      .first()
    void createPaidOrderNotification(db, {
      event: 'contact',
      orderNo,
      resourceKey: meta?.resource_key,
      amountFen: meta?.amount_fen,
      userId: meta?.user_id,
      contactEmail: email,
      createdAt: now,
    }).catch(() => {})
    return { ok: true }
  } catch {
    return { ok: false, error: 'CONTACT_UNAVAILABLE' }
  }
}

/** 后台订单列表 */
export async function listPaidOrders(db, { status = '', limit = 100 } = {}) {
  const capped = Math.min(500, Math.max(1, Number(limit) || 100))
  const stmt = status
    ? db
        .prepare(
          `SELECT * FROM paid_orders WHERE status = ?1 ORDER BY created_at DESC LIMIT ?2`
        )
        .bind(String(status), capped)
    : db.prepare(`SELECT * FROM paid_orders ORDER BY created_at DESC LIMIT ?1`).bind(capped)
  const result = await stmt.all()
  return result?.results || []
}
