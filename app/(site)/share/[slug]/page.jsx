import ShareViewer from './ShareViewer'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata = {
  title: '分享',
  description: '打开分享的文档。设了密码的链接需要密码。',
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
}

export default async function SharePage({ params }) {
  const { slug } = await params
  return <ShareViewer slug={slug} />
}
