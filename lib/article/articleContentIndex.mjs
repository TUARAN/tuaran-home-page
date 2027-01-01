import { contentKeyFor } from '../content/contentKey.mjs'
import { summaryFromArticle } from '../site/articleSummary.js'
/**
 * 把在线文章正文映射成统一内容索引条目。
 * article_posts 是事实源；该返回值只用于维护 content_index 投影。
 */
export function articlePostToContentEntry(post) {
  const timestamp = post.publishedAt || post.updatedAt || post.createdAt
  const href = post.slug === 'diary-self-reflection' ? '/diary' : `/articles/${post.slug}`
  return {
    contentKey: contentKeyFor('article', post.slug),
    type: 'article',
    category: 'posts',
    slug: post.slug,
    title: post.title,
    summary: summaryFromArticle({ summary: post.summary, plainText: post.contentText, title: post.title, max: 160 }),
    tags: post.tags || [],
    href,
    date: timestamp ? new Date(timestamp).toISOString().slice(0, 10) : '',
    status: post.status === 'published' ? 'published' : 'draft',
    source: 'manual',
  }
}
