import { contentKeyFor } from '../../../../lib/content/contentKey.mjs'
import { notFound, redirect } from 'next/navigation'
import Image from 'next/image'
import JsonLd from '../../components/JsonLd'
import { readContentCatalog } from '../../../../lib/content/contentCatalogRuntime'
import { getArchivedArticle } from '../../../../lib/article/articleArchive'
import ArticleDetailHeader from '../../components/ArticleDetailHeader'
import ArticleDistributeButton from '../../components/ArticleDistributeButton'
import ArticleHeaderActions from '../../components/ArticleHeaderActions'
import ContentProofCard from '../../components/ContentProofCard'
import ArticleComments from '../../components/ArticleComments'
import ContentPvBeacon from '../../components/ContentPvBeacon'
import ArticleFooterCta from '../../components/ArticleFooterCta'
import ArticleEngagementPanel, { ArticleSupportCard } from '../../components/ArticleEngagementPanel'
import ArticleToc, { ArticleReadingLayout } from '../../components/ArticleToc'
import CopyMarkdownButton from '../research/[category]/[slug]/CopyMarkdownButton'
import { getPublishedArticlePostBySlug } from '../../../../lib/article/articlePosts'
import { buildArticleOgUrl } from '../../../../lib/article/articleOg'
import { extractToc, renderMarkdown, splitResearchEndNotes } from '../../../../lib/research/markdown'
import ArticleBoundaryFootnotes from '../../components/ArticleBoundaryFootnotes'
import { taxonomyForArticle } from '../../../../lib/content/contentTaxonomy'
import { personRef } from '../../../../lib/site/siteEntity'
import { topicDisclaimerKind } from '../../../../lib/content/topicDisclaimers'
import TopicDisclaimer from '../../components/TopicDisclaimer'
import { getContentProofCredential } from '../../../../lib/content/contentProofRegistry'
import { resolveContentVersion } from '../../../../lib/content/contentEditCount'
import PublishedArticle from './PublishedArticle'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'
export const dynamicParams = true

const SITE_URL = 'https://2aran.com'
const SITE_TITLE = '涂阿燃（tuaran）的网络日志'

function toIsoDate(dateString) {
  const parsed = Date.parse(dateString)
  if (Number.isNaN(parsed)) return null
  return new Date(parsed).toISOString()
}

function isExternalHref(href) {
  return typeof href === 'string' && href.startsWith('http')
}

function parseMarkdownImage(text) {
  if (typeof text !== 'string') return null
  const trimmed = text.trim()
  const match = /^!\[([^\]]*)\]\(([^)]+)\)\s*$/.exec(trimmed)
  if (!match) return null
  const alt = match[1] || ''
  const src = match[2]
  return { alt, src }
}

function renderInlineBold(text) {
  if (typeof text !== 'string' || !text.includes('**')) return text

  const nodes = []
  let lastIndex = 0
  const regex = /\*\*([^*]+)\*\*/g
  let match

  while ((match = regex.exec(text)) !== null) {
    const matchIndex = match.index
    const before = text.slice(lastIndex, matchIndex)
    if (before) nodes.push(before)

    const boldText = match[1]
    nodes.push(
      <strong key={`b-${matchIndex}`} className="font-semibold">
        {boldText}
      </strong>
    )

    lastIndex = matchIndex + match[0].length
  }

  const after = text.slice(lastIndex)
  if (after) nodes.push(after)

  return nodes.length ? nodes : text
}

function articleContentToMarkdown(article, articleUrl) {
  if (article.markdown) return article.markdown
  const parts = [`# ${article.title}`]
  if (article.summary) parts.push(article.summary)
  const body = (article.content || [])
    .map((item) => {
      if (!item) return ''
      if (typeof item === 'string') return item
      if (item.date) return `## ${item.label || item.date}\n\n${item.date}`
      if (item.heading) return `## ${item.heading}`
      return ''
    })
    .filter(Boolean)
    .join('\n\n')
  if (body) parts.push(body)
  if (article.sourceUrl) parts.push(`同步来源：${article.sourceUrl}`)
  else if (article.href) parts.push(`原文：${article.href}`)
  else parts.push(`原文：${articleUrl}`)
  return parts.join('\n\n')
}

function normalizeArticleMarkdown(markdown) {
  return String(markdown || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
}

function readingMinutes(text) {
  const length = String(text || '').replace(/\s+/g, '').length
  return Math.max(1, Math.ceil(length / 500))
}

export async function generateMetadata({ params }) {
  const resolvedParams = await params
  const [catalog, publishedArticle] = await Promise.all([
    readContentCatalog(),
    getPublishedArticlePostBySlug(resolvedParams.slug),
  ])
  const article = catalog.articles.find((item) => item.slug === resolvedParams.slug)
  const researchRedirect = !publishedArticle && !article ? catalog.researchRedirects[resolvedParams.slug] : null

  if (!publishedArticle && !article && !researchRedirect) {
    return {
      title: `文章未找到 · ${SITE_TITLE}`,
      robots: { index: false, follow: false },
    }
  }

  if (!publishedArticle && researchRedirect) {
    return {
      title: `分析文章 · ${SITE_TITLE}`,
      alternates: { canonical: `${SITE_URL}${researchRedirect}` },
      robots: { index: false, follow: true },
    }
  }

  if (publishedArticle) {
    const url = `${SITE_URL}/articles/${publishedArticle.slug}`
    const description = publishedArticle.summary || publishedArticle.contentText.slice(0, 160)
    const ogImage = buildArticleOgUrl({
      title: publishedArticle.title,
      description,
      category: '文章',
      date: publishedArticle.publishedAt
        ? new Date(publishedArticle.publishedAt).toISOString().slice(0, 10)
        : '',
    })
    const publishedTime = publishedArticle.publishedAt
      ? new Date(publishedArticle.publishedAt).toISOString()
      : undefined
    return {
      title: publishedArticle.title,
      description,
      alternates: { canonical: url },
      robots: { index: true, follow: true },
      openGraph: {
        title: publishedArticle.title,
        description,
        url,
        siteName: SITE_TITLE,
        locale: 'zh_CN',
        type: 'article',
        publishedTime,
        images: [{ url: ogImage, width: 1200, height: 630, alt: `${publishedArticle.title} 分享卡片` }],
      },
      twitter: {
        card: 'summary_large_image',
        title: publishedArticle.title,
        description,
        images: [ogImage],
      },
    }
  }

  const url = `${SITE_URL}/articles/${article.slug}`
  const title = article.title
  const description = article.summary
  const publishedTime = toIsoDate(article.date)
  const proofCredential = getContentProofCredential(contentKeyFor('article', article.slug))
  const ogImage = buildArticleOgUrl({
    title,
    description,
    category: article.homeCategory || '文章',
    date: article.date,
  })

  return {
    title,
    description,
    alternates: {
      canonical: url,
    },
    keywords: ['涂阿燃', 'tuaran', '掘金安东尼', '安东尼404', 'SEO', '个人博客', title],
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_TITLE,
      locale: 'zh_CN',
      type: 'article',
      publishedTime: publishedTime || undefined,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${article.title} 分享卡片` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  }
}

export default async function ArticleDetailPage({ params }) {
  const resolvedParams = await params
  const publishedArticle = await getPublishedArticlePostBySlug(resolvedParams.slug)
  if (publishedArticle) return <PublishedArticle article={publishedArticle} siteUrl={SITE_URL} />

  const catalog = await readContentCatalog()
  const article = await getArchivedArticle(resolvedParams.slug, catalog)
  const researchRedirect = !article ? catalog.researchRedirects[resolvedParams.slug] : null

  if (researchRedirect) {
    redirect(researchRedirect)
  }

  if (!article) {
    notFound()
  }

  const proofCredential = getContentProofCredential(contentKeyFor('article', article.slug))
  const articleUrl = `${SITE_URL}/articles/${article.slug}`
  const articleMarkdown = articleContentToMarkdown(article, articleUrl)
  const articleMarkdownRendered = article.markdown
    ? renderMarkdown(normalizeArticleMarkdown(article.markdown), {
        seed: contentKeyFor('article', article.slug),
        title: article.title,
      })
    : ''
  const { bodyHtml: articleMarkdownHtml, footnoteHtml: articleFootnoteHtml } = articleMarkdownRendered
    ? splitResearchEndNotes(articleMarkdownRendered)
    : { bodyHtml: '', footnoteHtml: '' }
  const publishedTime = toIsoDate(article.date)
  const enableDiaryToc = article.slug === 'diary-self-reflection'
  const tocItems = article.markdown ? extractToc(normalizeArticleMarkdown(article.markdown)) : []

  if (!article.markdown) {
    article.content.forEach((paragraph, idx) => {
      const isDateString = typeof paragraph === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(paragraph.trim())
      const isDateObject = paragraph && typeof paragraph === 'object' && paragraph.date

      if (isDateString || isDateObject) {
        const date = isDateObject ? paragraph.date : paragraph.trim()
        const label = isDateObject ? paragraph.label : ''
        const id = `section-${date}-${idx}`
        tocItems.push({ date, label: label || date, id })
      } else if (paragraph && typeof paragraph === 'object' && paragraph.heading) {
        tocItems.push({ text: paragraph.heading, id: `section-content-${idx}` })
      }
    })
  }

  const articleStructuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.summary,
    image: article.cover ? [article.cover] : undefined,
    datePublished: publishedTime || undefined,
    dateModified: publishedTime || undefined,
    author: personRef(),
    publisher: personRef(),
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
    },
  }
  const articleTaxonomy = taxonomyForArticle({
    category: article.homeCategory,
    slug: article.slug,
    href: article.href,
    title: article.title,
  })
  const disclaimerKind = topicDisclaimerKind({
    ...articleTaxonomy,
    title: article.title,
    slug: article.slug,
    tags: article.tags,
    href: article.href,
  })

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-6 sm:py-8">
      <JsonLd id={`article-jsonld-${article.slug}`} data={articleStructuredData} />

      <ArticleDetailHeader
        taxonomy={articleTaxonomy}
        categoryHref="/articles?tab=posts"
        categoryLabel="原创文章"
        dateLabel={article.date}
        dateTime={publishedTime || article.date}
        version={resolveContentVersion(article)}
        readingMinutes={readingMinutes(articleMarkdown)}
        pvNode={<ContentPvBeacon category="article" slug={article.slug} display prefix="·" />}
        metaExtras={(
          <>
            {article.sourceUrl || isExternalHref(article.href) ? (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={article.sourceUrl || article.href}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4"
                >
                  {article.sourceUrl ? '同步来源' : '原文'}
                </a>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <ContentProofCard credential={proofCredential} contentKey={contentKeyFor('article', article.slug)} title={article.title} inline />
          </>
        )}
        actions={(
          <ArticleHeaderActions
            title={article.title}
            text={article.summary}
            url={articleUrl}
            speechMarkdown={articleMarkdown}
            ownerMeta={{ author: 'TUARAN' }}
            contentKey={contentKeyFor('article', article.slug)}
            className="mt-2 sm:ml-auto sm:mt-0 lg:flex-nowrap"
            readerActions={<CopyMarkdownButton markdown={articleMarkdown} />}
          >
            <ArticleDistributeButton
              category="article"
              slug={article.slug}
              title={article.title}
              url={articleUrl}
              summary={article.summary || ''}
              tags={article.tags || []}
              markdown={articleMarkdown}
            />
          </ArticleHeaderActions>
        )}
        title={article.title}
        summary={article.summary}
        summaryLabel="TL;DR"
        tags={article.tags || []}
      />

      <ArticleReadingLayout
        toc={<ArticleToc items={tocItems} title={enableDiaryToc ? '目录' : '文章目录'} />}
        support={<ArticleSupportCard articleKey={contentKeyFor('article', article.slug)} />}
      >
      {enableDiaryToc ? (
        <>
            <div className="min-w-0">
              {article.cover ? (
                <div className="mb-8">
                  <Image
                    src={article.cover}
                    alt={`${article.title} 封面`}
                    width={800}
                    height={533}
                    sizes="(max-width: 768px) 100vw, 768px"
                    unoptimized
                    className="w-full h-auto border border-[#eee] dark:border-gray-800 bg-white dark:bg-gray-900"
                  />
                </div>
              ) : null}

              <article className="prose-tuaran">
                {articleMarkdownHtml ? <div dangerouslySetInnerHTML={{ __html: articleMarkdownHtml }} /> : article.content.map((paragraph, idx) => {
          // 支持两种日期写法：
          // 1）纯字符串日期：'2026-01-05'
          // 2）对象：{ date: '2026-01-05', label: '小标题' }
          const isDateString =
            typeof paragraph === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(paragraph.trim())
          const isDateObject = paragraph && typeof paragraph === 'object' && paragraph.date

          if (isDateString || isDateObject) {
            const date = isDateObject ? paragraph.date : paragraph.trim()
            const label = isDateObject ? paragraph.label : ''
            const id = `section-${date}-${idx}`

            return (
              <div key={`${idx}-${date}-${label || 'no-label'}`} id={id} className="mt-10 mb-4">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h2 className="m-0 text-lg sm:text-xl font-semibold text-[#444] dark:text-gray-200 leading-snug scroll-mt-24">
                    {label || date}
                  </h2>
                  <span className="text-[#999] dark:text-gray-500" aria-hidden="true">·</span>
                  <time className="text-base text-[#999] dark:text-gray-400" dateTime={date}>
                    {date}
                  </time>
                </div>
              </div>
            )
          }

          if (paragraph && typeof paragraph === 'object' && paragraph.heading) {
            return <h2 key={`${idx}-${paragraph.heading}`} id={`section-content-${idx}`} className="mt-10 mb-4 scroll-mt-24 text-xl font-semibold text-[#444] dark:text-gray-200 leading-snug">{paragraph.heading}</h2>
          }

          const image = parseMarkdownImage(paragraph)
          if (image) {
            return (
              <figure key={`${idx}-${image.src}`} className="my-6">
                <Image
                  src={image.src}
                  alt={image.alt || `${article.title} 配图`}
                  width={1200}
                  height={675}
                  sizes="(max-width: 768px) 100vw, 768px"
                  unoptimized
                  className="w-full h-auto border border-[#eee] dark:border-gray-800 bg-white dark:bg-gray-900"
                />
              </figure>
            )
          }

          return <p key={`${idx}-${paragraph}`}>{renderInlineBold(paragraph)}</p>
                })}
              </article>
            </div>
        </>
      ) : (
        <>
            <div className="min-w-0">
          {article.cover ? (
            <div className="mb-8">
              <Image
                src={article.cover}
                alt={`${article.title} 封面`}
                width={800}
                height={533}
                sizes="(max-width: 768px) 100vw, 768px"
                unoptimized
                className="w-full h-auto border border-[#eee] dark:border-gray-800 bg-white dark:bg-gray-900"
              />
            </div>
          ) : null}

          <article className="prose-tuaran">
            {articleMarkdownHtml ? <div dangerouslySetInnerHTML={{ __html: articleMarkdownHtml }} /> : article.content.map((paragraph, idx) => {
              // 支持两种日期写法：
              // 1）纯字符串日期：'2026-01-05'
              // 2）对象：{ date: '2026-01-05', label: '小标题' }
              const isDateString =
                typeof paragraph === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(paragraph.trim())
              const isDateObject = paragraph && typeof paragraph === 'object' && paragraph.date

              if (isDateString || isDateObject) {
                const date = isDateObject ? paragraph.date : paragraph.trim()
                const label = isDateObject ? paragraph.label : ''

                return (
                  <div key={`${idx}-${date}-${label || 'no-label'}`} id={`section-${date}-${idx}`} className="mt-10 mb-4 scroll-mt-24">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h2 className="m-0 text-lg sm:text-xl font-semibold text-[#444] dark:text-gray-200 leading-snug scroll-mt-24">
                        {label || date}
                      </h2>
                      <span className="text-[#999] dark:text-gray-500" aria-hidden="true">
                        ·
                      </span>
                      <time className="text-base text-[#999] dark:text-gray-400" dateTime={date}>
                        {date}
                      </time>
                    </div>
                  </div>
                )
              }

              if (paragraph && typeof paragraph === 'object' && paragraph.heading) {
                return <h2 key={`${idx}-${paragraph.heading}`} id={`section-content-${idx}`} className="mt-10 mb-4 scroll-mt-24 text-xl font-semibold text-[#444] dark:text-gray-200 leading-snug">{paragraph.heading}</h2>
              }

              const image = parseMarkdownImage(paragraph)
              if (image) {
                return (
                  <figure key={`${idx}-${image.src}`} className="my-6">
                    <Image
                      src={image.src}
                      alt={image.alt || `${article.title} 配图`}
                      width={1200}
                      height={675}
                      sizes="(max-width: 768px) 100vw, 768px"
                      unoptimized
                      className="w-full h-auto border border-[#eee] dark:border-gray-800 bg-white dark:bg-gray-900"
                    />
                  </figure>
                )
              }

              return <p key={`${idx}`}>{renderInlineBold(paragraph)}</p>
            })}
          </article>
            </div>
        </>
      )}
      {articleFootnoteHtml ? <ArticleBoundaryFootnotes html={articleFootnoteHtml} /> : null}
      </ArticleReadingLayout>
      <ArticleEngagementPanel articleKey={contentKeyFor('article', article.slug)} />

      <div id="comments" className="scroll-mt-24">
        <ArticleComments articleKey={contentKeyFor('article', article.slug)} />
      </div>
      <TopicDisclaimer kind={disclaimerKind} className="mt-8" />
      <ArticleFooterCta />
    </div>
  )
}
