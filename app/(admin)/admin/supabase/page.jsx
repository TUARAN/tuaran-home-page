import AdminPageGate from '../../components/AdminPageGate'
import SupabaseConsole from './SupabaseConsole'

export const metadata = {
  title: 'Supabase',
  description: '查看 Supabase Auth 健康、表目录和抽样行。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function AdminSupabasePage() {
  return (
    <AdminPageGate label="Supabase" returnTo="/admin/supabase" description="Supabase 表目录仅站长本人可见。">
      <SupabaseConsole />
    </AdminPageGate>
  )
}
