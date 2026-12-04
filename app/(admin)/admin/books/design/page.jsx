import AdminBook, { AdminBookChapter } from '../../../components/AdminBook'
import { BookProse, BookSection } from '../../../components/ResearchBook'
import AdminPageGate from '../../../components/AdminPageGate'
import { AdminPage, StatusPill } from '../../../components/ui'
import { outlineBook, splitMarkdownBlocks } from '../../../../../lib/admin/bookOutline'
import { renderMarkdown } from '../../../../../lib/research/markdown'
import audit from '../../../../../docs/context/ui-ux-audit-roadmap.md?raw'
import language from '../../../../../docs/specs/site-design-language.md?raw'
import motion from '../../../../../docs/specs/loading-motion-system.md?raw'
import bookReader from '../../../../../docs/specs/resource-book-reader.md?raw'
import { countAuditTasks } from './designDocuments'

export const metadata = {
  title: 'UI 设计',
  description: '站点设计规范、UI 交互审计与改造记录，仅站长可见。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

const BOOK = {
  spine: 'UI 设计',
  slogan: '先让人看懂这一页',
  subtitle: '纸色、字号、动作与验收',
  line: '字要站得住，点得到，等得明。规范先管这三件事。',
}

const documents = [
  { id: 'audit', title: 'UI / 交互审计与改造清单', source: 'docs/context/ui-ux-audit-roadmap.md', markdown: audit, showProgress: true },
  { id: 'language', title: '站点设计语言', source: 'docs/specs/site-design-language.md', markdown: language },
  { id: 'motion', title: '加载与等待反馈规范', source: 'docs/specs/loading-motion-system.md', markdown: motion },
  { id: 'book-reader', title: '资源书籍阅读模板', source: 'docs/specs/resource-book-reader.md', markdown: bookReader },
]

const documentLinks = {
  'ui-ux-audit-roadmap.md': '/admin/books/design#audit',
  'site-design-language.md': '/admin/books/design#language',
  'loading-motion-system.md': '/admin/books/design#motion',
  'resource-book-reader.md': '/admin/books/design#book-reader',
  'seo-geo-growth-roadmap.md': '/admin/seo#growth-roadmap',
}

function renderDocument(markdown) {
  const linked = markdown.replace(/\[([^\]]+)\]\(([^)]+\.md)\)/g, (match, label, target) => {
    if (/^https?:\/\//.test(target)) return match
    const destination = documentLinks[target.split('/').pop()]
    return destination ? `[${label}](${destination})` : `${label}（仓库文档：\`${target}\`）`
  })
  return renderMarkdown(linked)
}

function documentPart(document) {
  const blocks = splitMarkdownBlocks(document.markdown)
  const items = []
  if (blocks.intro) items.push({ id: document.id, title: '概览', body: blocks.intro, source: true })
  blocks.sections.forEach((section, index) => {
    items.push({
      id: `${document.id}-section-${index + 1}`,
      title: section.title,
      lead: section.lead,
      sections: section.sections.map((sub, subIndex) => ({
        id: `${document.id}-section-${index + 1}-${subIndex + 1}`,
        title: sub.title,
        body: sub.body,
      })),
    })
  })
  return { id: document.id, label: document.title, items }
}

function Prose({ markdown }) {
  if (!markdown) return null
  return (
    <BookProse>
      <div
        className="prose prose-sm max-w-none dark:prose-invert [&>:first-child]:mt-0 [&>:last-child]:mb-0"
        dangerouslySetInnerHTML={{ __html: renderDocument(markdown) }}
      />
    </BookProse>
  )
}

export default function AdminDesignPage() {
  const progress = countAuditTasks(audit)
  const groups = outlineBook(documents.map(documentPart))
  const byId = new Map(documents.map((document) => [document.id, document]))

  return (
    <AdminPageGate label="UI 设计" returnTo="/admin/books/design">
      <AdminPage hideTitle title="UI 设计">
        <AdminBook title={BOOK.spine} slogan={BOOK.slogan} description={BOOK.subtitle} line={BOOK.line} groups={groups}>
          {groups.flatMap((group) => group.items.map((item) => ({ ...item, document: byId.get(group.id) }))).map((item) => (
            <AdminBookChapter
              key={item.id}
              id={item.id}
              chapter={item.chapter}
              title={item.heading}
              running={BOOK.slogan}
              description={item.source ? `记录来源：${item.document.source}` : undefined}
              actions={item.document.showProgress && item.source && progress.total ? <StatusPill tone="info" size="sm">{progress.completed}/{progress.total} 项完成</StatusPill> : undefined}
            >
              <Prose markdown={item.body || item.lead} />
              {item.sections?.map((section) => (
                <BookSection key={section.id} id={section.id} num={section.num} title={section.heading}>
                  <Prose markdown={section.body} />
                </BookSection>
              ))}
            </AdminBookChapter>
          ))}
        </AdminBook>
      </AdminPage>
    </AdminPageGate>
  )
}
