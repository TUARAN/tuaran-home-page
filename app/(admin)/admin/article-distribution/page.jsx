import AdminPageGate from '../../components/AdminPageGate'
import ArticleDistributionClient from './ArticleDistributionClient'

export const runtime = 'edge'

export const metadata = {
  title: '自动分发任务台',
  description: '长文与短文分发任务、领取与逐平台成稿记录。',
  robots: { index: false, follow: false },
}
export default async function AdminArticleDistributionPage({ searchParams }) {
  const params = await searchParams
  const requestedContentKey = String(params?.contentKey || '').trim()
  const returnTo = requestedContentKey
    ? `/admin/article-distribution?contentKey=${encodeURIComponent(requestedContentKey)}`
    : '/admin/article-distribution'

  return (
    <AdminPageGate
      label="自动分发任务台"
      returnTo={returnTo}
      description="建长文/短文分发任务、查看回报记录；仅站长本人可操作。"
    >
      <ArticleDistributionClient
        key={requestedContentKey || 'default'}
        requestedContentKey={requestedContentKey}
      />
    </AdminPageGate>
  )
}
