import { contentKeyFor } from '../../../../lib/content/contentKey.mjs'
import JsonLd from '../../components/JsonLd'

import ArticlePostBody, { getArticlePostToc } from '../../components/ArticlePostBody'
import ArticleDetailHeader from '../../components/ArticleDetailHeader'
import ArticleEngagementPanel, { ArticleSupportCard } from '../../components/ArticleEngagementPanel'
import ArticleToc, { ArticleReadingLayout } from '../../components/ArticleToc'
import ArticleDistributeButton from '../../components/ArticleDistributeButton'
import ArticleGuestDistributeButton from '../../components/ArticleGuestDistributeButton'
import ArticleHeaderActions from '../../components/ArticleHeaderActions'
import ContentProofCard from '../../components/ContentProofCard'
import ArticleComments from '../../components/ArticleComments'
import ContentPvBeacon from '../../components/ContentPvBeacon'
import ArticleFooterCta from '../../components/ArticleFooterCta'
import RevertToDraftButton from '../../components/RevertToDraftButton'
import CopyMarkdownButton from '../research/[category]/[slug]/CopyMarkdownButton'
import { personRef } from '../../../../lib/site/siteEntity'
import { isMarkdownDocument } from '../../../../lib/article/articleDocument.mjs'
import ArticleBoundaryFootnotes from '../../components/ArticleBoundaryFootnotes'
import { extractToc, renderMarkdown, splitResearchEndNotes } from '../../../../lib/research/markdown'
import { taxonomyForArticle } from '../../../../lib/content/contentTaxonomy'
import { topicDisclaimerKind } from '../../../../lib/content/topicDisclaimers'
import TopicDisclaimer from '../../components/TopicDisclaimer'
import { getContentProofCredential } from '../../../../lib/content/contentProofRegistry'
import { resolveContentVersion } from '../../../../lib/content/contentEditCount'

function dateLabel(value) {
  if (!value) return ''
  const date = new Date(value)
  const parts = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const valueOf = (type) => parts.find((part) => part.type === type)?.value || ''
  return `${valueOf('year')}-${valueOf('month')}-${valueOf('day')} ${valueOf('hour')}:${valueOf('minute')}`
}

function readingMinutes(text) {
  const length = String(text || '').replace(/\s+/g, '').length
  return Math.max(1, Math.ceil(length / 500))
}

export default function PublishedArticle({ article, siteUrl }) {
  const url = `${siteUrl}/articles/${article.slug}`
  const publishedTime = article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined
  const markdown = [
    `# ${article.title}`,
    article.summary || '',
    article.contentText || '',
    `原文：${url}`,
  ].filter(Boolean).join('\n\n')
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.summary || article.contentText.slice(0, 160),
    image: article.coverUrl ? [article.coverUrl] : undefined,
    datePublished: publishedTime,
    dateModified: article.updatedAt ? new Date(article.updatedAt).toISOString() : publishedTime,
    author: personRef(),
    publisher: personRef(),
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  }
  const articleKey = contentKeyFor('article', article.slug)
  const proofCredential = getContentProofCredential(articleKey)
  const articleTaxonomy = taxonomyForArticle(article)
  const markdownFootnoteHtml = isMarkdownDocument(article.content)
    ? splitResearchEndNotes(renderMarkdown(article.content.markdown)).footnoteHtml
    : ''

  const disclaimerKind = topicDisclaimerKind({
    ...articleTaxonomy,
    title: article.title,
    slug: article.slug,
    tags: article.tags,
    href: `/articles/${article.slug}`,
  })
  const tocItems = isMarkdownDocument(article.content) ? extractToc(article.content.markdown) : getArticlePostToc(article.content)

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-6 sm:py-8">
      <JsonLd id={`article-jsonld-db-${article.id}`} data={structuredData} />
      <ArticleDetailHeader
        taxonomy={articleTaxonomy}
        categoryHref="/articles?tab=posts"
        categoryLabel="原创文章"
        dateLabel={dateLabel(article.publishedAt)}
        dateTime={publishedTime}
        version={resolveContentVersion(article)}
        readingMinutes={readingMinutes(article.contentText)}
        pvNode={<ContentPvBeacon category="article" slug={article.slug} display prefix="·" />}
        metaExtras={(
          <>
            <span aria-hidden="true">·</span>
            <ContentProofCard credential={proofCredential} contentKey={articleKey} title={article.title} inline />
          </>
        )}
        actions={(
          <ArticleHeaderActions
            title={article.title}
            text={article.summary || article.contentText.slice(0, 160)}
            url={url}
            speechMarkdown={article.contentText}
            ownerMeta={{ author: 'TUARAN' }}
            contentKey={articleKey}
            className="mt-2 sm:ml-auto sm:mt-0 lg:flex-nowrap"
            readerActions={(
              <>
                <ArticleGuestDistributeButton
                  title={article.title}
                  url={url}
                  summary={article.summary || article.contentText.slice(0, 160)}
                  tags={article.tags || []}
                />
                <CopyMarkdownButton markdown={markdown} />
              </>
            )}
          >
            <ArticleDistributeButton
              category="article"
              slug={article.slug}
              title={article.title}
              url={url}
              summary={article.summary || article.contentText.slice(0, 160)}
              tags={article.tags || []}
              markdown={markdown}
            />
            <RevertToDraftButton articleId={article.id} />
          </ArticleHeaderActions>
        )}
        title={article.title}
        summary={article.summary}
        summaryLabel="TL;DR"
        tags={article.tags}
      />
      <ArticleReadingLayout
        toc={<ArticleToc items={tocItems} />}
        support={<ArticleSupportCard articleKey={articleKey} />}
      >
        {article.coverUrl ? (
          <figure className="mb-10">
            {/* 后台文章封面可以来自 Owner 自定义的 HTTPS/R2 域名，不限制在 Next Image 白名单。 */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={article.coverUrl} alt={`${article.title} 封面`} className="h-auto w-full rounded-lg border border-[#eee] object-cover dark:border-gray-800" />
          </figure>
        ) : null}
        <ArticlePostBody content={article.content} />
        {markdownFootnoteHtml ? <ArticleBoundaryFootnotes html={markdownFootnoteHtml} /> : null}
      </ArticleReadingLayout>
      <ArticleEngagementPanel articleKey={articleKey} />
      <div id="comments" className="scroll-mt-24">
        <ArticleComments articleKey={articleKey} />
      </div>
      <TopicDisclaimer kind={disclaimerKind} className="mt-8" />
      <ArticleFooterCta />
    </div>
  )
}
