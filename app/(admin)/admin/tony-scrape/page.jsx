import AdminPageGate from '../../components/AdminPageGate'
import TonyScrapeDesk from './TonyScrapeDesk'

export const metadata = {
  title: '东尼抓取任务台',
  description: '记下东尼抓取导出过的任务。金额和原文不放在这里。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function TonyScrapePage() {
  return (
    <AdminPageGate
      label="东尼抓取任务台"
      returnTo="/admin/tony-scrape"
      description="抓取任务台仅站长本人可见。"
    >
      <TonyScrapeDesk />
    </AdminPageGate>
  )
}
