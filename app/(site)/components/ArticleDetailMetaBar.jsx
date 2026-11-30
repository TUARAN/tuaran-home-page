'use client'

import ArticleInlineToolbar from './ArticleInlineToolbar'

export { ArticleInlineToolbarItem } from './ArticleInlineToolbar'

export default function ArticleDetailMetaBar({ children, actions }) {
  return (
    <div className="article-detail-meta-bar research-article-meta text-xs">
      <ArticleInlineToolbar className="article-detail-meta-bar__meta" menuLabel="信息">
        {children}
      </ArticleInlineToolbar>
      {actions ? <div className="article-detail-meta-bar__actions">{actions}</div> : null}
    </div>
  )
}