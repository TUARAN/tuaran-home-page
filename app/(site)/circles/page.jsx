import Link from 'next/link'
import { IconArrowRight } from '@tabler/icons-react'

import { DISCUSSION_COMMUNITY_TOPICS } from '../../../lib/content/communityTopics'
import CommunityMembershipCard from '../components/CommunityMembershipCard'
import { ContactDialogButton } from '../components/ContactCards'
import PageContainer from '../components/PageContainer'

export const dynamic = 'force-static'

export const metadata = {
  title: '圈子',
  description: '涂阿燃主题圈子介绍与加群入口：了解各圈子的主题、参与方式与加群流程。',
  keywords: ['涂阿燃', 'tuaran', '圈子', '社群', '微信群', '加群方式', '专题圈子'],
  alternates: {
    canonical: '/circles',
  },
  openGraph: {
    title: '圈子',
    description: '涂阿燃主题圈子介绍与加群入口：了解各圈子的主题、参与方式与加群流程。',
    url: '/circles',
    type: 'website',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
}

const TOPIC_ACCENTS = {
  'x-mutual-aid-circle': '#1d9bf0',
  'xiaohongshu-creator-circle': '#e94b68',
  'juejin-creator-circle': '#1677ff',
}

function TopicCircleCard({ topic, index }) {
  const accent = TOPIC_ACCENTS[topic.id] || topic.accent || 'var(--site-accent)'

  return (
    <Link
      href={topic.href}
      className="community-topic-card no-underline hover:no-underline"
      style={{ '--topic-accent': accent }}
    >
      <div className="community-topic-card-head">
        <span className="community-topic-number">0{index + 1}</span>
        <span className="community-topic-status">{topic.tag}</span>
      </div>
      <div>
        <p className="community-topic-platform">{topic.eyebrow}</p>
        <h3>{topic.label}</h3>
        <p className="community-topic-desc">{topic.desc}</p>
      </div>
      <span className="community-topic-action">
        了解圈子 <IconArrowRight size={16} aria-hidden="true" />
      </span>
    </Link>
  )
}

const circlesJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: '圈子',
  description: '涂阿燃主题圈子介绍与加群入口：了解各圈子的主题、参与方式与加群流程。',
  url: 'https://2aran.com/circles',
  inLanguage: 'zh-CN',
}

export default function CirclesPage() {
  return (
    <PageContainer className="py-4 md:py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(circlesJsonLd).replace(/</g, '\\u003c') }}
      />
      <div className="community-page">
        <header className="community-page-head">
          <div>
            <h1>圈子</h1>
            <p>了解各个主题圈子的交流方向、参与规则和加群方式。</p>
          </div>
          <div className="community-page-head-actions">
            <a href="#join">查看加群方式</a>
            <ContactDialogButton>联系站长</ContactDialogButton>
          </div>
        </header>

        <section id="topic-circles" className="community-topics" aria-labelledby="topic-circles-title">
          <h2 id="topic-circles-title" className="sr-only">主题圈子</h2>
          <div className="community-topic-grid">
            {DISCUSSION_COMMUNITY_TOPICS.map((topic, index) => (
              <TopicCircleCard key={topic.id} topic={topic} index={index} />
            ))}
          </div>
        </section>

        <section className="community-section community-join-section" aria-label="加群方式">
          <CommunityMembershipCard id="join" />
        </section>
      </div>
    </PageContainer>
  )
}
