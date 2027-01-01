import WorkbenchClient from './WorkbenchClient'

export const dynamic = 'force-static'

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  metadataBase: new URL('https://x.2aran.com'),
  title: { absolute: '大互动智能体｜创作者的多平台互动插件' },
  description: '我会带你用大互动智能体跟进评论和私信，从读者的提问中发现选题，尝试通过咨询或内容合作获得收益。查看站长的多平台实测记录。',
  alternates: { canonical: '/' },
  robots: { index: false, follow: false },
}

export default function XWorkbenchPage() {
  return <WorkbenchClient />
}
