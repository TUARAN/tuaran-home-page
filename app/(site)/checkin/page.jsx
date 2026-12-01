import Link from 'next/link'
import { headers } from 'next/headers'

import PageContainer from '../components/PageContainer'
import RanbiBalance from '../components/RanbiBalance'
import { getUserFromRequest } from '../../../lib/auth/edgeSession'
import { getTurnstileSiteKey, isTurnstileConfigured } from '../../../lib/auth/turnstile'
import { getD1 } from '../../../lib/db/d1'
import { formatCheckinStatusNote } from '../../../lib/automation/checkinRewards'
import { getCheckinStatus, hasCheckedInToday, POINT_RULES } from '../../../lib/ledger/points'
import CheckinRewardOutlook from './CheckinRewardOutlook'
import CheckinVisitClient from './CheckinVisitClient'
import { buildCheckinMonthCalendar, checkinDayKey } from '../../../lib/automation/checkinRewards'
import CheckinMonthCalendar from './CheckinMonthCalendar'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata = {
  title: '每日签到 · 领取燃币',
  description: '登录后打开本页，经 Turnstile 校验后领取当日燃币（北京时间），每天一次。',
  alternates: { canonical: '/checkin' },
  openGraph: {
    title: '每日签到 · 领取燃币',
    description: '登录后打开本页，经 Turnstile 校验后领取当日燃币（北京时间），每天一次。',
    url: '/checkin',
    type: 'website',
  },
}

const checkinJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: '每日签到 · 领取燃币',
  description: '登录后打开本页，经 Turnstile 校验后领取当日燃币（北京时间），每天一次。',
  url: 'https://2aran.com/checkin',
  inLanguage: 'zh-CN',
}

function CheckinShell({ children }) {
  return (
    <PageContainer width="narrow" className="py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(checkinJsonLd).replace(/</g, '\\u003c') }}
      />
      {children}
    </PageContainer>
  )
}

function requestFromHeaders(headerStore) {
  return {
    headers: headerStore,
    url: `${headerStore.get('x-forwarded-proto') || 'https'}://${headerStore.get('host') || '2aran.com'}/checkin`,
  }
}

function statusCopy(phase, extra = {}) {
  switch (phase) {
    case 'guest':
      return {
        title: '登录后即可签到',
        body: '每日打开本页领取燃币，按北京时间自然日计算，一天一次。',
      }
    case 'already':
      return {
        title: '今日已签到',
        body: `今天已经记过到，无需重复操作。${formatCheckinStatusNote(extra)}`,
      }
    case 'blocked':
      return {
        title: '账号暂时无法签到',
        body: '如有疑问请联系站长。',
      }
    case 'unavailable':
      return {
        title: '签到暂不可用',
        body: '燃币系统维护中，请稍后再试。',
      }
    default:
      return { title: '每日签到', body: '' }
  }
}

function StaticCheckinHeader({ copy, showLoginLink, month, rewardOutlook }) {
  return (
    <header className="mb-8 border-b border-[var(--site-line)] pb-6">
      <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#fbf3df] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#7a5b1e] dark:bg-amber-950/30 dark:text-amber-200">
        🔥 每日签到
      </div>
      <h1 className="font-serif text-[32px] leading-tight tracking-wide text-[var(--site-ink)] md:text-[38px]">
        {copy.title}
      </h1>
      <p className="mt-3 text-[14px] leading-7 text-[var(--site-muted)]">{copy.body}</p>
      <div className="mt-5">
        <RanbiBalance />
      </div>
      {month?.days?.length ? <CheckinMonthCalendar month={month} /> : null}
      {rewardOutlook ? (
        <CheckinRewardOutlook
          streak={rewardOutlook.streak}
          week={rewardOutlook.week}
          checkedInToday={rewardOutlook.checkedInToday}
          dailyBase={rewardOutlook.dailyBase}
          nextMilestone={rewardOutlook.nextMilestone}
        />
      ) : null}
      {showLoginLink ? (
        <p className="mt-4 text-[14px]">
          <Link href="/login?returnTo=%2Fcheckin" className="text-[#7a5b1e] underline underline-offset-2 dark:text-amber-200">
            登录签到
          </Link>
        </p>
      ) : null}
    </header>
  )
}

function FooterLinks() {
  return (
    <section className="space-y-4 text-[14px] leading-7 text-[var(--site-muted)]">
      <p>
        <Link href="/ranbi" className="text-[#7a5b1e] underline underline-offset-2 dark:text-amber-200">
          燃币说明
        </Link>
        {' · '}
        <Link href="/ranbi/ledger" className="text-[#7a5b1e] underline underline-offset-2 dark:text-amber-200">
          燃币账本
        </Link>
      </p>
    </section>
  )
}

export default async function CheckinPage() {
  const headerStore = await headers()
  const user = await getUserFromRequest(requestFromHeaders(headerStore)).catch(() => null)

  if (!user?.id) {
    const copy = statusCopy('guest')
    const guestMonth = buildCheckinMonthCalendar([], checkinDayKey(), POINT_RULES.checkin)
    return (
      <CheckinShell>
        <StaticCheckinHeader
          copy={copy}
          showLoginLink
          month={guestMonth}
          rewardOutlook={{ checkedInToday: false, dailyBase: POINT_RULES.checkin }}
        />
        <FooterLinks />
      </CheckinShell>
    )
  }

  let db = null
  try {
    db = getD1()
  } catch {}

  if (!db) {
    const copy = statusCopy('unavailable')
    return (
      <CheckinShell>
        <StaticCheckinHeader copy={copy} />
        <FooterLinks />
      </CheckinShell>
    )
  }

  const status = await getCheckinStatus(db, user.id)

  if (await hasCheckedInToday(db, user.id)) {
    const copy = statusCopy('already', { streak: status.streak, totalDays: status.totalDays })
    return (
      <CheckinShell>
        <StaticCheckinHeader
          copy={copy}
          month={status.month}
          rewardOutlook={{
            streak: status.streak,
            week: status.week,
            checkedInToday: true,
            dailyBase: POINT_RULES.checkin,
            nextMilestone: status.nextMilestone,
          }}
        />
        <FooterLinks />
      </CheckinShell>
    )
  }

  const siteKey = isTurnstileConfigured() ? getTurnstileSiteKey() : ''

  return (
    <CheckinShell>
      <CheckinVisitClient
        siteKey={siteKey}
        turnstileAction="checkin"
        initialStatus={{ ...status, dailyReward: POINT_RULES.checkin }}
      />
    </CheckinShell>
  )
}