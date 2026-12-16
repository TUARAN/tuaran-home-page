'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { AdminPage } from '../../components/ui'
import {
  MAINTENANCE_BATCH_LIMIT,
  applyVisibleSelection,
  parseMaintenancePathInput,
  pruneSelectedPaths,
  resolveMaintenancePaths,
  splitMaintenancePathInput,
  toggleSelectedPath,
  visibleSelectionState,
} from '../../../../lib/content/maintenanceBatch'

const INPUT = 'rounded-lg border border-[#caccc0] bg-white px-3 py-2 text-sm outline-none focus:border-[#a37b3c] dark:border-[#2d3744] dark:bg-[#0f141d] dark:text-gray-100'
const BTN_PRIMARY = 'rounded-lg bg-[#15140f] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#323029] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-100 dark:text-[#10161f] dark:hover:bg-white'
const BTN = 'rounded-lg border border-[#caccc0] bg-white px-3 py-1.5 text-xs font-medium text-[#53554d] hover:bg-[#edefe7] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2d3744] dark:bg-[#10161f] dark:text-gray-300 dark:hover:bg-[#151c25]'
const CHECK = 'mt-0.5 h-4 w-4 shrink-0 accent-[#15140f] dark:accent-gray-100'

async function safeJson(res) {
  try {
    return await res.json()
  } catch {
    return null
  }
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(Number(value))
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  })
}

// datetime-local 的值按浏览器本地时区解析，转成毫秒时间戳再提交。
function localInputToMs(value) {
  if (!value) return null
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : NaN
}

function msToLocalInput(ms) {
  if (!ms) return ''
  const d = new Date(Number(ms))
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function postAction(payload) {
  const res = await fetch('/api/admin/content-maintenance', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await safeJson(res)
  if (!res.ok) throw new Error(data?.message || data?.error || `HTTP_${res.status}`)
  return data
}

function StatusBadge({ item }) {
  if (!item.active) {
    return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">已到期上架</span>
  }
  if (item.restoreAt) {
    return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">定时上架</span>
  }
  return <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">下架中</span>
}

function Row({ item, pending, checked, onToggle, onSchedule, onRestore }) {
  const [restoreInput, setRestoreInput] = useState(msToLocalInput(item.restoreAt))
  useEffect(() => setRestoreInput(msToLocalInput(item.restoreAt)), [item.restoreAt])

  return (
    <tr className="border-t border-[#e4e5dc] align-top dark:border-[#1f2731]">
      <td className="px-3 py-2">
        <input
          type="checkbox"
          checked={checked}
          disabled={pending}
          onChange={() => onToggle(item.path)}
          aria-label={`勾选 ${item.title || item.path}`}
          className={CHECK}
        />
      </td>
      <td className="px-3 py-2">
        {item.title ? (
          <p className="text-sm font-semibold text-[#15140f] dark:text-gray-100">{item.title}</p>
        ) : (
          <p className="text-sm font-medium text-[#6b6d63] dark:text-gray-400">（无标题记录，见路径）</p>
        )}
        <a href={item.path} target="_blank" rel="noreferrer" className="mt-1 block break-all font-mono text-xs text-[#53554d] underline-offset-2 hover:underline dark:text-gray-400">{item.path}</a>
        {item.note ? <p className="mt-1 text-xs text-[#6b6d63] dark:text-gray-400">{item.note}</p> : null}
        {item.inStaticList ? <p className="mt-1 text-xs text-[#8a7a55]">在静态清单内：sitemap / RSS 等构建期产物仍会隐藏，彻底恢复需同步删除代码清单</p> : null}
      </td>
      <td className="whitespace-nowrap px-3 py-2"><StatusBadge item={item} /></td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="datetime-local"
            value={restoreInput}
            onChange={(e) => setRestoreInput(e.target.value)}
            className={`${INPUT} py-1 text-xs`}
          />
          <button type="button" className={BTN} disabled={pending} onClick={() => onSchedule(item.path, restoreInput)}>保存</button>
          {item.restoreAt ? (
            <button type="button" className={BTN} disabled={pending} onClick={() => onSchedule(item.path, '')}>取消定时</button>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-[#6b6d63] dark:text-gray-400">当前：{item.restoreAt ? formatTime(item.restoreAt) : '一直下架'}</p>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-[#6b6d63] dark:text-gray-400">{formatTime(item.updatedAt)}</td>
      <td className="whitespace-nowrap px-3 py-2">
        <button type="button" className={BTN} disabled={pending} onClick={() => onRestore(item.path)}>
          {item.active ? '立即恢复' : '清除记录'}
        </button>
      </td>
    </tr>
  )
}

export default function ContentMaintenanceConsole() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [pendingPath, setPendingPath] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pathText, setPathText] = useState('')
  const [note, setNote] = useState('')
  const [restoreAt, setRestoreAt] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchHits, setSearchHits] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [picked, setPicked] = useState(() => new Map())
  const [selected, setSelected] = useState(() => new Set())
  const [batchRestoreAt, setBatchRestoreAt] = useState('')
  const selectAllRef = useRef(null)

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await fetch('/api/admin/content-maintenance', { cache: 'no-store', credentials: 'same-origin' })
      const data = await safeJson(res)
      if (!res.ok) throw new Error(data?.message || data?.error || `HTTP_${res.status}`)
      setItems(data.items || [])
    } catch (err) {
      setError(err.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    setSelected((current) => pruneSelectedPaths(current, items.map((item) => item.path)))
  }, [items])

  useEffect(() => {
    const query = searchQuery.trim()
    if (!query) {
      setSearchHits([])
      setSearchError('')
      setSearchLoading(false)
      return undefined
    }
    const controller = new AbortController()
    setSearchHits([])
    setSearchError('')
    setSearchLoading(true)
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, limit: '20' })
        const res = await fetch(`/api/admin/content-list?${params}`, {
          cache: 'no-store',
          credentials: 'same-origin',
          signal: controller.signal,
        })
        const data = await safeJson(res)
        if (!res.ok || data?.status !== 'ok') {
          throw new Error(data?.message || data?.error || `HTTP_${res.status}`)
        }
        setSearchHits(Array.isArray(data.items) ? data.items : [])
      } catch (err) {
        if (err?.name === 'AbortError') return
        setSearchHits([])
        setSearchError(err.message || '搜索失败')
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false)
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [searchQuery])

  const visiblePaths = useMemo(() => items.map((item) => item.path), [items])
  const selection = visibleSelectionState(selected, visiblePaths)
  const downPaths = useMemo(() => new Set(items.map((item) => item.path)), [items])
  const draft = useMemo(() => resolveMaintenancePaths([
    ...picked.keys(),
    ...splitMaintenancePathInput(pathText),
  ]), [picked, pathText])
  const selectableHits = useMemo(() => searchHits.map((item) => ({
    item,
    path: parseMaintenancePathInput(item.href || ''),
  })), [searchHits])
  const pickedHitCount = selectableHits.filter((entry) => entry.path && picked.has(entry.path)).length
  const allHitsPicked = selectableHits.some((entry) => entry.path) && selectableHits.filter((entry) => entry.path).every((entry) => picked.has(entry.path))

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = selection.some
  }, [selection.some])

  async function run(key, payload, successText) {
    setPendingPath(key)
    setError('')
    setNotice('')
    try {
      const data = await postAction(payload)
      const missing = Array.isArray(data?.missing) && data.missing.length
        ? ` ${data.missing.length} 条没有下架记录，未改动。`
        : ''
      const rejected = Array.isArray(data?.rejected) && data.rejected.length
        ? ` 未接受：${data.rejected.map((item) => item.input).join('、')}。`
        : ''
      setNotice(`${successText}，前台最多 30 秒内生效。${missing}${rejected}`)
      await load()
      return true
    } catch (err) {
      setError(err.message || '操作失败')
      return false
    } finally {
      setPendingPath('')
    }
  }

  async function handleAdd(e) {
    e.preventDefault()
    if (draft.error === 'TOO_MANY') {
      setError(`一次最多下架 ${MAINTENANCE_BATCH_LIMIT} 条。`)
      return
    }
    if (draft.rejected.length) {
      setError(`这些路径不对：${draft.rejected.map((item) => item.input).join('、')}`)
      return
    }
    if (!draft.paths.length) {
      setError('先勾选内容，或填写站内路径。')
      return
    }
    const ms = localInputToMs(restoreAt)
    if (Number.isNaN(ms)) return setError('恢复时间格式不对。')
    const count = draft.paths.length
    const ok = await run('__add__', { action: 'add', paths: draft.paths, note, restoreAt: ms }, count > 1 ? `已下架 ${count} 条` : '已下架')
    if (ok) {
      setPathText('')
      setNote('')
      setRestoreAt('')
      setPicked(new Map())
      setSearchQuery('')
    }
  }

  function handleSchedule(target, value) {
    const ms = localInputToMs(value)
    if (Number.isNaN(ms)) return setError('恢复时间格式不对。')
    return run(target, { action: 'schedule', path: target, restoreAt: ms }, ms ? '已设置定时上架' : '已取消定时，保持下架')
  }

  function handleRestore(target) {
    if (!window.confirm(`确认恢复上架？\n${target}`)) return
    return run(target, { action: 'restore', path: target }, '已恢复上架')
  }

  function togglePick(path, title) {
    setPicked((current) => {
      const next = new Map(current)
      if (next.has(path)) next.delete(path)
      else next.set(path, { path, title: title || path })
      return next
    })
  }

  function toggleAllHits() {
    const hits = selectableHits.filter((entry) => entry.path)
    setPicked((current) => {
      const next = new Map(current)
      const clear = hits.every((entry) => next.has(entry.path))
      for (const entry of hits) {
        if (clear) next.delete(entry.path)
        else next.set(entry.path, { path: entry.path, title: entry.item.title || entry.path })
      }
      return next
    })
  }

  async function handleBatchSchedule(value) {
    const paths = [...selected]
    if (!paths.length) return
    const ms = localInputToMs(value)
    if (Number.isNaN(ms)) return setError('恢复时间格式不对。')
    const ok = await run(
      '__batch__',
      { action: 'schedule', paths, restoreAt: ms },
      ms ? `已为 ${paths.length} 条设置定时上架` : `已取消 ${paths.length} 条的定时，保持下架`,
    )
    if (ok) {
      setBatchRestoreAt('')
      setSelected(new Set())
    }
  }

  function handleBatchRestore() {
    const paths = [...selected]
    if (!paths.length) return
    const staticCount = items.filter((item) => selected.has(item.path) && item.inStaticList).length
    const preview = paths.slice(0, 8).join('\n')
    const more = paths.length > 8 ? `\n…等 ${paths.length} 条` : ''
    const staticNote = staticCount ? `\n其中 ${staticCount} 条在静态清单内，彻底恢复还需同步删除代码清单。` : ''
    if (!window.confirm(`确认恢复上架这 ${paths.length} 条？\n${preview}${more}${staticNote}`)) return
    return run('__batch__', { action: 'restore', paths }, `已恢复 ${paths.length} 条`)
  }

  const activeCount = items.filter((item) => item.active).length
  const scheduledCount = items.filter((item) => item.active && item.restoreAt).length
  const busy = Boolean(pendingPath)
  const addCount = draft.paths.length

  return (
    <AdminPage
      title="内容下架"
      description="命中的路径只显示「信息维护更新中」，不进任何公开列表、首页推荐与搜索。可以一次勾选多条下架，列表里也可以多选后一起恢复或改定时上架。过了恢复时间自动上架，无需定时任务。"
    >
      {error ? (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">{error}</div>
      ) : null}
      {notice ? (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">{notice}</div>
      ) : null}

      <section className="mb-5 grid gap-3 sm:grid-cols-3">
        {[['下架中', activeCount], ['其中定时上架', scheduledCount], ['记录总数', items.length]].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-[#d5d7cd] bg-white/70 p-4 dark:border-[#252e39] dark:bg-[#10161f]">
            <p className="text-xs text-[#6b6d63] dark:text-gray-400">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-[#15140f] dark:text-gray-100">{value}</p>
          </div>
        ))}
      </section>

      <section className="mb-5 rounded-xl border border-[#d5d7cd] bg-white/70 p-4 dark:border-[#252e39] dark:bg-[#10161f]">
        <h2 className="mb-3 text-sm font-semibold text-[#15140f] dark:text-gray-100">下架内容</h2>
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索标题或路径，勾选多条"
          autoComplete="off"
          className={INPUT}
        />
        {searchQuery.trim() ? (
          <div className="mt-2 overflow-hidden rounded-lg border border-[#caccc0] bg-white dark:border-[#2d3744] dark:bg-[#0f141d]">
            {selectableHits.some((entry) => entry.path) ? (
              <div className="flex items-center justify-between gap-2 border-b border-[#e4e5dc] px-3 py-1.5 dark:border-[#1f2731]">
                <span className="text-xs text-[#6b6d63] dark:text-gray-400">
                  {pickedHitCount ? `本页已勾 ${pickedHitCount} 条` : '搜索结果'}
                </span>
                <button type="button" className={BTN} disabled={busy} onClick={toggleAllHits}>
                  {allHitsPicked ? '取消本页' : '勾选本页'}
                </button>
              </div>
            ) : null}
            {searchLoading ? <p className="px-3 py-2 text-xs text-[#6b6d63] dark:text-gray-400">搜索中…</p> : null}
            {searchError ? <p className="px-3 py-2 text-xs text-rose-700 dark:text-rose-200">{searchError}</p> : null}
            {!searchLoading && !searchError && searchHits.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#6b6d63] dark:text-gray-400">没有匹配的内容。</p>
            ) : null}
            <ul className="max-h-64 divide-y divide-[#e4e5dc] overflow-auto dark:divide-[#1f2731]">
              {selectableHits.map(({ item, path }) => (
                <li key={item.key || item.contentKey || path || item.href} className="flex items-start gap-2 px-3 py-2">
                  {path ? (
                    <input
                      type="checkbox"
                      checked={picked.has(path)}
                      disabled={busy}
                      onChange={() => togglePick(path, item.title)}
                      aria-label={`勾选 ${item.title || path}`}
                      className={CHECK}
                    />
                  ) : <span className="mt-0.5 h-4 w-4 shrink-0" />}
                  <div className="min-w-0">
                    <p className="text-sm text-[#15140f] dark:text-gray-100">{item.title || item.contentKey}</p>
                    <p className="break-all font-mono text-xs text-[#53554d] dark:text-gray-400">{item.href || '无路径'}</p>
                    {path && downPaths.has(path) ? <p className="text-xs text-[#8a7a55]">已在下架列表，再次提交会覆盖备注和恢复时间</p> : null}
                    {!path ? <p className="text-xs text-[#6b6d63] dark:text-gray-400">这条地址不能登记下架</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {picked.size ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {[...picked.values()].map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => togglePick(item.path, item.title)}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#caccc0] bg-white px-2.5 py-1 text-xs text-[#15140f] dark:border-[#2d3744] dark:bg-[#10161f] dark:text-gray-100"
              >
                <span className="truncate">{item.title}</span>
                <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        ) : null}

        <form onSubmit={handleAdd} className="mt-3">
          <textarea
            value={pathText}
            onChange={(e) => setPathText(e.target.value)}
            placeholder="或每行粘贴一条站内路径、链接"
            rows={3}
            spellCheck={false}
            className={`${INPUT} w-full resize-y`}
          />
          {draft.error === 'TOO_MANY' ? (
            <p className="mt-2 text-xs text-rose-700 dark:text-rose-200">一次最多下架 {MAINTENANCE_BATCH_LIMIT} 条。</p>
          ) : null}
          {draft.rejected.length ? (
            <p className="mt-2 text-xs text-rose-700 dark:text-rose-200">这些路径不对：{draft.rejected.map((item) => item.input).join('、')}</p>
          ) : null}
          <div className="mt-2 grid gap-2 lg:grid-cols-[minmax(0,1fr)_220px_auto]">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="备注（仅后台可见）" maxLength={200} className={INPUT} />
            <input type="datetime-local" value={restoreAt} onChange={(e) => setRestoreAt(e.target.value)} title="定时上架时间，留空表示一直下架" className={INPUT} />
            <button type="submit" className={BTN_PRIMARY} disabled={pendingPath === '__add__' || !addCount || draft.error === 'TOO_MANY' || draft.rejected.length > 0}>
              {addCount > 1 ? `下架 ${addCount} 条` : '下架'}
            </button>
          </div>
          <p className="mt-2 text-xs text-[#6b6d63] dark:text-gray-400">勾选的内容和路径框里的条目一起下架，共用备注和恢复时间。恢复时间留空表示一直下架。已登记的路径再提交会覆盖备注和恢复时间。一次最多 {MAINTENANCE_BATCH_LIMIT} 条。</p>
        </form>
      </section>

      <div className="overflow-x-auto rounded-xl border border-[#d5d7cd] dark:border-[#252e39]">
        {items.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#e4e5dc] bg-[#f3f4ee] px-3 py-2 dark:border-[#1f2731] dark:bg-[#121922]">
            <span className="text-xs text-[#6b6d63] dark:text-gray-400">
              {selection.selectedCount ? `已选 ${selection.selectedCount} 条` : '勾选多条后可以一起操作'}
            </span>
            <input
              type="datetime-local"
              value={batchRestoreAt}
              onChange={(e) => setBatchRestoreAt(e.target.value)}
              title="应用到已选条目的定时上架时间"
              className={`${INPUT} py-1 text-xs`}
            />
            <button type="button" className={BTN} disabled={busy || !selection.selectedCount || !batchRestoreAt} onClick={() => handleBatchSchedule(batchRestoreAt)}>设置定时</button>
            <button type="button" className={BTN} disabled={busy || !selection.selectedCount} onClick={() => handleBatchSchedule('')}>取消定时</button>
            <button type="button" className={BTN} disabled={busy || !selection.selectedCount} onClick={handleBatchRestore}>立即恢复</button>
          </div>
        ) : null}
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-[#f3f4ee] text-xs text-[#6b6d63] dark:bg-[#121922] dark:text-gray-400">
            <tr>
              <th className="w-10 px-3 py-2 font-medium">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={selection.all}
                  disabled={busy || items.length === 0}
                  onChange={(event) => setSelected((current) => applyVisibleSelection(current, visiblePaths, event.target.checked))}
                  aria-label="全选下架记录"
                  className={CHECK}
                />
              </th>
              <th className="px-3 py-2 font-medium">标题 / 路径</th>
              <th className="px-3 py-2 font-medium">状态</th>
              <th className="px-3 py-2 font-medium">定时上架</th>
              <th className="px-3 py-2 font-medium">更新</th>
              <th className="px-3 py-2 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-[#6b6d63]">加载中…</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-[#6b6d63]">没有下架记录。</td></tr>
            ) : items.map((item) => (
              <Row
                key={item.path}
                item={item}
                pending={busy}
                checked={selected.has(item.path)}
                onToggle={(path) => setSelected((current) => toggleSelectedPath(current, path))}
                onSchedule={handleSchedule}
                onRestore={handleRestore}
              />
            ))}
          </tbody>
        </table>
      </div>
    </AdminPage>
  )
}
