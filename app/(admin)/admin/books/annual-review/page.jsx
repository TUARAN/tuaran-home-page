import AdminBook, { AdminBookChapter } from '../../../components/AdminBook'
import { BookProse } from '../../../components/ResearchBook'
import AdminPageGate from '../../../components/AdminPageGate'
import { AdminPage } from '../../../components/ui'
import { outlineBook } from '../../../../../lib/admin/bookOutline'
import { renderMarkdown } from '../../../../../lib/research/markdown'
import review from '../../../../../docs/context/annual-review-2026.md?raw'

export const metadata = {
  title: '智能体年终述职',
  description: 'Opus 5.5 读完全年代码与线上数据，替站点写的 2026 年终述职，仅站长可见。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

const BOOK = {
  spine: '智能体年终述职',
  slogan: '系统搭起来了，读者和收入还没跟上',
  subtitle: 'Opus 5.5 替站点写的 2026 年终述职',
  line: '智能体读完全年提交、Issue 和线上 D1 数据，按主线述职，并对照 5 月审查逐条核账。',
}

// 按正本的二级标题顺序分篇；标题里的「一、」由目录编号代替。
const PARTS = [
  { id: 'overview', label: '总览', count: 2 },
  { id: 'lines', label: '四条主线', count: 4 },
  { id: 'retro', label: '复盘', count: 2 },
  { id: 'next', label: '明年', count: 2 },
]

function render(markdown) {
  return renderMarkdown(markdown)
}

function groupChapters(chapters) {
  let cursor = 0
  const parts = PARTS.map((part) => {
    const items = chapters.slice(cursor, cursor + part.count)
    cursor += part.count
    return { id: part.id, label: part.label, items }
  }).filter((part) => part.items.length)
  const rest = chapters.slice(cursor)
  if (rest.length) parts.at(-1).items.push(...rest)
  return parts
}

export default function AdminAnnualReviewPage() {
  const [intro, ...sections] = review.replace(/^# .+\n/, '').split(/^## /m)
  const chapters = sections.map((section, index) => {
    const split = section.indexOf('\n')
    const title = section.slice(0, split).trim().replace(/^[一二三四五六七八九十]+、/, '').replace(/^附：/, '')
    return { id: `annual-review-${index + 1}`, title, body: section.slice(split + 1) }
  })
  const groups = outlineBook([
    { id: 'preface', label: '序 · 执笔说明', preface: true, items: [{ id: 'byline', title: '执笔与口径', body: intro.trim() }] },
    ...groupChapters(chapters),
  ])

  return (
    <AdminPageGate label="智能体年终述职" returnTo="/admin/books/annual-review">
      <AdminPage hideTitle title="智能体年终述职">
        <AdminBook title={BOOK.spine} slogan={BOOK.slogan} description={BOOK.subtitle} line={BOOK.line} groups={groups}>
          {groups.flatMap((group) => group.items).map((item) => (
            <AdminBookChapter key={item.id} id={item.id} chapter={item.chapter} title={item.heading} running={BOOK.slogan}>
              <BookProse>
                <div
                  className="prose prose-sm max-w-none dark:prose-invert [&>:first-child]:mt-0 [&>:last-child]:mb-0"
                  dangerouslySetInnerHTML={{ __html: render(item.body) }}
                />
              </BookProse>
            </AdminBookChapter>
          ))}
        </AdminBook>
      </AdminPage>
    </AdminPageGate>
  )
}
