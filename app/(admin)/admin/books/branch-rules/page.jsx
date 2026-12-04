import AdminBook, { AdminBookChapter } from '../../../components/AdminBook'
import { BookProse } from '../../../components/ResearchBook'
import AdminPageGate from '../../../components/AdminPageGate'
import { AdminPage } from '../../../components/ui'
import { outlineBook } from '../../../../../lib/admin/bookOutline'
import { renderMarkdown } from '../../../../../lib/research/markdown'
import rules from '../../../../../docs/specs/branch-management.md?raw'

export const metadata = {
  title: '分支规范',
  description: '分支命名、生命周期、数量上限、合并后清理、追溯与归档规则，仅站长可见。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

const BOOK = {
  spine: '分支规范',
  slogan: '合流要留得住来路',
  subtitle: '分支怎么开、怎么合、怎么收',
  line: '分支是临时的。命名、数量、合并和归档，都为了让后来的人还能顺着记录找到这次改动从哪来。',
}

const PARTS = [
  { id: 'model', label: '模型', titles: ['基本模型', '预览与部署'] },
  { id: 'open', label: '开与收', titles: ['命名', '生命周期', '数量上限'] },
  { id: 'merge', label: '合并', titles: ['合并方式', '合并后清理', '合并后追溯', '归档'] },
  { id: 'daily', label: '日常', titles: ['标签', '依赖与磁盘', 'Worktree：任务型与智能体槽位', '工作区卫生', '不做的事', '每周自检'] },
]

const LINKS = {
  'issue-first-workflow.md': '/admin/site-dev',
}

function render(markdown) {
  const linked = markdown.replace(/\[([^\]]+)\]\(([^)]+\.md)\)/g, (match, label, target) => {
    if (/^https?:\/\//.test(target)) return match
    const destination = LINKS[target.split('/').pop()]
    return destination ? `[${label}](${destination})` : `${label}（仓库文档：\`${target}\`）`
  })
  return renderMarkdown(linked)
}

function groupChapters(chapters) {
  const used = new Set()
  const parts = PARTS.map((part) => ({
    id: part.id,
    label: part.label,
    items: part.titles.flatMap((title) => {
      const found = chapters.find((chapter) => chapter.title === title)
      if (!found) return []
      used.add(found.id)
      return [found]
    }),
  })).filter((part) => part.items.length)
  const rest = chapters.filter((chapter) => !used.has(chapter.id))
  if (rest.length) {
    const last = parts.at(-1)
    if (last) last.items.push(...rest)
    else parts.push({ id: 'rest', label: '其余', items: rest })
  }
  return parts
}

export default function AdminBranchRulesPage() {
  const [intro, ...sections] = rules.replace(/^# .+\n/, '').split(/^## /m)
  const chapters = sections.map((section, index) => {
    const split = section.indexOf('\n')
    return { id: `branch-rules-${index + 1}`, title: section.slice(0, split).trim(), body: section.slice(split + 1) }
  })
  const groups = outlineBook([
    { id: 'preface', label: '序 · 全书概览', preface: true, items: [{ id: 'scope', title: '适用范围', body: intro.trim() }] },
    ...groupChapters(chapters),
  ])

  return (
    <AdminPageGate label="分支规范" returnTo="/admin/books/branch-rules">
      <AdminPage hideTitle title="分支规范">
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
