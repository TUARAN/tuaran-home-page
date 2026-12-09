'use client'

import { useMemo, useState } from 'react'
import { IconLock } from '@tabler/icons-react'

import { WORK_BRIEFING_TITLE, workBriefingReadableRecords } from '../../../../lib/admin/workBriefingCatalog'
import { WORK_BRIEFING_A_LIST } from '../work-briefing/aList'
import { WORK_BRIEFING_DOCUMENTS } from '../work-briefing/documents'
import { WORK_BRIEFING_REPORT_HTML } from '../work-briefing/reportHtml'
import { StatusPill } from '../../components/ui'
import ContractRenewalClient from './ContractRenewalClient'

function chipClass(active) {
  return active
    ? 'border-[#15140f] bg-[#15140f] text-white dark:border-gray-100 dark:bg-gray-100 dark:text-[#111827]'
    : 'border-[#d4d6cc] text-[#5c5e55] hover:border-[#8b8d82] dark:border-[#2d3744] dark:text-gray-300'
}

function yearLabel(sortKey) {
  if (!sortKey || sortKey.startsWith('9999')) return '未标日期'
  if (sortKey.startsWith('2000')) return '更早'
  return sortKey.slice(0, 4)
}

function bodyText(item) {
  const body = item.body
  if (!body) return [item.title, item.period, item.excerpt].filter(Boolean).join('\n')
  if (body.type === 'prose') return [item.title, ...body.paragraphs].join('\n')
  if (body.type === 'slides') return [item.title, ...body.slides.flat()].join('\n')
  if (body.type === 'sheets') {
    return [item.title, ...body.sheets.flatMap((sheet) => [sheet.name, ...sheet.headers, ...sheet.rows.flat()])].join('\n')
  }
  return [item.title, item.excerpt].filter(Boolean).join('\n')
}

function buildLibrary() {
  const reports = workBriefingReadableRecords().map((record) => ({
    id: record.id,
    title: record.title,
    period: record.period,
    sortKey: record.sortKey,
    format: record.format,
    lane: record.lane,
    excerpt: record.note || '',
    kind: record.kind,
  }))
  const documents = WORK_BRIEFING_DOCUMENTS.map((document) => ({
    ...document,
    kind: document.body.type,
  }))
  return [...reports, ...documents].sort((left, right) => {
    const byTime = left.sortKey.localeCompare(right.sortKey)
    if (byTime !== 0) return byTime
    return left.title.localeCompare(right.title, 'zh')
  })
}

function Reader({ item, onBack, onRehearse }) {
  const [sheetIndex, setSheetIndex] = useState(0)
  const [tableQuery, setTableQuery] = useState('')
  const openHtml = item.kind === 'html' ? WORK_BRIEFING_REPORT_HTML[item.id] : ''
  const rows = useMemo(() => {
    if (item.kind !== 'table') return []
    const needle = tableQuery.trim().toLowerCase()
    if (!needle) return WORK_BRIEFING_A_LIST.rows
    return WORK_BRIEFING_A_LIST.rows.filter((row) =>
      [row.name, row.employeeId, row.grade, row.department].some((value) => String(value).toLowerCase().includes(needle)),
    )
  }, [item.kind, tableQuery])

  return (
    <article className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-[#e6e7df] px-4 py-3 dark:border-[#1b2430] sm:px-6">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="mb-2 rounded-full border px-3 py-1 text-[12px] lg:hidden">
            返回列表
          </button>
          <p className="mb-1 font-mono text-[11px] tracking-wide text-[#8b8d82]">
            {[item.period, item.format, item.lane].filter(Boolean).join(' · ')}
          </p>
          <h2 className="mb-0 font-serif text-[1.45rem] font-semibold tracking-[-0.02em] text-[#15140f] dark:text-gray-100">{item.title}</h2>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-4 py-5 sm:px-6">
        {item.kind === 'rehearsal' ? (
          <div className="max-w-xl">
            <p className="text-[14px] leading-7 text-[#3d3f38] dark:text-gray-300">{item.excerpt}</p>
            <button type="button" onClick={onRehearse} className={`mt-4 rounded-full border px-4 py-2 text-[13px] ${chipClass(true)}`}>
              进入对稿
            </button>
          </div>
        ) : null}
        {openHtml ? (
          <iframe title={item.title} sandbox="" srcDoc={openHtml} className="h-[72vh] w-full rounded-lg bg-white" />
        ) : null}
        {item.kind === 'table' ? (
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <input
                value={tableQuery}
                onChange={(event) => setTableQuery(event.target.value)}
                placeholder="搜姓名、工号或部门"
                className="h-9 w-full max-w-xs rounded-lg border border-[#d4d6cc] bg-transparent px-3 text-[13px] outline-none dark:border-[#2d3744]"
              />
              <span className="shrink-0 text-[12px] text-[#6a6c63]">{rows.length} 人</span>
            </div>
            <div className="overflow-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
                <thead className="sticky top-0 bg-[#f6f6f1] dark:bg-[#151c26]">
                  <tr>
                    {WORK_BRIEFING_A_LIST.columns.map((column) => (
                      <th key={column.key} className="border-b border-[#e6e7df] px-3 py-2 font-medium text-[#5c5e55] dark:border-[#1b2430] dark:text-gray-300">{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`${row.employeeId}-${row.index}`}>
                      {WORK_BRIEFING_A_LIST.columns.map((column) => (
                        <td key={column.key} className="border-b border-[#eef0e8] px-3 py-2 text-[#15140f] dark:border-[#1b2430] dark:text-gray-100">{row[column.key]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
        {item.kind === 'prose' ? (
          <div className="max-w-3xl space-y-3">
            {item.body.paragraphs.map((paragraph, index) => (
              <p key={`${item.id}-${index}`} className="mb-0 text-[15px] leading-8 text-[#2a2c26] dark:text-gray-200">{paragraph}</p>
            ))}
          </div>
        ) : null}
        {item.kind === 'slides' ? (
          <div className="max-w-3xl space-y-4">
            {item.body.total > item.body.slides.length ? (
              <p className="mb-0 text-[12px] text-[#6a6c63]">共 {item.body.total} 页，这里显示前 {item.body.slides.length} 页的文字。</p>
            ) : null}
            {item.body.slides.map((lines, index) => (
              <section key={`${item.id}-slide-${index}`} className="rounded-xl border border-[#e6e7df] bg-[#fafaf7] px-4 py-3 dark:border-[#1b2430] dark:bg-[#121820]">
                <p className="mb-2 font-mono text-[11px] text-[#8b8d82]">第 {index + 1} 页</p>
                {lines.map((line, lineIndex) => (
                  <p key={`${item.id}-${index}-${lineIndex}`} className="mb-1 text-[14px] leading-7 text-[#2a2c26] dark:text-gray-200">{line}</p>
                ))}
              </section>
            ))}
          </div>
        ) : null}
        {item.kind === 'sheets' ? (
          <div>
            <div className="mb-3 flex flex-wrap gap-2">
              {item.body.sheets.map((sheet, index) => (
                <button key={sheet.name} type="button" onClick={() => setSheetIndex(index)} className={`rounded-full border px-3 py-1 text-[12px] ${chipClass(index === sheetIndex)}`}>
                  {sheet.name}
                </button>
              ))}
            </div>
            {item.body.sheets[sheetIndex] ? (
              <SheetTable sheet={item.body.sheets[sheetIndex]} />
            ) : null}
          </div>
        ) : null}
        {item.kind === 'images' ? (
          <div className="mx-auto max-w-3xl space-y-4">
            {item.body.pages.map((page, index) => (
              <img key={`${item.id}-page-${index}`} src={page} alt={`${item.title} 第 ${index + 1} 页`} className="w-full rounded-lg border border-[#e6e7df] dark:border-[#1b2430]" />
            ))}
          </div>
        ) : null}
      </div>
    </article>
  )
}

function SheetTable({ sheet }) {
  return (
    <div className="overflow-auto">
      {sheet.totalRows > sheet.rows.length ? (
        <p className="mb-2 text-[12px] text-[#6a6c63]">显示前 {sheet.rows.length} 行，共 {sheet.totalRows} 行。</p>
      ) : null}
      <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
        <thead className="sticky top-0 bg-[#f6f6f1] dark:bg-[#151c26]">
          <tr>
            {sheet.headers.map((header, index) => (
              <th key={`${header}-${index}`} className="border-b border-[#e6e7df] px-3 py-2 font-medium text-[#5c5e55] dark:border-[#1b2430] dark:text-gray-300">{header || ' '}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((row, rowIndex) => (
            <tr key={`row-${rowIndex}`}>
              {row.map((cell, cellIndex) => (
                <td key={`cell-${rowIndex}-${cellIndex}`} className="border-b border-[#eef0e8] px-3 py-2 text-[#15140f] dark:border-[#1b2430] dark:text-gray-100">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function WorkBriefingHub() {
  const library = useMemo(() => buildLibrary(), [])
  const searchIndex = useMemo(() => new Map(library.map((item) => [item.id, bodyText(item).toLowerCase()])), [library])
  const [section, setSection] = useState('library')
  const [openId, setOpenId] = useState('')
  const [query, setQuery] = useState('')
  const [year, setYear] = useState('all')

  const years = useMemo(() => {
    const labels = []
    for (const item of library) {
      const label = yearLabel(item.sortKey)
      if (!labels.includes(label)) labels.push(label)
    }
    return labels
  }, [library])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return library.filter((item) => {
      if (year !== 'all' && yearLabel(item.sortKey) !== year) return false
      if (!needle) return true
      return searchIndex.get(item.id).includes(needle)
    })
  }, [library, query, searchIndex, year])

  const groups = useMemo(() => {
    const next = []
    for (const item of visible) {
      const label = yearLabel(item.sortKey)
      const last = next.at(-1)
      if (!last || last.label !== label) next.push({ label, items: [item] })
      else last.items.push(item)
    }
    return next
  }, [visible])

  const openItem = library.find((item) => item.id === openId) || null

  if (section === 'rehearsal') {
    return (
      <div>
        <div className="border-b border-[var(--admin-line-soft)] px-4 py-3 sm:px-5 md:px-6">
          <button type="button" onClick={() => setSection('library')} className={`rounded-full border px-3 py-1.5 text-[13px] ${chipClass(false)}`}>
            返回材料目录
          </button>
        </div>
        <ContractRenewalClient />
      </div>
    )
  }

  return (
    <div className="flex h-[calc(100dvh-4.5rem)] min-h-[32rem] flex-col">
      <header className="shrink-0 border-b border-[var(--admin-line-soft)] px-4 py-4 sm:px-5 md:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="mb-0 font-mono text-[11px] tracking-wide text-[#8b8d82]">述职材料库</p>
          <StatusPill tone="neutral"><IconLock size={13} />仅站长可见</StatusPill>
        </div>
        <h1 className="mt-1 font-serif text-[1.7rem] font-semibold tracking-[-0.02em] text-[#15140f] dark:text-gray-100">{WORK_BRIEFING_TITLE}</h1>
        <p className="mb-0 mt-1 max-w-3xl text-[13px] leading-6 text-[#5f6158] dark:text-gray-400">
          按年份或正文检索，点开后在页内阅读。续签对稿、季度年度、周报和进度备忘都在这一份目录里。
        </p>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
        <aside className={`${openItem ? 'hidden' : 'flex'} min-h-0 flex-col border-[#e6e7df] dark:border-[#1b2430] lg:flex lg:border-r`}>
          <div className="shrink-0 space-y-3 border-b border-[#e6e7df] px-4 py-3 dark:border-[#1b2430]">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索标题或正文"
              className="h-9 w-full rounded-lg border border-[#d4d6cc] bg-transparent px-3 text-[13px] text-[#15140f] outline-none dark:border-[#2d3744] dark:text-gray-100"
            />
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setYear('all')} className={`rounded-full border px-2.5 py-1 text-[12px] ${chipClass(year === 'all')}`}>
                全部 {library.length}
              </button>
              {years.map((label) => (
                <button key={label} type="button" onClick={() => setYear(label)} className={`rounded-full border px-2.5 py-1 text-[12px] ${chipClass(year === label)}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {groups.length === 0 ? (
              <p className="px-4 py-6 text-[13px] text-[#6a6c63]">没有匹配的材料</p>
            ) : groups.map((group) => (
              <section key={group.label}>
                <h2 className="sticky top-0 bg-[#f6f6f1] px-4 py-1.5 font-mono text-[11px] tracking-wide text-[#8b8d82] dark:bg-[#151c26]">{group.label}</h2>
                <ul>
                  {group.items.map((item) => {
                    const active = item.id === openId
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setOpenId(item.id)}
                          className={`block w-full px-4 py-3 text-left ${active ? 'bg-[#15140f] text-white dark:bg-gray-100 dark:text-[#111827]' : 'hover:bg-[#f3f4ee] dark:hover:bg-[#151c26]'}`}
                        >
                          <span className="block text-[14px] font-medium">{item.title}</span>
                          <span className={`mt-1 block text-[12px] ${active ? 'text-white/70 dark:text-[#111827]/70' : 'text-[#6a6c63] dark:text-gray-400'}`}>
                            {[item.period, item.format, item.lane].filter(Boolean).join(' · ')}
                          </span>
                          {item.excerpt ? (
                            <span className={`mt-1 line-clamp-2 block text-[12px] leading-5 ${active ? 'text-white/80 dark:text-[#111827]/80' : 'text-[#8b8d82]'}`}>
                              {item.excerpt}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        </aside>

        <section className={`${openItem ? 'flex' : 'hidden'} min-h-0 flex-col bg-white dark:bg-[#0f141c] lg:flex`}>
          {openItem ? (
            <Reader
              key={openItem.id}
              item={openItem}
              onBack={() => setOpenId('')}
              onRehearse={() => setSection('rehearsal')}
            />
          ) : (
            <div className="flex flex-1 items-center justify-center px-6 text-[14px] text-[#6a6c63]">从左侧选择一份材料</div>
          )}
        </section>
      </div>
    </div>
  )
}
