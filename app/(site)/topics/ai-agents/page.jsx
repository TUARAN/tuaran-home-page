import TopicHubView from '../TopicHubView'
import { getTopicHub } from '../../../../lib/content/topicHubs'

const hub = getTopicHub('ai-agents')
const title = 'AI 智能体 · 涂阿燃 TUARAN'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export const metadata = {
  title,
  description: hub.description,
  keywords: ['涂阿燃', 'TUARAN', 'AI 智能体', 'OpenClaw', '2aran.com'],
  alternates: { canonical: '/topics/ai-agents' },
  openGraph: {
    title,
    description: hub.description,
    url: '/topics/ai-agents',
    type: 'website',
  },
  robots: { index: true, follow: true },
}

export default function AiAgentsHubPage() {
  return <TopicHubView hub={hub} />
}
