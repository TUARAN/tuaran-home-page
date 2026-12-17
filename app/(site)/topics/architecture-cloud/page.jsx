import TopicHubView from '../TopicHubView'
import { getTopicHub } from '../../../../lib/content/topicHubs'

const hub = getTopicHub('architecture-cloud')
const title = '架构与云工程 · 涂阿燃 TUARAN'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata = {
  title,
  description: hub.description,
  keywords: ['涂阿燃', 'TUARAN', '架构与云工程', 'Cloudflare', 'Next.js', '2aran.com'],
  alternates: { canonical: '/topics/architecture-cloud' },
  openGraph: {
    title,
    description: hub.description,
    url: '/topics/architecture-cloud',
    type: 'website',
  },
  robots: { index: true, follow: true },
}

export default function ArchitectureCloudHubPage() {
  return <TopicHubView hub={hub} />
}
