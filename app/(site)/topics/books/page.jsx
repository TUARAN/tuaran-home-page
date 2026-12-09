import TopicHubView from '../TopicHubView'
import { getTopicHub } from '../../../../lib/content/topicHubs'

const hub = getTopicHub('books')
const title = '著作 · 涂阿燃 TUARAN'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata = {
  title,
  description: hub.description,
  keywords: ['涂阿燃', 'TUARAN', '著作', 'AI大模型的底层逻辑', '2aran.com'],
  alternates: { canonical: '/topics/books' },
  openGraph: {
    title,
    description: hub.description,
    url: '/topics/books',
    type: 'website',
  },
  robots: { index: true, follow: true },
}

export default function BooksHubPage() {
  return <TopicHubView hub={hub} />
}
