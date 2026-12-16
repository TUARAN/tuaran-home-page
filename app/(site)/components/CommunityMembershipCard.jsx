'use client'

import Image from 'next/image'
import { useEffect, useMemo, useState } from 'react'
import {
  IconCheck,
  IconClock,
  IconFileInvoice,
  IconMail,
  IconReceipt,
  IconShieldCheck,
} from '@tabler/icons-react'

import {
  COMMUNITY_MEMBERSHIP,
  getCommunityCountdown,
  getCommunityPersonalServicePlan,
  getCommunityPlanPrice,
  getVisibleCommunityPlans,
  isCircleJoinPromoActive,
} from '../../../lib/auth/communityMembership'
import CommunityPayPanel from './CommunityPayPanel'

function ActivityCountdown({ countdown, promoActive }) {
  const lead = promoActive
    ? COMMUNITY_MEMBERSHIP.circleJoinPromo?.countdownLead || '限时免费加入，本轮开放剩余'
    : `主题圈年卡 ¥${COMMUNITY_MEMBERSHIP.plans[0].price}，本轮活动剩余`
  const parts = [
    ['天', countdown.days],
    ['时', countdown.hours],
    ['分', countdown.minutes],
    ['秒', countdown.seconds],
  ]

  return (
    <div className="community-membership-countdown" role="timer" aria-label={`本轮活动剩余 ${countdown.days} 天 ${countdown.hours} 小时 ${countdown.minutes} 分钟`}>
      <div className="community-membership-countdown-copy">
        <IconClock size={17} aria-hidden="true" />
        <span><strong>{lead}</strong></span>
      </div>
      <div className="community-membership-countdown-units" aria-hidden="true">
        {parts.map(([label, value]) => (
          <span key={label}><b>{String(value).padStart(2, '0')}</b>{label}</span>
        ))}
      </div>
    </div>
  )
}

function CircleJoinPromoPanel({ compact, id, topicName = '', countdown }) {
  const headline = COMMUNITY_MEMBERSHIP.circleJoinPromo?.headline || '限时免费加入'
  const label = topicName || '主题圈'

  return (
    <section id={id} className={`community-membership ${compact ? 'is-compact' : ''}`} aria-labelledby={id ? `${id}-title` : undefined}>
      <div className="community-membership-intro">
        <p className="community-kicker">LIMITED FREE</p>
        <div className="community-membership-title-row">
          <div>
            <h2 id={id ? `${id}-title` : undefined}>{headline}</h2>
            <p>三个已开放主题圈（X互动圈、小红书技术圈、掘金技术圈）本轮限时免费加入，确认方向后即可安排进群。</p>
          </div>
          <div className="community-membership-price" aria-label="限时免费加入">
            <strong>¥0</strong>
            <span>/本轮</span>
          </div>
        </div>

        {countdown ? <ActivityCountdown countdown={countdown} promoActive /> : null}

        <div className="community-membership-lists">
          <div>
            <h3>你会得到</h3>
            <ul>
              {COMMUNITY_MEMBERSHIP.benefits.map((item) => (
                <li key={item}><IconCheck size={15} aria-hidden="true" /><span>{item}</span></li>
              ))}
            </ul>
          </div>
          <div>
            <h3>先说清楚</h3>
            <ul>
              {COMMUNITY_MEMBERSHIP.circleBoundaries.map((item) => (
                <li key={item}><span className="community-membership-dot" aria-hidden="true" /><span>{item}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="community-membership-payment">
        <div className="community-membership-pay-head"><span>微信联系</span><strong>¥0</strong></div>
        <div className="community-membership-payment-qr">
          <Image
            src={COMMUNITY_MEMBERSHIP.ownerQr}
            alt="作者个人微信二维码"
            width={1074}
            height={1455}
            sizes={compact ? '180px' : '240px'}
            unoptimized
            className="h-full w-full object-contain"
          />
        </div>
        <p>微信号：{COMMUNITY_MEMBERSHIP.wechatId}。添加时注明想加入「{label}」或「圈子限时免费」。</p>
      </div>
    </section>
  )
}

function PersonalServiceCheckout({ plan, compact = false }) {
  const price = getCommunityPlanPrice(plan)
  const refundNote = COMMUNITY_MEMBERSHIP.personalService?.refundNote

  const steps = [
    {
      icon: IconReceipt,
      title: '在线支付',
      desc: `微信扫码付 ¥${price}，支付成功本页自动识别。`,
    },
    {
      icon: IconMail,
      title: '留下联系邮箱',
      desc: '支付成功页填写邮箱即可，无需登录；需要发票时一并说明抬头和税号。',
    },
    {
      icon: IconShieldCheck,
      title: '预约并交付',
      desc: refundNote
        ? `核对订单后邮件预约交流时间。${refundNote}`
        : '核对订单后邮件预约交流时间。',
    },
  ]

  return (
    <section
      className={`community-membership ${compact ? 'is-compact' : ''}`}
      aria-labelledby="community-personal-service-title"
    >
      <div className="community-membership-intro">
        <p className="community-kicker">PERSONAL SERVICE</p>
        <div className="community-membership-title-row">
          <div>
            <h2 id="community-personal-service-title">{plan.name}</h2>
            <p>{plan.description}</p>
          </div>
          <div className="community-membership-price" aria-label={`${plan.name} ${price} 元每${plan.period}`}>
            <strong>¥{price}</strong>
            <span>/{plan.period}</span>
          </div>
        </div>

        <ul className="mt-5 space-y-3">
          {plan.features.map((feature) => (
            <li key={feature} className="flex gap-2 text-sm leading-6 text-[var(--site-muted)]">
              <IconCheck size={15} className="mt-0.5 shrink-0 text-[var(--site-accent-strong)]" aria-hidden="true" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="community-membership-payment">
        <div className="community-membership-pay-head">
          <span>微信支付 · {plan.name}</span>
          <strong>¥{price}.00</strong>
        </div>
        <CommunityPayPanel key={plan.resourceKey} plan={plan} />
        <div className="community-membership-invoice">
          <IconFileInvoice size={16} aria-hidden="true" />
          <span><strong>支持开具电子发票</strong>{COMMUNITY_MEMBERSHIP.invoice}</span>
        </div>
      </div>

      <ol className="community-membership-steps">
        {steps.map((step, index) => {
          const StepIcon = step.icon
          return (
            <li key={step.title}>
              <span className="community-membership-step-number">{index + 1}</span>
              <StepIcon size={18} aria-hidden="true" />
              <div>
                <strong>{step.title}</strong>
                <p>{step.desc}</p>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="community-membership-contact is-email">
        <div className="community-membership-contact-copy">
          <strong>付款后留下邮箱</strong>
          <p>不用登录，也不用加微信。支付成功页会请你填写邮箱，站长按后台订单核对后通过邮件联系你。</p>
          <p>邮件里确认交流时间；需要退款时在 {COMMUNITY_MEMBERSHIP.personalService?.refundWithinDays || 3} 个自然日内回复订单号即可。</p>
        </div>
        <aside className="community-membership-contact-guide" aria-label="付款后邮件联系说明">
          <p className="community-membership-contact-guide-kicker">邮件里会确认</p>
          <blockquote>
            已收到「{plan.name}」的付款，请回复你想讨论的技术背景与问题清单，方便预约时间。
          </blockquote>
          <ul>
            <li>所选方案与订单号</li>
            <li>一对一交流时间</li>
            <li>发票抬头与税号（如需）</li>
          </ul>
        </aside>
      </div>
    </section>
  )
}

export default function CommunityMembershipCard({ compact = false, id, waitlist = false, topicName = '' }) {
  const visiblePlans = getVisibleCommunityPlans()
  const [selectedPlanId, setSelectedPlanId] = useState(visiblePlans[0]?.id || COMMUNITY_MEMBERSHIP.plans[0].id)
  const promoActive = isCircleJoinPromoActive()
  // 倒计时只在客户端刷新，避免 SSR 与 hydration 时刻不一致触发 React #418。
  const [countdown, setCountdown] = useState(null)

  useEffect(() => {
    const update = () => setCountdown(getCommunityCountdown())
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [])

  const selectedPlan = useMemo(
    () => visiblePlans.find((plan) => plan.id === selectedPlanId) || visiblePlans[0] || COMMUNITY_MEMBERSHIP.plans[0],
    [selectedPlanId, visiblePlans],
  )
  const selectedPrice = getCommunityPlanPrice(selectedPlan)

  if (!waitlist && promoActive) {
    const personalPlan = getCommunityPersonalServicePlan()

    return (
      <div className="grid gap-6">
        <CircleJoinPromoPanel compact={compact} id={id} topicName={topicName} countdown={countdown} />
        {personalPlan ? <PersonalServiceCheckout plan={personalPlan} compact={compact} /> : null}
      </div>
    )
  }

  if (waitlist) {
    return (
      <section id={id} className={`community-membership ${compact ? 'is-compact' : ''}`} aria-labelledby={id ? `${id}-title` : undefined}>
        <div className="community-membership-intro">
          <p className="community-kicker">WAITLIST</p>
          <div className="community-membership-title-row">
            <div>
              <h2 id={id ? `${id}-title` : undefined}>登记加入意向</h2>
              <p>{topicName || '这个主题圈'}正在筹备。先登记意向，确认开群时间、成员结构和服务安排后再付款。</p>
            </div>
          </div>
          <div className="community-membership-lists">
            <div>
              <h3>登记后会收到</h3>
              <ul>
                <li><IconCheck size={15} aria-hidden="true" /><span>开群时间与首批成员说明</span></li>
                <li><IconCheck size={15} aria-hidden="true" /><span>正式价格、服务周期与退出规则</span></li>
                <li><IconCheck size={15} aria-hidden="true" /><span>确认加入后再发送付款方式</span></li>
              </ul>
            </div>
            <div>
              <h3>当前无需付款</h3>
              <ul>
                <li><span className="community-membership-dot" aria-hidden="true" /><span>添加微信并注明想加入的主题</span></li>
                <li><span className="community-membership-dot" aria-hidden="true" /><span>简单介绍你的内容方向和希望解决的问题</span></li>
              </ul>
            </div>
          </div>
        </div>
        <div className="community-membership-payment">
          <div className="community-membership-pay-head"><span>微信登记</span><strong>¥0</strong></div>
          <div className="community-membership-payment-qr">
            <Image
              src={COMMUNITY_MEMBERSHIP.ownerQr}
              alt="作者个人微信二维码"
              width={1074}
              height={1455}
              sizes={compact ? '180px' : '240px'}
              unoptimized
              className="h-full w-full object-contain"
            />
          </div>
          <p>微信号：{COMMUNITY_MEMBERSHIP.wechatId}。添加时注明“{topicName || '主题圈'}候补”。</p>
        </div>
      </section>
    )
  }

  const steps = [
    {
      icon: IconReceipt,
      title: '选择方案并在线支付',
      desc: `选好方案后微信扫码付 ¥${selectedPrice}，支付成功本页自动识别。`,
    },
    {
      icon: IconMail,
      title: '留下联系邮箱',
      desc: '支付成功页填写邮箱即可，无需登录；需要发票时一并说明抬头和税号。',
    },
    {
      icon: IconShieldCheck,
      title: '核对后交付',
      desc: selectedPlan.id === 'personal-service'
        ? `核对订单后邮件预约交流时间。${COMMUNITY_MEMBERSHIP.personalService?.refundNote || ''}`
        : '核对订单后，按圈子所在平台邀请加入。',
    },
  ]

  return (
    <section id={id} className={`community-membership ${compact ? 'is-compact' : ''}`} aria-labelledby={id ? `${id}-title` : undefined}>
      <div className="community-membership-intro">
        <p className="community-kicker">MEMBERSHIP &amp; PERSONAL SERVICE</p>
        <div className="community-membership-title-row">
          <div>
            <h2 id={id ? `${id}-title` : undefined}>选择适合你的服务</h2>
            <p>从单个主题圈、全圈交流到一对一技术交流，按实际需要选择。</p>
          </div>
          <div className="community-membership-price" aria-label={`${selectedPlan.name} ${selectedPrice} 元每${selectedPlan.period}`}>
            <strong>¥{selectedPrice}</strong>
            <span>/{selectedPlan.period}</span>
          </div>
        </div>

        {countdown ? <ActivityCountdown countdown={countdown} promoActive={promoActive} /> : null}

        <div className="community-membership-plans" role="radiogroup" aria-label="选择圈子或个人服务方案">
          {visiblePlans.map((plan) => {
            const isSelected = plan.id === selectedPlan.id
            const price = getCommunityPlanPrice(plan)
            return (
              <button
                key={plan.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`community-membership-plan ${isSelected ? 'is-selected' : ''}`}
                onClick={() => setSelectedPlanId(plan.id)}
              >
                <span className="community-membership-plan-category">{plan.category}</span>
                <span className="community-membership-plan-head">
                  <strong>{plan.name}</strong>
                  <span>
                    <b>¥{price}</b>/{plan.period}
                  </span>
                </span>
                <span className="community-membership-plan-desc">{plan.description}</span>
                <span className="community-membership-plan-features">
                  {plan.features.map((feature) => (
                    <span key={feature}><IconCheck size={14} aria-hidden="true" />{feature}</span>
                  ))}
                </span>
              </button>
            )
          })}
        </div>

        <div className="community-membership-lists">
          <div>
            <h3>服务说明</h3>
            <ul>
              {COMMUNITY_MEMBERSHIP.benefits.map((item) => (
                <li key={item}><IconCheck size={15} aria-hidden="true" /><span>{item}</span></li>
              ))}
            </ul>
          </div>
          <div>
            <h3>先说清楚</h3>
            <ul>
              {COMMUNITY_MEMBERSHIP.boundaries.map((item) => (
                <li key={item}><span className="community-membership-dot" aria-hidden="true" /><span>{item}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="community-membership-payment">
        <div className="community-membership-pay-head">
          <span>微信支付 · {selectedPlan.name}</span>
          <strong>¥{selectedPrice}.00</strong>
        </div>
        <CommunityPayPanel key={selectedPlan.resourceKey} plan={selectedPlan} />
        <div className="community-membership-invoice">
          <IconFileInvoice size={16} aria-hidden="true" />
          <span><strong>支持开具电子发票</strong>{COMMUNITY_MEMBERSHIP.invoice}</span>
        </div>
      </div>

      <ol className="community-membership-steps">
        {steps.map((step, index) => {
          const StepIcon = step.icon
          return (
            <li key={step.title}>
              <span className="community-membership-step-number">{index + 1}</span>
              <StepIcon size={18} aria-hidden="true" />
              <div>
                <strong>{step.title}</strong>
                <p>{step.desc}</p>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="community-membership-contact is-email">
        <div className="community-membership-contact-copy">
          <strong>付款后留下邮箱</strong>
          <p>不用登录，也不用加微信。支付成功页会请你填写邮箱，站长按后台订单核对后通过邮件联系你。</p>
          <p>邮件里确认方案、进群方式或一对一交流时间；需要发票时回复抬头和税号即可。</p>
        </div>
        <aside className="community-membership-contact-guide" aria-label="付款后邮件联系说明">
          <p className="community-membership-contact-guide-kicker">邮件里会确认</p>
          <blockquote>
            已收到「{selectedPlan.name}」的付款，请回复你希望用于进群的账号昵称，方便邀请加入。
          </blockquote>
          <ul>
            <li>所选方案与订单号</li>
            <li>进群方式或交流时间</li>
            <li>发票抬头与税号（如需）</li>
          </ul>
          <div className="community-membership-contact-benefits">
            <p>当前方案包含</p>
            <ul>
              {selectedPlan.features.map((feature) => <li key={feature}>{feature}</li>)}
            </ul>
          </div>
        </aside>
      </div>
    </section>
  )
}
