import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import JsonLd from '../../../../components/JsonLd'

import { CATEGORY_META, COMPANY_TYPE_META, RESEARCH_CATEGORIES } from '../../../../../../lib/research/categories'
import { getRuntimeResearchEntry, listRuntimeResearchByCategory } from '../../../../../../lib/research/researchRuntime'
import { readContentAsset } from '../../../../../../lib/content/contentCatalogRuntime'
import { getD1 } from '../../../../../../lib/db/d1'
import { readPaidResourceKeys } from '../../../../../../lib/pay/publicPrices.mjs'
import { avatarAbsoluteUrl } from '../../../../../../lib/auth/avatar'
import { buildArticleOgUrl } from '../../../../../../lib/article/articleOg'
import {
  buildResearchMarkdownDocument,
  extractToc,
  renderMarkdown,
  splitResearchEndNotes,
} from '../../../../../../lib/research/markdown'
import ResearchBoundaryFootnotes from './ResearchBoundaryFootnotes'
import { buildResearchShareTitle, isAShareCompanyObservation, isAShareResearchEntry, isCryptoAssetObservation } from '../../../../../../lib/research/shareTitle'
import { AUTHOR_INTRO_MARKDOWN } from '../../../../components/ArticleAuthorIntro'
import ArticleDetailHeader from '../../../../components/ArticleDetailHeader'
import ArticleComments from '../../../../components/ArticleComments'
import ContentPvBeacon from '../../../../components/ContentPvBeacon'
import ArticleFooterCta from '../../../../components/ArticleFooterCta'
import ArticleEngagementPanel, { ArticleSupportCard } from '../../../../components/ArticleEngagementPanel'
import ArticleDistributeButton from '../../../../components/ArticleDistributeButton'
import ArticleGuestDistributeButton from '../../../../components/ArticleGuestDistributeButton'
import ArticleHeaderActions from '../../../../components/ArticleHeaderActions'
import ContentProofCard from '../../../../components/ContentProofCard'
import CopyMarkdownButton from './CopyMarkdownButton'
import RevertToDraftButton from '../../../../components/RevertToDraftButton'
import { parseResearchSourcePath } from '../../../../../../lib/research/researchGitHubQueue'
import DownloadPptButton from './DownloadPptButton'
import EncryptedArticle from './EncryptedArticle'
import ResearchBody from './ResearchBody'
import MaintenanceNotice from '../../../../components/MaintenanceNotice'
import { MAINTENANCE_NOTICE } from '../../../../../../lib/content/maintenanceContent'
import { isMaintenanceResearchActive } from '../../../../../../lib/content/maintenanceRuntime'
import RanbiPaywall from '../../../../components/RanbiPaywall'
import LifeTrafficTest from './LifeTrafficTest'
import RebuttalPersonalityTest from './RebuttalPersonalityTest'
import AShareCompanyList from './AShareCompanyList'
import { taxonomyForResearch } from '../../../../../../lib/content/contentTaxonomy'
import { topicDisclaimerKind } from '../../../../../../lib/content/topicDisclaimers'
import TopicDisclaimer from '../../../../components/TopicDisclaimer'
import { getContentProofCredential } from '../../../../../../lib/content/contentProofRegistry'
import { resolveContentVersion } from '../../../../../../lib/content/contentEditCount'

const SITE_URL = 'https://2aran.com'
const SITE_TITLE = '涂阿燃（tuaran）的网络日志'
const AVATAR_URL = avatarAbsoluteUrl(SITE_URL)
const A_SHARE_LIST_SLUG = 'a-share-company-list'
export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }) {
  const { category, slug } = await params
  if (await isMaintenanceResearchActive(category, slug)) {
    return {
      title: MAINTENANCE_NOTICE,
      robots: { index: false, follow: false },
    }
  }
  const entry = await getRuntimeResearchEntry(category, slug)
  if (!entry) {
    return {
      title: `内容未找到 · ${SITE_TITLE}`,
      robots: { index: false, follow: false },
    }
  }

  const url = `${SITE_URL}/articles/research/${entry.category}/${entry.slug}`
  const title = entry.title
  const shareTitle = buildResearchShareTitle(entry)
  const description = entry.summary || `${CATEGORY_META[entry.category]?.label || ''}：${entry.title}`
  const isEncrypted = entry.encrypted
  const ogImage = buildArticleOgUrl({
    title: shareTitle,
    description,
    category: CATEGORY_META[entry.category]?.label || '分析',
    date: entry.date,
  })

  return {
    title,
    description,
    alternates: { canonical: url },
    keywords: ['涂阿燃', 'tuaran', '分析', CATEGORY_META[entry.category]?.label, ...(entry.tags || [])].filter(Boolean),
    robots: {
      index: !isEncrypted,
      follow: !isEncrypted,
      googleBot: { index: !isEncrypted, follow: !isEncrypted },
    },
    openGraph: {
      title: shareTitle,
      description,
      url,
      siteName: SITE_TITLE,
      locale: 'zh_CN',
      type: 'article',
      publishedTime: entry.publishedTime,
      modifiedTime: entry.modifiedTime,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${shareTitle} 分享卡片` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: shareTitle,
      description,
      images: [ogImage],
    },
  }
}

export default async function ResearchDetailPage({ params }) {
  const { category, slug } = await params
  if (!RESEARCH_CATEGORIES.includes(category)) notFound()
  if (await isMaintenanceResearchActive(category, slug)) return <MaintenanceNotice />
  const entry = await getRuntimeResearchEntry(category, slug)
  if (!entry) notFound()
  if (entry.slug !== slug) redirect(`/articles/research/${entry.category}/${entry.slug}`)

  const isEncrypted = entry.encrypted
  const isAShareCompanyList = entry.category === 'companies' && entry.slug === A_SHARE_LIST_SLUG
  const assistance = entry.assistance || entry.source || ''
  const variantList = isEncrypted ? [] : Array.isArray(entry.variants) && entry.variants.length > 0
    ? entry.variants
    : [{ id: assistance || 'claude-code', label: '', content: entry.content }]
  const renderedVariants = isEncrypted || isAShareCompanyList
    ? []
    : variantList.map((variant, index) => {
        const rendered = renderMarkdown(variant.content, {
          images: index === 0 ? entry.images || [] : [],
          seed: `${entry.category}:${entry.slug}:${variant.id}`,
          title: entry.title,
        })
        const { bodyHtml, footnoteHtml } = splitResearchEndNotes(rendered)
        return {
          id: variant.id,
          label: variant.label || variant.id,
          content: variant.content,
          html: bodyHtml,
          footnoteHtml,
          toc: extractToc(variant.content),
        }
      })
  // 一键复制/分发用的 Markdown：标题 + 正文 + 配图（不含 YAML frontmatter）；加密文章不提供
  const markdownDoc = isEncrypted || isAShareCompanyList ? '' : buildResearchMarkdownDocument(entry.content, {
    images: entry.images || [],
    seed: `${entry.category}:${entry.slug}:${variantList[0]?.id || assistance || 'assistance'}`,
    title: entry.title,
    intro: AUTHOR_INTRO_MARKDOWN,
  })
  const categoryLabel = entry.contentTypeLabel || CATEGORY_META[entry.category]?.label || entry.category
  const isAShareResearch = isAShareResearchEntry(entry)
  const isCryptoResearch = isCryptoAssetObservation(entry)
  const categoryHref = isAShareResearch
    ? '/a-share-research'
    : isCryptoResearch
      ? '/crypto-research'
    : entry.contentType === 'engineering_case'
    ? '/articles?tab=engineering-cases'
    : entry.contentType === 'build_log'
      ? '/articles?tab=build-logs'
      : entry.category === 'topics'
    ? entry.topicType === 'tech'
      ? '/articles?tab=tech'
      : '/articles?tab=other'
    : `/articles?tab=${entry.category}`
  const url = `${SITE_URL}/articles/research/${entry.category}/${entry.slug}`
  const shareTitle = buildResearchShareTitle(entry)
  const shareText = isAShareCompanyObservation(entry)
    ? shareTitle
    : entry.summary || entry.tldr || entry.title
  const articleKey = `research:${entry.category}:${entry.slug}`
  const paidKeys = await readPaidResourceKeys(getD1)
  const isPaidUnlock = paidKeys.includes(articleKey)
  const researchTaxonomy = taxonomyForResearch(entry)
  const disclaimerKind = topicDisclaimerKind({
    ...researchTaxonomy,
    title: entry.title,
    slug: entry.slug,
    tags: entry.tags,
    href: `/articles/research/${entry.category}/${entry.slug}`,
  })
  const sourcePath = parseResearchSourcePath(`research/${entry.category}/${entry.filename || ''}`)?.sourcePath || ''
  const proofCredential = getContentProofCredential(articleKey)
  const showLifeTrafficTest = entry.category === 'topics' && entry.slug === 'lifetime-human-attention-traffic-pv-uv'
  const showRebuttalPersonalityTest = entry.category === 'topics' && entry.slug === 'rebuttal-personality-communication-pattern'
  const companyListHeading = '\n## 公司名单\n'
  const companyListFooterHeading = '\n## 信息来源与说明\n'
  const companyListStart = isAShareCompanyList ? entry.content.indexOf(companyListHeading) : -1
  const companyListFooterStart = isAShareCompanyList ? entry.content.indexOf(companyListFooterHeading) : -1
  const companyListIntro = isAShareCompanyList && companyListStart >= 0
    ? entry.content.slice(0, companyListStart)
    : ''
  const companyListFooter = isAShareCompanyList && companyListFooterStart >= 0
    ? entry.content.slice(companyListFooterStart)
    : ''
  const initialCompanyPage = isAShareCompanyList
    ? await readContentAsset('/generated/a-shares/page-1.json')
    : null

  const relatedPool = (await listRuntimeResearchByCategory(entry.category)).filter((e) => e.slug !== entry.slug)
  const related =
    isAShareResearch
      ? relatedPool.filter(isAShareCompanyObservation).slice(0, 3)
      : entry.category === 'companies'
      ? [
          ...relatedPool.filter((e) => !isAShareResearchEntry(e) && entry.companyType && e.companyType === entry.companyType),
          ...relatedPool.filter((e) => !isAShareResearchEntry(e) && (!entry.companyType || e.companyType !== entry.companyType)),
        ].slice(0, 3)
      : relatedPool.slice(0, 3)

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: entry.title,
    description: entry.summary || undefined,
    inLanguage: 'zh-CN',
    datePublished: entry.publishedTime,
    dateModified: entry.modifiedTime,
    keywords: entry.tags?.length ? entry.tags.join(', ') : undefined,
    author: {
      '@type': 'Person',
      name: '涂阿燃',
      url: SITE_URL,
      sameAs: [
        'https://juejin.cn/user/1521379823340792',
        'https://github.com/TUARAN',
        'https://x.com/Anthony404',
      ],
    },
    publisher: {
      '@type': 'Organization',
      name: 'TUARAN',
      url: SITE_URL,
      logo: { '@type': 'ImageObject', url: AVATAR_URL },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    image: entry.images?.length ? entry.images.map((image) => image.src) : undefined,
    interactionStatistic: {
      '@type': 'InteractionCounter',
      interactionType: { '@type': 'ReadAction' },
      userInteractionCount: entry.pv || 0,
    },
  }

  const breadcrumbData = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '知识库', item: `${SITE_URL}/articles` },
      {
        '@type': 'ListItem',
        position: 2,
        name: categoryLabel,
        item: `${SITE_URL}${categoryHref}`,
      },
      { '@type': 'ListItem', position: 3, name: entry.title, item: url },
    ],
  }

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-6 sm:py-8">
      <JsonLd id={`research-jsonld-${entry.category}-${entry.slug}`} data={structuredData} />
      <JsonLd id={`research-breadcrumb-${entry.category}-${entry.slug}`} data={breadcrumbData} />

      <ArticleDetailHeader
        taxonomy={researchTaxonomy}
        categoryHref={categoryHref}
        categoryLabel={isAShareResearch ? 'A股调研' : isCryptoResearch ? '加密调研' : categoryLabel}
        dateLabel={entry.dateLabel || entry.date}
        dateTime={entry.dateTimeIso || entry.date}
        version={resolveContentVersion(entry)}
        readingMinutes={entry.readingMinutes}
        pvNode={(
          <ContentPvBeacon
            category={entry.category}
            slug={entry.slug}
            display
            initialPv={entry.pv}
            prefix="·"
          />
        )}
        metaExtras={(
          <>
          {!isAShareResearch && entry.companyType && COMPANY_TYPE_META[entry.companyType] ? (
            <>
              <span aria-hidden="true">·</span>
              <Link
                href={`/articles?tab=companies&company_type=${entry.companyType}`}
                className="research-pill research-pill-blue"
              >
                {COMPANY_TYPE_META[entry.companyType].label}
              </Link>
            </>
          ) : null}
          {entry.hasAssessment ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="research-pill research-pill-accent">
                测评
              </span>
            </>
          ) : null}
          {entry.reviewReady ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="research-pill research-pill-accent">
                编辑精选
              </span>
            </>
          ) : null}
          {entry.showAssistance && assistance && !isEncrypted ? (
            <>
              <span aria-hidden="true">·</span>
              <Link href="/editorial" className="underline decoration-dotted underline-offset-4">
                协助：{entry.assistanceLabel || entry.sourceLabel || 'TUARAN'}
              </Link>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <ContentProofCard credential={proofCredential} contentKey={articleKey} title={entry.title} inline />
          </>
        )}
        actions={(
          <ArticleHeaderActions
            title={shareTitle}
            text={shareText}
            url={url}
            actionsEnabled={!isEncrypted}
            ownerMeta={{
              author: 'TUARAN',
              assistance: entry.assistance,
              assistanceLabel: entry.assistanceLabel,
              model: entry.model,
            }}
            readerActions={!isAShareCompanyList ? (
              <>
                <ArticleGuestDistributeButton
                  title={entry.title}
                  url={url}
                  summary={entry.summary || entry.tldr || ''}
                  tags={entry.tags || []}
                />
                <CopyMarkdownButton markdown={markdownDoc} />
              </>
            ) : null}
          >
            {!isAShareCompanyList ? <>
              <ArticleDistributeButton
                category={entry.category}
                slug={entry.slug}
                title={entry.title}
                url={url}
                summary={entry.summary || entry.tldr || ''}
                tags={entry.tags || []}
                markdown={markdownDoc}
              />
              <DownloadPptButton
                  title={entry.title}
                  subtitle={entry.tldr || entry.summary || ''}
                  fileBaseName={entry.slug}
                  images={entry.images || []}
                  variants={renderedVariants.map((v) => ({ id: v.id, content: v.content }))}
              />
              {sourcePath ? <RevertToDraftButton sourcePath={sourcePath} /> : null}
            </> : null}
          </ArticleHeaderActions>
        )}
        title={entry.title}
        summary={entry.tldr || entry.summary}
        summaryLabel={entry.tldr ? 'TL;DR' : ''}
        tags={entry.tags || []}
        paid={isPaidUnlock}
      />

      {showRebuttalPersonalityTest && !isEncrypted ? <RebuttalPersonalityTest /> : null}

      {showLifeTrafficTest && !isEncrypted ? <LifeTrafficTest /> : null}

      {isEncrypted ? (
        <EncryptedArticle
          payload={entry.encryptedPayload}
          storageKey={`research-dec:${entry.category}:${entry.slug}`}
        />
      ) : isAShareCompanyList ? (
        <AShareCompanyList
          introHtml={renderMarkdown(companyListIntro)}
          footerHtml={renderMarkdown(companyListFooter)}
          initialPage={initialCompanyPage}
        />
      ) : (
        <RanbiPaywall resourceKey={articleKey} unitLabel="文章">
          <ResearchBody
            variants={renderedVariants}
            rail={<ArticleSupportCard articleKey={articleKey} />}
          />
        </RanbiPaywall>
      )}
      {isEncrypted || isAShareCompanyList ? (
        <div className="mt-8 max-w-sm">
          <ArticleSupportCard articleKey={articleKey} variant="band" />
        </div>
      ) : null}
      <ArticleEngagementPanel articleKey={articleKey} related={related} />

      {!isEncrypted && !isAShareCompanyList ? (
        <ResearchBoundaryFootnotes variants={renderedVariants} />
      ) : null}

      <div id="comments" className="scroll-mt-24">
        <ArticleComments articleKey={articleKey} />
      </div>
      <TopicDisclaimer kind={disclaimerKind} className="mt-8" />
      <ArticleFooterCta contentKey={articleKey} />
    </div>
  )
}
