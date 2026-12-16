'use client'

import { useMemo, useState } from 'react'

import {
  distributionCatalogStats,
  getDistributionCatalogShape,
  listDistributionCatalogShapes,
  supportedCatalogPlaybookIds,
} from '../../../lib/distribution/platformCatalog.js'

function selectedIn(ids, selected) {
  return ids.filter((id) => selected.includes(id))
}

export default function DistributionCatalogBoard({
  shape: controlledShape,
  onShapeChange,
  selectedIds: controlledSelected,
  onSelectedIdsChange,
  interactive = false,
  intro = '',
  children = null,
}) {
  const shapes = listDistributionCatalogShapes()
  const [innerShape, setInnerShape] = useState(controlledShape || 'article')
  const shapeId = controlledShape || innerShape
  const catalogShape = getDistributionCatalogShape(shapeId) || shapes[0]
  const supportedIds = useMemo(
    () => supportedCatalogPlaybookIds(catalogShape.id),
    [catalogShape.id],
  )
  const [innerSelected, setInnerSelected] = useState(() => supportedCatalogPlaybookIds(controlledShape || 'article'))
  const selected = controlledSelected || innerSelected
  const stats = distributionCatalogStats(catalogShape.id)
  const chosenSupported = selectedIn(supportedIds, selected)

  function setShape(next) {
    if (onShapeChange) onShapeChange(next)
    else {
      setInnerShape(next)
      setInnerSelected(supportedCatalogPlaybookIds(next))
    }
  }

  function setSelected(next) {
    const allowed = new Set(supportedIds)
    const cleaned = next.filter((id) => allowed.has(id))
    if (onSelectedIdsChange) onSelectedIdsChange(cleaned)
    else setInnerSelected(cleaned)
  }

  function toggleOne(id) {
    if (!interactive || !supportedIds.includes(id)) return
    setSelected(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  }

  function toggleMany(ids, on) {
    if (!interactive) return
    if (on) setSelected([...new Set([...selected, ...ids])])
    else setSelected(selected.filter((id) => !ids.includes(id)))
  }

  return (
    <section className="rounded-2xl border border-[#e4e7ee] bg-[#f6f7fb] p-4 text-[#1c2430] dark:border-[#2a3442] dark:bg-[#10161d] dark:text-slate-100 sm:p-5" aria-label={catalogShape.verb}>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="内容形态">
        {shapes.map((item) => {
          const active = item.id === catalogShape.id
          const itemStats = distributionCatalogStats(item.id)
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setShape(item.id)}
              className={`rounded-full border px-3 py-1.5 text-sm ${active ? 'border-[#15181e] bg-[#15181e] text-white dark:border-emerald-300 dark:bg-emerald-300 dark:text-slate-950' : 'border-[#d5d9e2] bg-white text-[#3c4553] dark:border-[#33404e] dark:bg-[#0d131a] dark:text-slate-300'}`}
            >
              {item.label}
              <span className={`ml-1.5 text-xs ${active ? 'text-white/70 dark:text-slate-950/70' : 'text-[#8b93a1]'}`}>
                {itemStats.supported}/{itemStats.total}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="m-0 text-base font-semibold">{catalogShape.verb}</h3>
          <p className="mb-0 mt-1 text-sm text-[#5d6674] dark:text-slate-400">
            已支持 {stats.supported}/{stats.total} 个平台
            {interactive ? ` · 已选 ${chosenSupported.length}/${stats.supported}` : ''}
          </p>
        </div>
        <label className={`inline-flex items-center gap-2 text-sm ${interactive && supportedIds.length ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
          <input
            type="checkbox"
            checked={supportedIds.length > 0 && chosenSupported.length === supportedIds.length}
            disabled={!interactive || supportedIds.length === 0}
            onChange={(event) => toggleMany(supportedIds, event.target.checked)}
          />
          全选已支持
        </label>
      </div>
      {intro ? <p className="mb-0 mt-3 text-sm leading-7 text-[#5d6674] dark:text-slate-400">{intro}</p> : null}
      {catalogShape.summary ? <p className="mb-0 mt-2 text-sm leading-7 text-[#5d6674] dark:text-slate-400">{catalogShape.summary}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}

      <div className="mt-4 divide-y divide-[#e4e7ee] dark:divide-[#2a3442]">
        {catalogShape.groups.map((group) => {
          const groupSupported = group.platforms.filter((item) => item.supported).map((item) => item.playbookId)
          const groupChosen = selectedIn(groupSupported, selected)
          return (
            <fieldset key={group.id} className="m-0 border-0 py-4">
              <legend className="flex w-full items-center gap-3 px-0 text-sm font-medium">
                <span>{group.label}</span>
                <span className="text-xs font-normal text-[#8b93a1]">
                  {group.platforms.filter((item) => item.supported).length}/{group.platforms.length}
                </span>
                <label className={`ml-auto inline-flex items-center gap-1.5 text-xs font-normal text-[#5d6674] dark:text-slate-400 ${interactive && groupSupported.length ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                  <input
                    type="checkbox"
                    checked={groupSupported.length > 0 && groupChosen.length === groupSupported.length}
                    disabled={!interactive || groupSupported.length === 0}
                    onChange={(event) => toggleMany(groupSupported, event.target.checked)}
                  />
                  全选
                </label>
              </legend>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 lg:grid-cols-4">
                {group.platforms.map((item) => {
                  const checked = item.supported && selected.includes(item.playbookId)
                  const disabled = !interactive || !item.supported
                  return (
                    <label
                      key={item.id}
                      className={`flex min-w-0 items-center gap-2 rounded-lg px-1 py-1 text-sm ${disabled ? 'cursor-not-allowed text-[#8b93a1]' : 'cursor-pointer'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleOne(item.playbookId || item.id)}
                      />
                      <span className="min-w-0 leading-5">{item.label}</span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          )
        })}
      </div>
    </section>
  )
}
