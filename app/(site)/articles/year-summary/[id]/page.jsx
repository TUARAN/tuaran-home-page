import Link from 'next/link'
import Script from 'next/script'
import { notFound } from 'next/navigation'

import ArticleDetailHeader from '../../../components/ArticleDetailHeader'
import ArticleToc, { ArticleReadingLayout } from '../../../components/ArticleToc'
import { extractToc, renderMarkdown } from '../../../../../lib/research/markdown'
import { YEAR_SUMMARY_ARTICLES, YEAR_SUMMARY_COLUMN } from '../yearSummaryData'
import { getYearSummaryMarkdown } from '../yearSummaryContent'

export const dynamic = 'force-static'
export const dynamicParams = false

const SITE_URL = 'https://2aran.com'
const SITE_TITLE = '涂阿燃（tuaran）的网络日志'

function findArticle(id) {
  const index = YEAR_SUMMARY_ARTICLES.findIndex((article) => article.id === id)
  if (index < 0) return null
  return {
    article: YEAR_SUMMARY_ARTICLES[index],
    // 列表按时间倒序：newer 在前，older 在后
    newer: YEAR_SUMMARY_ARTICLES[index - 1] || null,
    older: YEAR_SUMMARY_ARTICLES[index + 1] || null,
  }
}

function formatDate(value) {
  return value.replaceAll('-', '.')
}

export function generateStaticParams() {
  return YEAR_SUMMARY_ARTICLES.map((article) => ({ id: article.id }))
}

export async function generateMetadata({ params }) {
  const { id } = await params
  const found = findArticle(id)
  if (!found) return {}
  const { article } = found
  const path = `/articles/year-summary/${article.id}`
  const description = `${YEAR_SUMMARY_COLUMN.title} · ${formatDate(article.date)} · ${article.phase}`
  return {
    title: `${article.title} · ${SITE_TITLE}`,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: article.title,
      description,
      url: `${SITE_URL}${path}`,
      siteName: SITE_TITLE,
      locale: 'zh_CN',
      type: 'article',
      publishedTime: article.date,
    },
    twitter: { card: 'summary', title: article.title, description },
  }
}

function SiblingLink({ article, label, align }) {
  if (!article) return <span />
  return (
    <Link
      href={`/articles/year-summary/${article.id}`}
      className={`block rounded-lg border border-[#e5e2dc] px-4 py-3 no-underline transition hover:border-[#bdb8ae] dark:border-gray-800 dark:hover:border-gray-600 ${align === 'right' ? 'text-right' : ''}`}
    >
      <span className="block text-xs text-[var(--site-faint)]">{label}</span>
      <span className="mt-1 block text-sm font-medium leading-snug">{article.title}</span>
    </Link>
  )
}

export default async function YearSummaryArticlePage({ params }) {
  const { id } = await params
  const found = findArticle(id)
  const markdown = found ? getYearSummaryMarkdown(id) : null
  if (!found || !markdown) notFound()

  const { article, newer, older } = found
  const html = renderMarkdown(markdown, { seed: `year-summary:${article.id}`, title: article.title })
  const tocItems = extractToc(markdown)
  const pageUrl = `${SITE_URL}/articles/year-summary/${article.id}`

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title,
    datePublished: article.date,
    inLanguage: 'zh-CN',
    url: pageUrl,
    author: { '@type': 'Person', name: 'TUARAN' },
    isPartOf: { '@type': 'CollectionPage', name: YEAR_SUMMARY_COLUMN.title, url: `${SITE_URL}/articles/year-summary` },
    sameAs: article.href,
  }

  const body = (
    <>
      <article className="prose-tuaran">
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </article>

      <p className="mt-10 border-t border-[#eee] pt-4 text-xs text-[var(--site-faint)] dark:border-gray-800">
        原文首发于掘金：
        <a href={article.href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
          {article.href.replace(/^https?:\/\//, '')}
        </a>
      </p>

      <nav className="mt-6 grid gap-3 sm:grid-cols-2" aria-label="上一篇与下一篇">
        <SiblingLink article={older} label="更早一篇" />
        <SiblingLink article={newer} label="更新一篇" align="right" />
      </nav>

      <p className="mt-6 text-sm">
        <Link href="/articles/year-summary" className="underline underline-offset-4">
          返回{YEAR_SUMMARY_COLUMN.title}
        </Link>
      </p>
    </>
  )

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-6 sm:py-8">
      <Script id={`year-summary-jsonld-${article.id}`} type="application/ld+json" strategy="beforeInteractive">
        {JSON.stringify(structuredData)}
      </Script>

      <ArticleDetailHeader
        categoryHref="/articles/year-summary"
        categoryLabel={YEAR_SUMMARY_COLUMN.title}
        dateLabel={article.date}
        dateTime={article.date}
        title={article.title}
        summary={`${article.phase} · ${article.readTime}`}
        summaryLabel={YEAR_SUMMARY_COLUMN.title}
      />

      {tocItems.length >= 2 ? (
        <ArticleReadingLayout toc={<ArticleToc items={tocItems} />}>{body}</ArticleReadingLayout>
      ) : (
        <div className="article-body w-full max-w-3xl">{body}</div>
      )}
    </div>
  )
}
