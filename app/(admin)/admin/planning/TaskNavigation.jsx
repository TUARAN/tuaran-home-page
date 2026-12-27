import Link from 'next/link'

const groups = [
  { id: 'schedule', label: '任务安排', tab: 'pool', href: '/admin/planning' },
  { id: 'execution', label: '执行记录', href: '/admin/ops' },
  { id: 'projects', label: '项目规划', tab: 'portfolio', href: '/admin/planning?tab=portfolio' },
]

export default function TaskNavigation({ activeGroup, selectTab }) {
  return (
    <nav aria-label="东尼任务池分区" className="mb-3 grid grid-cols-3 border-b border-[var(--admin-line-soft)] sm:flex sm:gap-4">
      {groups.map(({ id, label, tab, href }) => {
        const active = id === activeGroup
        const className = `border-b-2 px-2 py-2 text-center text-sm ${active
          ? 'border-[var(--admin-ink)] font-semibold'
          : 'border-transparent text-[var(--admin-muted)] hover:text-[var(--admin-ink)]'}`
        return tab && selectTab ? (
          <button type="button" key={id} className={className} aria-current={active ? 'page' : undefined} onClick={() => selectTab(tab)}>{label}</button>
        ) : (
          <Link key={id} className={className} aria-current={active ? 'page' : undefined} href={href}>{label}</Link>
        )
      })}
    </nav>
  )
}
