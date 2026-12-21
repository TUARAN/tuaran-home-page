import WeeklyReport from './WeeklyReport'
import { parseContentWeeklyDays } from '../../../../lib/admin/contentWeeklyDays.mjs'
import AdminPageGate from '../../components/AdminPageGate'
import ContentWeeklyClient from './ContentWeeklyClient'

export const runtime = 'edge'

export const metadata = {
  title: '数据统计',
  description: '集中查看 Umami 站点访问、自建有效阅读与 Cloudflare 边缘流量，并按统一时间窗解释统计差异。',
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default async function AdminContentWeeklyPage({ searchParams }) {
  const params = await searchParams
  if (typeof params?.week === 'string') {
    return (
      <AdminPageGate label="站点周报" returnTo={`/admin/content-weekly?week=${encodeURIComponent(params.week)}`}>
        <WeeklyReport key={params.week} week={params.week} />
      </AdminPageGate>
    )
  }
  const initialDays = parseContentWeeklyDays(params?.days)

  return (
    <AdminPageGate
      label="数据统计"
      returnTo="/admin/content-weekly"
      description="按今日、7 天、30 天、90 天和历史累计查看站点访问、有效阅读与边缘流量，仅站长本人可见。"
    >
      <ContentWeeklyClient initialDays={initialDays} />
    </AdminPageGate>
  )
}
