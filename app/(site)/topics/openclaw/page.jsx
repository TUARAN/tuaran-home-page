import TopicHubView from '../TopicHubView'
import { getTopicHub } from '../../../../lib/content/topicHubs'

const hub = getTopicHub('openclaw')
const title = 'OpenClaw · 涂阿燃 TUARAN'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata = {
  title,
  description: hub.description,
  keywords: ['涂阿燃', 'TUARAN', 'OpenClaw', '2aran.com'],
  alternates: { canonical: '/topics/openclaw' },
  openGraph: {
    title,
    description: hub.description,
    url: '/topics/openclaw',
    type: 'website',
  },
  robots: { index: true, follow: true },
}

export default function OpenClawHubPage() {
  return <TopicHubView hub={hub} />
}
