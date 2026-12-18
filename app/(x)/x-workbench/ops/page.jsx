import OperatorClient from '../OperatorClient'

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  title: { absolute: '站长后台 · 大互动' },
  alternates: { canonical: '/x-workbench/ops' },
  robots: { index: false, follow: false },
}

export default function XWorkbenchOpsPage() {
  return <OperatorClient />
}
