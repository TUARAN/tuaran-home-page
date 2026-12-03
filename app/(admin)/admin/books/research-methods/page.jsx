import { Suspense } from 'react'

import AdminPageGate from '../../../components/AdminPageGate'
import { LoadingState } from '../../../../components/loading/LoadingPrimitives'
import ResearchMethodsConsole from './ResearchMethodsConsole'

export const metadata = {
  title: '写作方法论',
  robots: { index: false, follow: false },
}

export default function ResearchMethodsPage() {
  return (
    <AdminPageGate label="写作方法论" returnTo="/admin/books/research-methods" description="写作规范、调研风格和对象方法只对站长可见。">
      <Suspense fallback={<LoadingState label="正在打开写作方法论" />}>
        <ResearchMethodsConsole />
      </Suspense>
    </AdminPageGate>
  )
}
