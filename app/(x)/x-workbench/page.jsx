import WorkbenchClient from './WorkbenchClient'

export const dynamic = 'force-static'

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  metadataBase: new URL('https://x.2aran.com'),
  title: { absolute: '大互动' },
  description: '浏览器插件执行任务，本站实时汇总动作与状态。',
  alternates: { canonical: '/' },
  robots: { index: false, follow: false },
}

export default function XWorkbenchPage() {
  return <WorkbenchClient />
}
