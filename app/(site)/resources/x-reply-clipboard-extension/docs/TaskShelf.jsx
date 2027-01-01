import taxonomy from '../../../../../tools/x-reply-clipboard-extension/actionTaxonomy.js'

export default function TaskShelf() {
  return (
    <nav aria-label="按动作查看规则" className="divide-y divide-[var(--site-line)] rounded-2xl border border-[var(--site-line)] px-4" data-xrc-task-shelf>
      {taxonomy.CATEGORIES.map(({ id, label, icon }) => (
        <div key={id} className="grid grid-cols-[5rem_1fr] gap-2 py-2">
          <a href={`#task-${id}`} className="font-semibold text-[var(--site-ink)]">
            <span aria-hidden="true" className="mr-2">{icon}</span>{label}
          </a>
          <div className="flex flex-wrap gap-x-4 text-[13px]">
            {id === 'sense' && <span>读内容、看主页、选目标，随任务执行</span>}
            {taxonomy.TASK_FAMILIES.filter(item => item.categoryId === id).map(({ anchor, label }) => (
              <a key={anchor} href={`#${anchor}`} className="underline decoration-[var(--site-line-strong)] underline-offset-4">{label}</a>
            ))}
          </div>
        </div>
      ))}
    </nav>
  )
}
