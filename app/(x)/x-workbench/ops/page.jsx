import OperatorClient from '../OperatorClient'

export const metadata = {
  title: { absolute: '站长后台 · X大互动' },
  alternates: { canonical: '/x-workbench/ops' },
  robots: { index: false, follow: false },
}

export default function XWorkbenchOpsPage() {
  return <OperatorClient />
}
