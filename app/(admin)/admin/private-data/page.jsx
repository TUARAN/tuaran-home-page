import { redirect } from 'next/navigation'

export const metadata = {
  title: '站点维护',
  robots: { index: false, follow: false },
}

export default function AdminPrivateDataPage() {
  redirect('/admin/projects')
}