import { editions } from '../../../../../lib/site/resume'
import Resume, { resumePerson } from '../Resume'

export const dynamic = 'force-static'

const title = '涂阿燃｜AI Agent 工程师求职简历'
const description = '智能体工具编排、上下文管理、隔离评测与 OpenClaw 开源贡献。'

export const metadata = {
  title,
  description,
  alternates: { canonical: editions.agent.path },
  openGraph: { title, description, url: 'https://2aran.com/about/resume/agent', type: 'profile' },
}

export default function AgentResumePage() {
  return (
    <Resume edition="agent" title={title} description={description}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(resumePerson(editions.agent)).replace(/</g, '\\u003c') }}
      />
    </Resume>
  )
}
