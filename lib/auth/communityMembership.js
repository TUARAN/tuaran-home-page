import { WECHAT_CONTACT } from '../site/contactChannels.js'

export const COMMUNITY_MEMBERSHIP = {
  paymentQr: '/donate-wechat.jpg',
  ownerQr: '/qrcode-wechat.jpg',
  wechatId: WECHAT_CONTACT.value,
  paymentNote: '所选方案 + 你的微信昵称',
  /** 主题圈限时免费加入；关闭后恢复下方 plan 标价与在线支付。 */
  circleJoinPromo: {
    active: true,
    headline: '限时免费加入',
    countdownLead: '限时免费加入，本轮开放剩余',
    heroStat: '限时免费',
    heroStatHint: '加入主题圈',
  },
  activity: {
    cycleStartsAt: '2026-10-07T23:59:59+08:00',
    cycleDays: 7,
  },
  plans: [
    {
      id: 'topic-circle',
      category: '圈子服务',
      name: '主题圈年卡',
      resourceKey: 'community:topic-circle',
      price: 0,
      period: '年',
      description: '适合先从一个明确主题开始交流。',
      features: [
        '进入 1 个已开放主题圈',
        '获取圈内工具、案例与实操分享',
        '参与选题、作品和账号交流',
      ],
    },
    {
      id: 'all-circles',
      category: '进阶圈子服务',
      name: '全圈通行',
      resourceKey: 'community:all-circles',
      price: 199,
      period: '年',
      description: '适合同时经营多个平台或内容方向。',
      features: [
        '进入全部现有主题圈子',
        '有效期内可加入新开放的主题圈',
        '优先参与小范围线上交流',
      ],
    },
    {
      id: 'personal-service',
      category: '个人服务',
      name: '一对一梳理',
      resourceKey: 'community:personal-service',
      price: 699,
      period: '次',
      description: '适合需要针对具体问题一起拆解的人。',
      features: [
        '含 1 年全圈通行权益',
        '1 次 60 分钟线上交流',
        '会后问题清单与行动建议',
      ],
    },
  ],
  benefits: [
    '掘金技术圈在微信，小红书技术圈在小红书，X互动圈在 X',
    '获取圈内分享的工具、案例、复盘与实操经验',
    '参与选题、作品和账号的具体反馈',
  ],
  boundaries: [
    '圈子服务是交流社群，不是课程、训练营或收益承诺',
    '个人服务按所选方案交付，不承诺代运营或结果指标',
    '广告、刷量、骚扰和交换账号密码会被移出群聊',
  ],
  invoice: '付款后提供发票抬头和税号即可。',
}

export function isCircleJoinPromoActive() {
  return Boolean(COMMUNITY_MEMBERSHIP.circleJoinPromo?.active)
}

export function getVisibleCommunityPlans() {
  if (isCircleJoinPromoActive()) {
    return COMMUNITY_MEMBERSHIP.plans.filter((plan) => plan.id === 'topic-circle')
  }
  return COMMUNITY_MEMBERSHIP.plans
}

export function getCommunityPlanPrice(plan) {
  return plan?.price ?? 0
}

/**
 * 方案的虎皮椒支付标识。价格由 D1 gated_resources.price_fen 决定（单位：分），
 * 与展示用的 plan.price 分开，改价走后台「内容定价」，避免改代码重新部署。
 */
export function getCommunityPlanResourceKey(plan) {
  return plan?.resourceKey || ''
}

export function getCommunityCountdown(now = Date.now()) {
  const start = new Date(COMMUNITY_MEMBERSHIP.activity.cycleStartsAt).getTime()
  const duration = COMMUNITY_MEMBERSHIP.activity.cycleDays * 86400000
  const elapsed = ((now - start) % duration + duration) % duration
  const remaining = duration - elapsed

  return {
    days: Math.floor(remaining / 86400000),
    hours: Math.floor((remaining / 3600000) % 24),
    minutes: Math.floor((remaining / 60000) % 60),
    seconds: Math.floor((remaining / 1000) % 60),
  }
}
