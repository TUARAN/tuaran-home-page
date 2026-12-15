import Link from 'next/link'

export default function AdminSubnav({ label, items, activeId, variant = 'pills' }) {
  return (
    <nav aria-label={label} className={variant === 'underline' ? "mb-5 flex flex-wrap gap-1 border-b border-[var(--admin-line-soft)]" : "mb-6 flex flex-wrap gap-2 border-b border-[#d9d9cf] pb-4 dark:border-[#26313e]"}>
      {items.map((item) => {
        const active = item.id === activeId
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={variant === 'underline' ? `flex items-center border-b-2 px-3 py-2 text-[13px] transition ${active ? 'border-[var(--admin-ink)] font-medium text-[var(--admin-ink)]' : 'border-transparent text-[var(--admin-muted)] hover:text-[var(--admin-ink)]'}` : `rounded-full px-3 py-1.5 text-sm font-medium transition ${
              active
                ? 'bg-[var(--admin-ink)] text-[var(--admin-surface)]'
                : 'border text-[var(--admin-muted)] hover:text-[var(--admin-ink)]'
            }`}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
