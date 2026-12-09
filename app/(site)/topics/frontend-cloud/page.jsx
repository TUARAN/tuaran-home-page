import TopicHubView from '../TopicHubView'
import { getTopicHub } from '../../../../lib/content/topicHubs'

const hub = getTopicHub('frontend-cloud')
const title = '前端与云工程 · 涂阿燃 TUARAN'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata = {
  title,
  description: hub.description,
  keywords: ['涂阿燃', 'TUARAN', '前端工程', 'Cloudflare', 'Next.js', '2aran.com'],
  alternates: { canonical: '/topics/frontend-cloud' },
  openGraph: {
    title,
    description: hub.description,
    url: '/topics/frontend-cloud',
    type: 'website',
  },
  robots: { index: true, follow: true },
}

export default function FrontendCloudHubPage() {
  return <TopicHubView hub={hub} />
}
