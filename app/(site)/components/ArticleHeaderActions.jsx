'use client'

import RssButton from './RssButton'
import SharePageButton from './SharePageButton'
import ReadAloudButton from './ReadAloudButton'
import OwnerOnlyArticleMeta, { getOwnerMetaParts } from './OwnerOnlyArticleMeta'
import OwnerArticleQualityScore from './OwnerArticleQualityScore'
import { useSessionAccount } from './SessionProvider'
import ArticleInlineToolbar, { ArticleInlineToolbarItem } from './ArticleInlineToolbar'

export default function ArticleHeaderActions({
  title,
  text,
  url,
  children,
  readerActions = null,
  actionsEnabled = true,
  className = '',
  ownerMeta,
  contentKey = '',
  speechMarkdown,
}) {
  const { loading, isOwner } = useSessionAccount()
  const metaParts = getOwnerMetaParts(ownerMeta)
  const hasMeta = metaParts.length > 0
  const hasTools = Boolean(actionsEnabled && children)
  const showOwnerMenu = !loading && isOwner && (hasMeta || hasTools)

  return (
    <div className={`article-header-actions ${className}`.trim()}>
      <ArticleInlineToolbar className="article-reader-actions" menuLabel="更多" menuAlign="end">
        {actionsEnabled ? (
          <ArticleInlineToolbarItem keep>
            <SharePageButton title={title} text={text} url={url} />
          </ArticleInlineToolbarItem>
        ) : null}
        {actionsEnabled && speechMarkdown ? (
          <ArticleInlineToolbarItem>
            <ReadAloudButton markdown={speechMarkdown} />
          </ArticleInlineToolbarItem>
        ) : null}
        <ArticleInlineToolbarItem>
          <span data-article-read-aloud-slot="" className="inline-flex items-center empty:hidden" />
        </ArticleInlineToolbarItem>
        {actionsEnabled ? readerActions : null}
        <ArticleInlineToolbarItem>
          <RssButton label="RSS" />
        </ArticleInlineToolbarItem>
      </ArticleInlineToolbar>
      {showOwnerMenu ? (
        <details className="article-owner-actions">
          <summary className="article-owner-actions-trigger" aria-label="展开站长工具">
            <svg viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2.5" y="6" width="9" height="6.5" rx="2" />
              <path d="M4.5 6V4.5a2.5 2.5 0 0 1 5 0V6" />
            </svg>
            <span>站长</span>
            <svg className="article-owner-actions-chevron" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3.5 5.5 3.5 3 3.5-3" />
            </svg>
          </summary>
          <div className="article-owner-actions-popover" aria-label="站长工具">
            {hasMeta ? <OwnerOnlyArticleMeta parts={metaParts} /> : null}
            <OwnerArticleQualityScore contentKey={contentKey} />
            {hasTools ? <div className="article-owner-actions-tools">{children}</div> : null}
          </div>
        </details>
      ) : null}
    </div>
  )
}