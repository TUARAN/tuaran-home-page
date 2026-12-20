'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  IconExternalLink,
  IconLock,
  IconPencil,
  IconSearch,
  IconTrash,
  IconX,
} from '@tabler/icons-react'

import { AdminButton, AdminPage, DataTable, EmptyState, Section, StatCard, StatusPill, Toolbar } from '../../components/ui'
import { isPatentPlan, readPatentPlan } from '../../../../lib/patents/patentPlan'
import PatentEditor from './PatentEditor'

const OWNER_ROLE_LABEL = {
  'first-inventor': '第一发明人',
  'co-inventor': '参与发明',
  '': '未标注角色',
}

const REFERENCE_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'quality', label: '优质 A' },
  { id: 'granted', label: '官方授权' },
  { id: 'reviewed', label: '通过评审' },
]

function labelsFor(record) {
  const values = [record.level, record.status, ...(record.tags || [])].filter(Boolean)
  return [...new Set(values)]
}

function hasQualityLabel(record) {
  return labelsFor(record).some((value) => value.includes('优质'))
}

function hasGrantedLabel(record) {
  return labelsFor(record).some((value) => value.includes('授权'))
}

function hasReviewedLabel(record) {
  return labelsFor(record).some((value) => value.includes('评审'))
}

function matchesReferenceFilter(record, filter) {
  if (filter === 'quality') return hasQualityLabel(record)
  if (filter === 'granted') return hasGrantedLabel(record)
  if (filter === 'reviewed') return hasReviewedLabel(record)
  return true
}

function toneFor(record) {
  if (hasQualityLabel(record)) return 'warning'
  if (hasGrantedLabel(record)) return 'success'
  if (hasReviewedLabel(record)) return 'info'
  return 'neutral'
}

function dateText(value) {
  return value || '—'
}

function sourceHost(record) {
  if (record.sourceUrl?.startsWith('/api/admin/private-documents/')) return record.level === '选题储备' ? '索引' : '交底书'
  if (record.sourceUrl) return '外部链接'
  if (record.source) return record.source
  return ''
}

function roleRank(record) {
  if (record.ownerRole === 'first-inventor') return 0
  if (record.ownerRole === 'co-inventor') return 2
  return 1
}

function referenceRank(record) {
  if (hasQualityLabel(record)) return 0
  if (hasGrantedLabel(record)) return 1
  if (hasReviewedLabel(record)) return 2
  return 3
}

function TagList({ record }) {
  const labels = labelsFor(record)
  if (!labels.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((label) => (
        <span key={label} className="rounded-full border border-[#d9dcd0] bg-[#f4f5ef] px-2 py-0.5 text-[10.5px] leading-4 text-[#62655b] dark:border-[#2f3a48] dark:bg-[#151d28] dark:text-gray-400">
          {label}
        </span>
      ))}
    </div>
  )
}

function PatentTable({ rows, planning = false, onOpen }) {
  const columns = [
    {
      key: 'title',
      header: planning ? '专利选题与技术大纲' : '专利名称',
      tdClassName: 'align-top',
      render(record) {
        const plan = planning ? readPatentPlan(record) : null
        return (
          <div className="space-y-1 break-words">
            <div className="font-mono text-[11px] text-[#75776e] dark:text-gray-400">{record.code}</div>
            <button type="button" onClick={() => onOpen(record.id)} className="text-left text-sm font-semibold leading-6 hover:underline">
              {record.title}
            </button>
            <p className="text-xs text-[#67695d] sm:hidden dark:text-gray-400">
              {[record.status, plan?.agent, plan?.version, !planning && OWNER_ROLE_LABEL[record.ownerRole]].filter(Boolean).join(' · ')}
            </p>
            {plan?.problem ? <p className="leading-5 text-[#67695d] dark:text-gray-400">{plan.problem}</p> : null}
            {plan?.outline ? (
              <details>
                <summary className="cursor-pointer py-1 font-medium text-[#3f5f52] dark:text-[#9bc6b4]">
                  技术大纲<span className="sr-only">，{record.title}</span>
                </summary>
                <div className="whitespace-pre-line border-l-2 border-[#d9dcd0] pl-3 leading-6 dark:border-gray-600">{plan.outline}</div>
              </details>
            ) : null}
          </div>
        )
      },
    },
    {
      key: 'status',
      header: planning ? '进度 / 智能体' : '状态 / 角色',
      width: '9rem',
      hideSm: true,
      render(record) {
        const plan = planning ? readPatentPlan(record) : null
        return (
          <div className="space-y-1">
            <StatusPill tone={toneFor(record)} size="sm" icon={false}>{record.status || record.level || '—'}</StatusPill>
            <p className="text-xs text-[#67695d] dark:text-gray-400">
              {plan ? [plan.agent, plan.version].filter(Boolean).join(' · ') : OWNER_ROLE_LABEL[record.ownerRole]}
            </p>
          </div>
        )
      },
    },
    ...(!planning ? [{
      key: 'proposedAt',
      header: '提案 / 评审完成',
      width: '9rem',
      hideSm: true,
      render: (record) => <div className="text-xs tabular-nums">{dateText(record.proposedAt)}<br />{dateText(record.reviewedAt)}</div>,
    }] : []),
    {
      key: 'actions',
      header: '操作',
      align: 'right',
      thClassName: 'w-20 sm:w-28',
      render: (record) => (
        <div className="flex flex-col items-end gap-1 text-xs">
          <button type="button" className="py-1 hover:underline" onClick={() => onOpen(record.id)} aria-label={`查看详情：${record.title}`}>详情</button>
          {record.sourceUrl ? (
            <a href={record.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 py-1 text-[#3f5f52] hover:underline dark:text-[#9bc6b4]">
              {sourceHost(record)}<IconExternalLink size={12} />
            </a>
          ) : null}
        </div>
      ),
    },
  ]
  return <DataTable rows={rows} columns={columns} rowKey={(record) => record.id} tableClassName="table-fixed" />
}

function ReferenceRow({ record, active, onOpen }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(record)}
      className={`grid w-full min-w-0 grid-cols-1 gap-2 border-t px-3 py-3 text-left transition first:border-t-0 md:grid-cols-[7.5rem_minmax(0,1fr)_5.5rem_5.5rem] md:items-start md:gap-3 ${
        active
          ? 'bg-[#eef1e6] dark:bg-[#17212c]'
          : 'hover:bg-[#f5f6f1] dark:hover:bg-[#151d28]'
      } border-[#e5e7df] dark:border-[#26313e]`}
    >
      <span className="font-mono text-[11.5px] leading-6 text-[#7d8074] dark:text-gray-500">{record.code || '—'}</span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium leading-6 text-[#20221c] dark:text-gray-100">{record.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-2 text-[11px] leading-4 text-[#8b8d82] dark:text-gray-500">
          <span>{record.department || '—'}</span>
          <span>·</span>
          <span className="truncate">{(record.inventors || []).slice(0, 4).join('、') || '—'}{(record.inventors || []).length > 4 ? ` 等 ${record.inventors.length} 人` : ''}</span>
        </span>
      </span>
      <span className="flex flex-wrap gap-1 md:justify-start">
        <StatusPill tone={toneFor(record)} size="sm" icon={false}>{hasQualityLabel(record) ? '优质 A' : hasGrantedLabel(record) ? '官方授权' : hasReviewedLabel(record) ? '通过评审' : '参考'}</StatusPill>
      </span>
      <span className="font-mono text-[11px] leading-6 text-[#77796d] dark:text-gray-500">{dateText(record.proposedAt)}</span>
    </button>
  )
}

function DetailRow({ label, children }) {
  if (children == null || children === '' || children === '—') return null
  return (
    <div className="grid gap-1 border-t border-[#e5e7df] py-3 text-[13px] leading-6 dark:border-[#283340] sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-[#8b8d82] dark:text-gray-500">{label}</dt>
      <dd className="min-w-0 break-words text-[#33352e] dark:text-gray-200">{children}</dd>
    </div>
  )
}

function PatentDetail({ record, onClose, onEdit, onDelete, deleting }) {
  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const isPdf = record.sourceUrl?.startsWith('/api/admin/private-documents/')
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/35" role="dialog" aria-modal="true" aria-labelledby="patent-detail-title">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="关闭专利详情" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-[#d5d8cc] bg-[#f8f8f3] shadow-2xl dark:border-[#2d3744] dark:bg-[#10161f]">
        <header className="flex items-start justify-between gap-3 border-b border-[#e0e2d9] px-5 py-4 dark:border-[#26313e]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={record.scope === 'mine' ? 'info' : toneFor(record)} size="sm" icon={false}>
                {record.scope === 'mine' ? OWNER_ROLE_LABEL[record.ownerRole] || '我的专利' : '参考专利'}
              </StatusPill>
              {record.code ? <span className="font-mono text-[11px] text-[#7d8074] dark:text-gray-500">{record.code}</span> : null}
            </div>
            <h2 id="patent-detail-title" className="mt-2 font-serif text-xl font-semibold leading-8 text-[#15140f] dark:text-gray-100">{record.title}</h2>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded-lg p-1.5 text-[#6f7167] hover:bg-[#e9eae3] dark:text-gray-400 dark:hover:bg-[#1b2430]" aria-label="关闭详情">
            <IconX size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <TagList record={record} />
          <dl className="mt-3">
            <DetailRow label="分级标签">{record.level}</DetailRow>
            <DetailRow label="当前状态">{record.status}</DetailRow>
            <DetailRow label="申请类型">{record.applyType}</DetailRow>
            <DetailRow label="申请部门">{record.department}</DetailRow>
            <DetailRow label="本人角色">{record.scope === 'mine' ? OWNER_ROLE_LABEL[record.ownerRole] || '—' : '—'}</DetailRow>
            <DetailRow label="提案日">{record.proposedAt}</DetailRow>
            <DetailRow label="评审完成日">{record.reviewedAt}</DetailRow>
            <DetailRow label="授权公告日">{record.grantedAt}</DetailRow>
            <DetailRow label="发明人">{(record.inventors || []).join('、') || '—'}</DetailRow>
            <DetailRow label="来源说明">{record.source}</DetailRow>
            <DetailRow label="来源路径">{record.sourcePath ? <span className="break-all font-mono text-[11.5px]">{record.sourcePath}</span> : null}</DetailRow>
            <DetailRow label="私有文件">{record.sourceUrl ? <a href={record.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-[#3f5f52] underline decoration-[#b9c9bf] underline-offset-4 dark:text-[#9bc6b4]"><IconExternalLink size={14} />{isPdf ? `打开${sourceHost(record)} PDF` : record.sourceUrl}</a> : null}</DetailRow>
            <DetailRow label="备注与迭代线索">{record.notes ? <span className="whitespace-pre-wrap">{record.notes}</span> : null}</DetailRow>
          </dl>

          {isPdf ? (
            <div className="mt-4 overflow-hidden rounded-xl border border-[#d5d8cc] bg-white dark:border-[#2d3744] dark:bg-[#0d131b]">
              <div className="flex items-center justify-between border-b border-[#e5e7df] px-3 py-2 text-[11px] text-[#6f7167] dark:border-[#283340] dark:text-gray-400">
                <span>{sourceHost(record)}预览</span>
                <span className="font-mono">{record.code || 'PDF'}</span>
              </div>
              <iframe title={`${record.title} ${sourceHost(record)}`} src={record.sourceUrl} className="h-[26rem] w-full bg-white" referrerPolicy="no-referrer" />
            </div>
          ) : null}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-[#e0e2d9] px-5 py-3 dark:border-[#26313e]">
          <AdminButton variant="primary" onClick={() => onEdit(record)}><IconPencil size={15} />编辑</AdminButton>
          <AdminButton variant="danger" onClick={() => onDelete(record)} disabled={deleting}><IconTrash size={15} />{deleting ? '删除中…' : '删除'}</AdminButton>
          <span className="ml-auto text-[11px] text-[#8b8d82] dark:text-gray-500">仅站长本人可见</span>
        </footer>
      </aside>
    </div>
  )
}

export default function PatentWorkspace() {
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState('mine')
  const [query, setQuery] = useState('')
  const [referenceFilter, setReferenceFilter] = useState('all')
  const [selectedId, setSelectedId] = useState('')
  const [editing, setEditing] = useState(null)
  const [deletingId, setDeletingId] = useState('')

  const load = useCallback(async () => {
    setStatus('loading')
    setError('')
    try {
      const response = await fetch('/api/admin/patents', { cache: 'no-store', credentials: 'same-origin' })
      const data = await response.json().catch(() => null)
      if (!response.ok || !Array.isArray(data?.items)) {
        throw new Error(data?.error || `HTTP ${response.status}`)
      }
      setItems(data.items)
      setStatus('ready')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '读取专利记录失败')
      setStatus('error')
    }
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(''), 3200)
    return () => window.clearTimeout(timer)
  }, [notice])

  const mine = useMemo(
    () => items.filter((item) => item.scope === 'mine').sort((a, b) => roleRank(a) - roleRank(b) || a.sortOrder - b.sortOrder || a.proposedAt.localeCompare(b.proposedAt)),
    [items],
  )
  const references = useMemo(
    () => items.filter((item) => item.scope === 'reference').sort((a, b) => referenceRank(a) - referenceRank(b) || b.proposedAt.localeCompare(a.proposedAt) || a.code.localeCompare(b.code)),
    [items],
  )

  const plans = mine.filter(isPatentPlan)
  const existing = mine.filter((record) => !isPatentPlan(record))
  const firstInventorCount = mine.filter((item) => item.ownerRole === 'first-inventor').length
  const coInventorCount = mine.filter((item) => item.ownerRole === 'co-inventor').length
  const qualityCount = references.filter(hasQualityLabel).length
  const selected = selectedId ? items.find((item) => item.id === selectedId) || null : null

  const filteredReferences = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return references.filter((item) => {
      if (!matchesReferenceFilter(item, referenceFilter)) return false
      if (!needle) return true
      return [
        item.code,
        item.title,
        item.department,
        item.level,
        item.status,
        ...(item.inventors || []),
        ...(item.tags || []),
      ].join(' ').toLowerCase().includes(needle)
    })
  }, [query, referenceFilter, references])

  function openEdit(record) {
    setEditing(record)
  }

  function handleSaved(record) {
    setItems((current) => current.map((item) => (item.id === record.id ? record : item)))
    if (record.scope === 'mine' || record.scope === 'reference') setTab(record.scope)
    setSelectedId(record.id)
    setEditing(null)
    setNotice('专利记录已保存。')
  }

  async function remove(record) {
    if (deletingId) return
    if (!window.confirm(`删除「${record.title}」？此操作无法撤销。`)) return
    setDeletingId(record.id)
    setNotice('')
    try {
      const response = await fetch(`/api/admin/patents?id=${encodeURIComponent(record.id)}`, { method: 'DELETE', credentials: 'same-origin' })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.ok) throw new Error(data?.error || `HTTP ${response.status}`)
      setItems((current) => current.filter((item) => item.id !== record.id))
      if (selectedId === record.id) setSelectedId('')
      setNotice('专利记录已删除。')
    } catch (caught) {
      setNotice(`删除失败：${caught instanceof Error ? caught.message : '请求失败'}`)
    } finally {
      setDeletingId('')
    }
  }

  return (
    <AdminPage
      title="专利管理"
      description="查看专利规划、技术交底书和历史评审记录。"
      actions={<StatusPill tone="neutral"><IconLock size={13} />仅站长可见</StatusPill>}
    >
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="第一发明人" value={firstInventorCount} sub="当前个人主专利" icon="patent" tone="success" />
        <StatCard label="参与发明" value={coInventorCount} sub="非第一发明人" icon="patent" tone="info" />
        <StatCard label="参考专利库" value={references.length} sub="来自 NAS 优质 / 授权 / 评审记录" icon="patent" tone="neutral" />
        <StatCard label="优质专利 A" value={qualityCount} sub="23 年与 24 年优质 A 级" icon="patent" tone="warning" />
      </div>

      {notice ? <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p> : null}
      {status === 'error' ? <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">读取失败：{error}</p> : null}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-b border-[#d9dcd0] dark:border-[#26313e]" role="tablist" aria-label="专利视图">
        {[{ id: 'mine', label: '我的专利', count: mine.length }, { id: 'reference', label: '参考专利库', count: references.length }].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-[13px] font-medium transition ${
              tab === item.id
                ? 'border-[#15140f] text-[#15140f] dark:border-gray-100 dark:text-gray-100'
                : 'border-transparent text-[#77796d] hover:text-[#383a33] dark:text-gray-400 dark:hover:text-gray-200'
            }`}
          >
            {item.label}
            <span className="ml-1.5 font-mono text-[11px] text-[#8b8d82] dark:text-gray-500">{item.count}</span>
          </button>
        ))}
      </div>

      {status === 'loading' ? <p className="py-10 text-center text-[13px] text-[#77796d] dark:text-gray-400">正在读取专利台账…</p> : null}

      {status === 'ready' && tab === 'mine' ? (
        <>
          <Section
            className="mt-5"
            title="规划中的专利"
            description={`共 ${plans.length} 项 · 已有交底书 ${plans.filter((item) => item.level === '技术交底书').length} 项`}
          >
            {plans.length ? <PatentTable rows={plans} planning onOpen={setSelectedId} /> : <EmptyState title="暂无规划中的专利" />}
          </Section>
          <Section className="mt-5" title="已有专利记录" description={`共 ${existing.length} 件`}>
            {existing.length ? <PatentTable rows={existing} onOpen={setSelectedId} /> : <EmptyState title="暂无历史记录" />}
          </Section>
        </>
      ) : null}

      {status === 'ready' && tab === 'reference' ? (
        <Section
          className="mt-5"
          title="参考专利库"
          description="从 NAS 的 23 年专利统计、24 优质专利、24 官方授权与 24 通过评审记录整理；用于对照标题、撰写角度和评审标签。"
        >
          <Toolbar
            className="mb-3"
            left={
              <label className="flex h-9 w-full min-w-[14rem] max-w-md items-center gap-2 rounded-lg border border-[#d5d8cc] bg-white px-3 dark:border-[#2d3744] dark:bg-[#0f141d]">
                <IconSearch size={15} className="shrink-0 text-[#8b8d82]" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索名称、编号、发明人或标签" className="min-w-0 flex-1 bg-transparent text-[13px] text-[#22241d] outline-none placeholder:text-[#9a9c91] dark:text-gray-100" />
                {query ? <button type="button" onClick={() => setQuery('')} aria-label="清空搜索" className="text-[#8b8d82] hover:text-[#33352e]"><IconX size={14} /></button> : null}
              </label>
            }
            right={
              <div className="flex flex-wrap items-center gap-1.5">
                {REFERENCE_FILTERS.map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setReferenceFilter(filter.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11.5px] transition ${
                      referenceFilter === filter.id
                        ? 'border-[#15140f] bg-[#15140f] text-white dark:border-gray-100 dark:bg-gray-100 dark:text-[#111827]'
                        : 'border-[#d5d8cc] bg-white text-[#67695d] hover:border-[#9a9f8e] dark:border-[#2d3744] dark:bg-[#10161f] dark:text-gray-400'
                    }`}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            }
          />

          <p className="mb-2 text-[11.5px] text-[#8b8d82] dark:text-gray-500">显示 {filteredReferences.length} / {references.length} 件，点击任意一行查看详情或编辑。</p>
          {filteredReferences.length ? (
            <div className="overflow-hidden rounded-xl border border-[#d9dcd0] bg-white dark:border-[#2c3744] dark:bg-[#10161f]">
              {filteredReferences.map((record) => (
                <ReferenceRow key={record.id} record={record} active={selectedId === record.id} onOpen={(item) => setSelectedId(item.id)} />
              ))}
            </div>
          ) : (
            <EmptyState title="没有匹配的参考专利" description="换个关键词或筛选标签再试。" />
          )}
        </Section>
      ) : null}

      {selected ? (
        <PatentDetail
          record={selected}
          onClose={() => setSelectedId('')}
          onEdit={openEdit}
          onDelete={remove}
          deleting={deletingId === selected.id}
        />
      ) : null}

      {editing ? (
        <PatentEditor
          record={editing}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      ) : null}
    </AdminPage>
  )
}
