import { redirect } from 'next/navigation'

export const runtime = 'edge'

export const metadata = {
  title: '工作汇报',
  robots: { index: false, follow: false },
}

export default async function PrivateDocumentsPage({ searchParams }) {
  const params = await searchParams
  const panel = params?.view === 'shares' ? 'shares' : 'documents'
  redirect(`/admin/contract-renewal?panel=${panel}`)
}
