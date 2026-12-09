import { redirect } from 'next/navigation'

export const metadata = {
  title: '工作汇报',
  robots: { index: false, follow: false },
}

export default function AdminSharePage() {
  redirect('/admin/contract-renewal?panel=shares')
}
