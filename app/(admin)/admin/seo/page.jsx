import AdminPageGate from '../../components/AdminPageGate'
import SeoManagementConsole from './SeoManagementConsole'

export const metadata = {
  title: 'SEO / GEO 管理',
  description: '站点 SEO 与 GEO 策略、页面覆盖、AI 检索入口、引用监测与演进治理控制台。',
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default function AdminSeoPage() {
  return (
    <AdminPageGate
      label="SEO / GEO 管理"
      returnTo="/admin/seo"
      description="站点 SEO 与 GEO 策略、页面覆盖与引用治理控制台，仅站长本人可见。"
    >
      <SeoManagementConsole />
    </AdminPageGate>
  )
}
