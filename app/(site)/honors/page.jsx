import PageContainer from '../components/PageContainer'
import HonorWallGrid from './HonorWallGrid'
import { listSiteHonorsSorted, SITE_HONORS } from '../../../lib/site/siteHonors'
import { SITE_URL } from '../../../lib/site/richPageSeo'

export const dynamic = 'force-static'

export const metadata = {
  title: '站点荣誉墙',
  description:
    '2aran.com 的站点荣誉墙：记录 Google 搜索影响力、PMP 与阿里云认证等里程碑和职业认证。证书编号与验证码已部分隐藏。',
  keywords: ['涂阿燃', 'tuaran', '2aran.com', '站点荣誉', 'Google 搜索影响力', 'PMP', '阿里云 ACP', '里程碑'],
  alternates: { canonical: '/honors' },
  openGraph: {
    title: '站点荣誉墙',
    description:
      '2aran.com 的站点荣誉墙：记录 Google 搜索影响力、PMP 与阿里云认证等里程碑和职业认证。证书编号与验证码已部分隐藏。',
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
          收录平台里程碑、职业认证和可以核对的外部认可。每条记录保留时间和说明。证书上的编号、验证二维码做了部分隐藏，姓名和有效期仍可阅读。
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