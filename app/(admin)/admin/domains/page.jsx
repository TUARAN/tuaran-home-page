import AdminPageGate from '../../components/AdminPageGate'
import DomainAssetManager from './DomainAssetManager'

export const metadata = {
  title: '域名管理',
  description: '站长域名资产台账：用途、持有人、注册与到期时间、DNS 托管与续费跟进。',
  robots: { index: false, follow: false },
}

export default function AdminDomainsPage() {
  return (
    <AdminPageGate
      label="域名管理"
      returnTo="/admin/domains"
      description="个人名下的域名资产台账，仅站长本人可见。"
    >
      <DomainAssetManager />
    </AdminPageGate>
  )
}
