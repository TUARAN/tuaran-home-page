import { useState } from 'react'
import { PLANNING_STATUS_META } from './planningUi'
import { projectGroups, stepAction } from './projectDigest.mjs'

const date = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium' })
const muted = 'text-xs text-[var(--admin-muted)]'

function Step({ step, paused, busy, change }) {
  const action = !paused && stepAction(step)
  return (
    <div className="min-w-0 space-y-2 py-1">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 break-words">
          <span className={step.blocked || step.status === 'blocked' ? 'text-amber-700 dark:text-amber-300' : muted}>
            {step.blocked ? '子任务受阻' : PLANNING_STATUS_META[step.status]?.label}
          </span>
          <span className="ml-2">{step.title}</span>
          {step.targetAt ? <span className={`ml-2 ${muted}`}>{date.format(step.targetAt)} 截止</span> : null}
        </div>
        {action ? (
          <button type="button" disabled={busy} aria-label={`${action[0]} · ${step.title}`}
            className="shrink-0 rounded-lg border px-3 py-1.5 text-xs hover:bg-[var(--admin-surface-subtle)] disabled:opacity-50"
            onClick={() => change(step, action[1])}>{action[0]}</button>
        ) : null}
      </div>
      {step.tasks.length > 0 && (
        <details className={muted}>
          <summary className="cursor-pointer">{step.tasks.length} 项任务 · 已完成 {step.tasks.filter(t => t.status === 'done').length}</summary>
          {step.tasks.map(t => <p key={t.id}>{PLANNING_STATUS_META[t.status]?.label} · {t.title} {t.blockedReason}</p>)}
        </details>
      )}
    </div>
  )
}

export default function ProjectDigest({ snapshot, onChange, loading, showHistory }) {
  const [saving, setSaving] = useState(false)
  const groups = projectGroups(snapshot)
  const rows = groups.flatMap(g => g.rows)
  const steps = rows.flatMap(r => r.steps)
  const decisions = snapshot.decisions.filter(d => d.status === 'open')
  const history = [...snapshot.events, ...snapshot.decisions.filter(d => d.status !== 'open')]
  const when = item => item.occurredAt || item.decidedAt || item.updatedAt
  history.sort((a, b) => when(b) - when(a))
  async function change(step, status) {
    setSaving(true)
    try { await onChange(step, status) } finally { setSaving(false) }
  }
  return (
    <section aria-label="项目规划" className="space-y-5 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="m-0 text-xl font-semibold">{rows.length} 个项目</h2>
        <span className={muted}>里程碑 · 执行中 {steps.filter(s => s.rank === 1).length} · 受阻 {steps.filter(s => s.rank === 0).length} · 待执行 {steps.filter(s => s.rank === 2).length}</span>
      </div>
      {decisions.length > 0 && <details open><summary className="cursor-pointer">待决策 · {decisions.length}</summary>
        {decisions.map(d => <p key={d.id}>{d.title} {d.context}</p>)}</details>}
      {history.length > 0 && <details open={showHistory}>
        <summary className={`cursor-pointer ${muted}`}>近期动态与决策 · {history.length}</summary>
        <div className="max-h-64 overflow-auto">{history.map((item, i) => (
          <p key={i}><span className={muted}>{date.format(when(item))}</span>　{item.title} {item.conclusion || item.description}</p>
        ))}</div>
      </details>}
      {!rows.length && <p>目前没有项目记录。</p>}
      {groups.map(group => {
        const active = group.rows.filter(row => row.steps.some(step => step.rank <= 1)).length
        return (
          <details key={group.id} open={active > 0} className="overflow-hidden rounded-xl border bg-[var(--admin-surface)]">
            <summary className="cursor-pointer bg-[var(--admin-surface-subtle)] px-4 py-3 font-semibold hover:underline">
              {group.title}　<span className={muted}>{group.rows.length} 个项目{active ? ` · ${active} 个执行中或受阻` : ''}</span>
            </summary>
            <div className="divide-y">{group.rows.map(row => (
              <div key={row.id} className="grid gap-1 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] md:gap-5">
                <div className="break-words pt-1 font-medium">{row.name} {row.paused && '· 已暂停'}</div>
                <div className="min-w-0">
                  {row.steps.length === 0 && <span className={muted}>{row.next || '暂无下一步'}</span>}
                  {row.steps.map(step => <Step key={step.id} step={step} paused={row.paused} busy={loading || saving} change={change} />)}
                </div>
              </div>
            ))}</div>
          </details>
        )
      })}
    </section>
  )
}
