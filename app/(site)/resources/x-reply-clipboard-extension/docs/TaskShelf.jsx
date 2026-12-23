import { X_EXTENSION_TASK_GROUPS, X_EXTENSION_TASK_SHELF } from '../../../../../lib/community/xExtensionTaskShelf'

const GROUPS = X_EXTENSION_TASK_GROUPS.map((group) => ({
  ...group,
  tasks: X_EXTENSION_TASK_SHELF.filter((task) => task.group === group.id),
}))

export default function TaskShelf() {
  return (
    <div className="space-y-4" data-xrc-task-shelf>
      {GROUPS.map((group) => (
        <section key={group.id} className="rounded-2xl border border-[var(--site-line)] bg-[var(--site-panel)] p-4">
          <h3 className="m-0 text-[14px] font-semibold text-[var(--site-ink)]">{group.label}</h3>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {group.tasks.map((task) => {
              const listed = task.shelf === 'listed'
              return (
                <li
                  key={task.id}
                  className={`rounded-xl border p-3 ${listed ? 'border-[var(--site-line)] bg-[var(--site-panel-strong)]' : 'border-dashed border-[var(--site-line)] opacity-70'}`}
                >
                  <span className="grid gap-1">
                    <span className="font-semibold text-[var(--site-ink)]">
                      {task.label}
                      <small className="ml-2 font-medium text-[var(--site-faint)]">{listed ? '在架' : '已下架'}</small>
                    </span>
                    <span className="text-[12px] leading-5 text-[var(--site-muted)]">{task.summary}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
