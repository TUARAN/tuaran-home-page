import PageContainer from '../components/PageContainer'
import HonorWallGrid from './HonorWallGrid'
import { listSiteHonorsSorted, SITE_HONORS } from '../../../lib/site/siteHonors'
import { SITE_URL } from '../../../lib/site/richPageSeo'

export const dynamic = 'force-static'

export const metadata = {
  title: '站点荣誉墙',
  description:
    '2aran.com 的站点荣誉墙：记录 Google 搜索影响力等平台里程碑、徽章与外部认可，附原始截图与时间。',
  keywords: ['涂阿燃', 'tuaran', '2aran.com', '站点荣誉', 'Google 搜索影响力', '里程碑'],
  alternates: { canonical: '/honors' },
  openGraph: {
    title: '站点荣誉墙',
    description:
      '2aran.com 的站点荣誉墙：记录 Google 搜索影响力等平台里程碑、徽章与外部认可，附原始截图与时间。',
    url: '/honors',
    type: 'website',
  },
  robots: {
    index: true,
    follow: true,
  },
}

export default function HonorsPage() {
  const honors = listSiteHonorsSorted()
  const latest = honors[0]?.date

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: '站点荣誉墙',
    description: metadata.description,
    url: `${SITE_URL}/honors`,
    dateModified: latest || undefined,
    hasPart: SITE_HONORS.map((honor) => ({
      '@type': 'CreativeWork',
      name: honor.title,
      dateCreated: honor.date,
      description: honor.summary,
      image: honor.image ? `${SITE_URL}${honor.image}` : undefined,
    })),
  }

  return (
    <PageContainer className="py-8 md:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <header className="mb-8 border-b border-[#dee0db] pb-6 dark:border-gray-800">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#767869] dark:text-[#8e9ab0]">
          Site Honors · 站点荣誉墙
        </p>
        <h1 className="mt-2 font-serif text-2xl font-semibold tracking-wide text-[#15140f] dark:text-gray-100 md:text-3xl">
          站点荣誉墙
        </h1>
        <p className="mt-3 max-w-3xl text-[14px] leading-7 text-[#51514a] dark:text-gray-300">
          收录各平台推送给站长的里程碑卡片、徽章与可核对的外部认可。每条记录保留时间、口径说明与原始截图，方便日后对照流量与搜索变化。
        </p>
        <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">
          {[
            ['已收录', `${honors.length} 条`],
            ['最近更新', honors[0]?.dateLabel || '—'],
            ['域名', '2aran.com'],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-[#dfe0d8] bg-white/[0.72] px-3 py-2 dark:border-[#232c36] dark:bg-[#121821]/[0.72]"
            >
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#858876] dark:text-[#8e9ab0]">
                {label}
              </dt>
              <dd className="mt-1 text-[15px] font-semibold text-[#15140f] dark:text-gray-100">{value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <HonorWallGrid />
    </PageContainer>
  )
}