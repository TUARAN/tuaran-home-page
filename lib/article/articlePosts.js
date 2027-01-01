import { getD1 } from '../db/d1'
import { taxonomyForArticle } from '../content/contentTaxonomy'
import { summaryFromArticle } from '../site/articleSummary.js'

export const EMPTY_ARTICLE_DOC = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

export function rowToArticlePost(row) {
  if (!row) return null
  const contentText = row.content_text || ''
  return {
    id: row.id,
    slug: row.slug,
    title: row.title || '',
    summary: summaryFromArticle({ summary: row.summary, plainText: contentText, title: row.title || '', max: 500 }),
    coverUrl: row.cover_url || '',
    content: parseJson(row.content_json, EMPTY_ARTICLE_DOC),
    contentText,
    tags: parseJson(row.tags_json, []),
    status: row.status === 'published' ? 'published' : 'draft',
    revision: Number(row.revision) || 1,
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
    publishedAt: row.published_at == null ? null : Number(row.published_at),
  }
}

export function articlePostToKnowledgeItem(post) {
  const timestamp = post.publishedAt || post.updatedAt || post.createdAt
  const date = timestamp ? new Date(timestamp).toISOString().slice(0, 10) : ''
  const href = post.slug === 'diary-self-reflection' ? '/diary' : `/articles/${post.slug}`
  return {
    id: `post-db:${post.id}`,
    kind: 'posts',
    tagLabel: '文章',
    columnCategory: 'uncategorized',
    columnCategoryLabel: '未分类',
    ...taxonomyForArticle({
      category: '工程化',
      slug: post.slug,
      href,
      title: post.title,
    }),
    title: post.title,
    summary: summaryFromArticle({ summary: post.summary, plainText: post.contentText, title: post.title, max: 160 }),
    date,
    sortKey: timestamp ? new Date(timestamp).toISOString().replace('Z', '') : '',
    href,
    pvKey: `article/${post.slug}`,
    pv: null,
    image: post.coverUrl ? { src: post.coverUrl, alt: `${post.title} 封面` } : null,
  }
}

function dbOrNull() {
  try {
    return getD1()
  } catch {
    return null
  }
}

export async function listPublishedArticlePosts({ metadataOnly = false } = {}) {
  const db = dbOrNull()
  if (!db) return []
  try {
    const result = await db
      .prepare(
        `SELECT ${metadataOnly
          ? 'id, slug, title, summary, cover_url, tags_json, status, created_at, updated_at, published_at, substr(content_text, 1, 160) AS content_text'
          : '*'} FROM article_posts
         WHERE status = 'published'
         ORDER BY published_at DESC, updated_at DESC`
      )
      .all()
    return (result?.results || []).map(rowToArticlePost)
  } catch {
    return []
  }
}

export async function getPublishedArticlePostBySlug(slug) {
  const db = dbOrNull()
  if (!db || !slug) return null
  try {
    const row = await db
      .prepare("SELECT * FROM article_posts WHERE slug = ? AND status = 'published' LIMIT 1")
      .bind(slug)
      .first()
    return rowToArticlePost(row)
  } catch {
    return null
  }
}

export function normalizeSlug(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
}

export function normalizeTags(value) {
  const source = Array.isArray(value) ? value : String(value || '').split(/[,，]/)
  return [...new Set(source.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 12)
}
