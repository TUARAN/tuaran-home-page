import PageContainer from '../components/PageContainer'
import JsonLd from '../components/JsonLd'
import {
  GPT_CHECKED_DATE,
  GPT_FAQ,
  GPT_GO_PATH,
  GPT_METHODS,
  GPT_PATH,
  GPT_PLANS,
  GPT_STEPS,
} from '../../../lib/page-data/gptRecharge'

export const dynamic = 'force-static'

const SITE_URL = 'https://2aran.com'
const TITLE = 'GPT 代充 · ChatGPT Plus 国内开通方式与价格'
const DESCRIPTION =
  'ChatGPT Plus 在国内怎么开通：苹果礼品卡、虚拟信用卡、代充三种方式的价格、到账时间和风险对比。代充 Plus 卡密 128 元起，支付宝付款，订单进度可查。'

export const metadata = {
  title: `${TITLE}（2026 年 12 月更新）`,
  description: DESCRIPTION,
  keywords: ['GPT代充', 'ChatGPT代充', 'ChatGPT Plus代充', 'GPT Plus充值', 'ChatGPT Plus国内开通', 'ChatGPT Pro代充', 'GPT会员充值'],
  alternates: { canonical: GPT_PATH },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    siteName: '2aran.com',
    locale: 'zh_CN',
    title: TITLE,
    description: '三种开通方式的价格、到账时间和风险对比，代充 Plus 卡密 128 元起。',
    url: `${SITE_URL}${GPT_PATH}`,
  },
}

const JSON_LD = [
  {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: TITLE,
    description: DESCRIPTION,
    url: `${SITE_URL}${GPT_PATH}`,
    inLanguage: 'zh-CN',
    dateModified: `${GPT_CHECKED_DATE}T00:00:00+08:00`,
    author: { '@type': 'Person', name: 'TUARAN', url: `${SITE_URL}/about` },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: GPT_FAQ.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  },
]

function Cta({ children }) {
  return (
    <a
      href={GPT_GO_PATH}
      rel="sponsored nofollow noopener"
      target="_blank"
      className="mt-4 inline-block rounded-xl bg-[#10a37f] px-7 py-3.5 text-base font-semibold text-white no-underline transition hover:brightness-110"
      data-analytics-destination-id="gpt-referral"
    >
      {children}
    </a>
  )
}

const h2 = 'mt-12 border-t border-[var(--site-line)] pt-6 text-xl font-semibold text-[var(--site-ink)]'

export default function GptRechargePage() {
  return (
    <PageContainer width="narrow" className="py-8 text-[var(--site-ink)]">
      <JsonLd id="gpt-recharge-jsonld" data={JSON_LD} />

      <p className="rounded-md border border-[var(--site-line)] px-3 py-1.5 text-xs text-[var(--site-muted)]">
        广告 · 本页含推广链接，通过链接下单本站可能获得返佣，价格与直接访问相同。
      </p>

      <h1 className="mt-6 text-2xl font-bold leading-snug sm:text-3xl">GPT 代充：ChatGPT Plus 国内开通方式与价格</h1>
      <p className="mt-4 text-base leading-8">
        国内开通 ChatGPT Plus，门槛最低的是代充卡密：支付宝付款，<strong>Plus 卡密 128 元</strong>，不用海外信用卡，也不用交出账号密码。
      </p>
      <Cta>去逍遥世界下单 →</Cta>
      <p className="mt-2 text-xs text-[var(--site-muted)]">价格核对于 {GPT_CHECKED_DATE}，以下单页实时价格为准。</p>

      <h2 className={h2}>三种开通方式对比</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr className="bg-[var(--site-panel)]">
              {['方式', '需要准备', '付款', '门槛', '主要风险'].map((head) => (
                <th key={head} className="border border-[var(--site-line)] px-3 py-2 text-left font-semibold">{head}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GPT_METHODS.map((row) => (
              <tr key={row.name}>
                {[row.name, row.need, row.pay, row.bar, row.risk].map((cell, index) => (
                  <td key={index} className="border border-[var(--site-line)] px-3 py-2 align-top">{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className={h2}>逍遥世界有哪些套餐</h2>
      <div className="mt-4 grid gap-3">
        {GPT_PLANS.map((plan) => (
          <section key={plan.title} className="rounded-xl border border-[var(--site-line)] bg-[var(--site-panel)] px-5 py-4">
            <h3 className="text-base font-semibold">{plan.title}</h3>
            <p className="mt-1 text-sm leading-7">{plan.body}</p>
          </section>
        ))}
      </div>
      <Cta>查看全部套餐 →</Cta>

      <h2 className={h2}>卡密充值流程</h2>
      <ol className="mt-4 list-decimal space-y-1.5 pl-6 text-sm leading-7">
        {GPT_STEPS.map((step) => <li key={step}>{step}</li>)}
      </ol>

      <h2 className={h2}>常见问题</h2>
      <dl className="mt-4 space-y-5">
        {GPT_FAQ.map((item) => (
          <div key={item.q}>
            <dt className="text-base font-semibold">{item.q}</dt>
            <dd className="mt-1 text-sm leading-7">{item.a}</dd>
          </div>
        ))}
      </dl>

      <Cta>去逍遥世界下单 →</Cta>

      <p className="mt-12 text-xs leading-6 text-[var(--site-muted)]">
        代充为第三方服务，与 OpenAI 无关；使用前请自行阅读 OpenAI 服务条款并评估风险。整理：TUARAN · 更新于 {GPT_CHECKED_DATE}
      </p>
    </PageContainer>
  )
}
