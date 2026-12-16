import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  COMMUNITY_MEMBERSHIP,
  getCommunityCountdown,
  getCommunityPlanPrice,
  getCommunityPlanResourceKey,
  getPayableCommunityPlans,
  getVisibleCommunityPlans,
  isCircleJoinPromoActive,
} from '../lib/auth/communityMembership.js'

const membershipCard = await readFile(new URL('../app/(site)/components/CommunityMembershipCard.jsx', import.meta.url), 'utf8')
const payPanel = await readFile(new URL('../app/(site)/components/CommunityPayPanel.jsx', import.meta.url), 'utf8')
const unlockPanel = await readFile(new URL('../app/(site)/components/PayUnlockPanel.jsx', import.meta.url), 'utf8')

test('community membership exposes distinct circle and personal service tiers', () => {
  assert.deepEqual(
    COMMUNITY_MEMBERSHIP.plans.map(({ id, price }) => [id, price]),
    [
      ['topic-circle', 0],
      ['all-circles', 199],
      ['personal-service', 699],
    ],
  )
  assert.match(COMMUNITY_MEMBERSHIP.invoice, /发票/)
})

test('circle join promo keeps circles free and leaves one-on-one as the only paid plan', () => {
  assert.equal(isCircleJoinPromoActive(), true)
  const plan = COMMUNITY_MEMBERSHIP.plans[0]

  assert.equal(getCommunityPlanPrice(plan), 0)
  assert.deepEqual(
    getVisibleCommunityPlans().map(({ id }) => id),
    ['topic-circle'],
  )
  assert.deepEqual(
    getPayableCommunityPlans().map(({ id, price }) => [id, price]),
    [['personal-service', 699]],
  )
  assert.match(COMMUNITY_MEMBERSHIP.personalService?.refundNote || '', /3.*自然日.*全额退款/)
})

test('each plan maps to its own xunhupay resource key', () => {
  assert.deepEqual(
    COMMUNITY_MEMBERSHIP.plans.map((plan) => [plan.price, getCommunityPlanResourceKey(plan)]),
    [
      [0, 'community:topic-circle'],
      [199, 'community:all-circles'],
      [699, 'community:personal-service'],
    ],
  )
  assert.equal(getCommunityPlanResourceKey({}), '')
  for (const plan of COMMUNITY_MEMBERSHIP.plans) {
    assert.match(getCommunityPlanResourceKey(plan), /^community:[a-z-]+$/)
  }
})

test('membership card uses limited-free promo panel while circle join promo is active', () => {
  assert.match(membershipCard, /限时免费加入/)
  assert.match(membershipCard, /CircleJoinPromoPanel/)
  assert.match(membershipCard, /PersonalServiceCheckout/)
  assert.match(membershipCard, /personalService\?\.refundNote/)
  assert.match(membershipCard, /promoActive/)
})

test('membership card still wires xunhupay for paid mode', () => {
  assert.match(membershipCard, /CommunityPayPanel/)
  assert.match(membershipCard, /微信支付/)
  assert.doesNotMatch(membershipCard, /getCommunityPaymentQr/)
  assert.doesNotMatch(membershipCard, /paymentQrAlipay/)
  assert.doesNotMatch(membershipCard, /扫码支付固定金额/)
  assert.doesNotMatch(membershipCard, /发送付款截图/)
})

test('membership card collects an email instead of asking buyers to add WeChat', () => {
  assert.match(membershipCard, /付款后留下邮箱/)
  assert.match(membershipCard, /留下联系邮箱/)
  assert.match(membershipCard, /is-email/)
  assert.doesNotMatch(membershipCard, /付款后添加作者微信/)
  assert.doesNotMatch(membershipCard, /添加时这样说/)
  assert.doesNotMatch(membershipCard, /写清微信昵称/)
})

test('pay panel lets guests pay and collects an email after payment', () => {
  assert.match(payPanel, /\/api\/pay\/create/)
  assert.match(payPanel, /\/api\/pay\/status/)
  assert.match(payPanel, /\/api\/pay\/contact/)
  assert.match(payPanel, /resourceKey/)
  assert.match(payPanel, /支付成功/)
  assert.match(payPanel, /type="email"/)
  assert.match(payPanel, /提交邮箱/)
  assert.doesNotMatch(payPanel, /付款截图/)
  // 免登录：不再跳登录页，也不再依赖账号解锁记录
  assert.doesNotMatch(payPanel, /\/login\?returnTo=/)
  assert.doesNotMatch(payPanel, /useSessionAccount/)
  assert.doesNotMatch(payPanel, /\/api\/points\/unlock/)
  assert.doesNotMatch(payPanel, /加作者微信/)
})

test('public payment copy names only the signed WeChat channel', () => {
  // 本站虎皮椒只签约了微信通道；支付宝需单独签约，付款页也不该露出中间通道品牌。
  for (const source of [membershipCard, payPanel, unlockPanel]) {
    assert.doesNotMatch(source, /支付宝/)
    assert.doesNotMatch(source, /虎皮椒/)
  }
  assert.match(payPanel, /微信扫码/)
  assert.match(unlockPanel, /微信扫码支付/)
})

test('seven-day countdown starts a new cycle at each boundary', () => {
  const start = new Date(COMMUNITY_MEMBERSHIP.activity.cycleStartsAt).getTime()
  const cycle = COMMUNITY_MEMBERSHIP.activity.cycleDays * 86400000

  assert.deepEqual(getCommunityCountdown(start), { days: 7, hours: 0, minutes: 0, seconds: 0 })
  assert.deepEqual(getCommunityCountdown(start + cycle - 1000), { days: 0, hours: 0, minutes: 0, seconds: 1 })
  assert.deepEqual(getCommunityCountdown(start + cycle), { days: 7, hours: 0, minutes: 0, seconds: 0 })
})
