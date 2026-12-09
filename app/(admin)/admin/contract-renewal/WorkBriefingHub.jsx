'use client'

import { useMemo, useState } from 'react'
import { IconLock } from '@tabler/icons-react'

import {
  WORK_BRIEFING_CATEGORIES,
  WORK_BRIEFING_RECORDS,
  WORK_BRIEFING_TITLE,
  workBriefingRecordsByCategory,
  workBriefingTimeline,
} from '../../../../lib/admin/workBriefingCatalog'
import { WORK_BRIEFING_A_LIST } from '../work-briefing/aList'
import { WORK_BRIEFING_REPORT_HTML } from '../work-briefing/reportHtml'
import { StatusPill } from '../../components/ui'
import ContractRenewalClient from './ContractRenewalClient'

function chipClass(active) {
  return active
    ? 'border-[#15140f] bg-[#15140f] text-white dark:border-gray-100 dark:bg-gray-100 dark:text-[#111827]'
    : 'border-[#d4d6cc] text-[#5c5e55] hover:border-[#8b8d82] dark:border-[#2d3744] dark:text-gray-300'
}

function placeLabel(record) {
  if (record.kind === 'html' || record.kind === 'table' || record.kind === 'rehearsal') return ''
  if (String(record.location).startsWith('/Users/')) return '原件在本机'
  if (String(record.location).startsWith('/home/')) return '原件在 NAS'
  return ''
}

function yearLabel(sortKey) {
  if (sortKey.startsWith('2000')) return '更早'
  if (sortKey.startsWith('9999')) return '未标日期'
  return sortKey.slice(0, 4)
}

function RecordRow({ record, openId, onOpen, onRehearsal }) {
  const place = placeLabel(record)
  const meta = [record.period, record.format, record.lane && record.lane !== record.source ? record.lane : '', record.source]
    .filter(Boolean)
    .join(' · ')
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="mb-0 text-[14px] font-medium text-[#15140f] dark:text-gray-100">{record.title}</p>
        <p className="mb-0 mt-1 text-[12px] text-[#6a6c63] dark:text-gray-400">
          {meta}
          {record.note ? ` · ${record.note}` : ''}
        </p>
        {record.kind === 'archive' ? (
          <p className="mb-0 mt-1 break-all font-mono text-[11px] text-[#8b8d82]">{record.location}</p>
        ) : null}
      </div>
      {record.kind === 'html' || record.kind === 'table' ? (
        <button type="button" onClick={() => onOpen(record.id)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] ${chipClass(openId === record.id)}`}>
          打开
        </button>
      ) : record.kind === 'rehearsal' ? (
        <button type="button" onClick={onRehearsal} className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] ${chipClass(false)}`}>
          进入对稿
        </button>
      ) : (
        <span className="shrink-0 text-[12px] text-[#8b8d82]">{place}</span>
      )}
    </li>
  )
}

export default function WorkBriefingHub() {
  const [section, setSection] = useState('archive')
  const [view, setView] = useState('timeline')
  const [category, setCategory] = useState('all')
  const [openId, setOpenId] = useState('')
  const [query, setQuery] = useState('')

  const records = useMemo(() => workBriefingRecordsByCategory(category), [category])
  const timeline = useMemo(() => workBriefingTimeline(), [])
  const timelineGroups = useMemo(() => {
    const groups = []
    for (const item of timeline) {
      const label = yearLabel(item.sortKey)
      const last = groups.at(-1)
      if (!last || last.label !== label) groups.push({ label, items: [item] })
      else last.items.push(item)
    }
    return groups
  }, [timeline])
  const openRecord = WORK_BRIEFING_RECORDS.find((item) => item.id === openId) || null
  const openHtml = openRecord?.kind === 'html' ? WORK_BRIEFING_REPORT_HTML[openRecord.id] : ''
  const listRows = useMemo(() => {
    if (openRecord?.kind !== 'table') return []
    const needle = query.trim().toLowerCase()
    if (!needle) return WORK_BRIEFING_A_LIST.rows
    return WORK_BRIEFING_A_LIST.rows.filter((row) =>
      [row.name, row.employeeId, row.grade, row.department].some((value) => String(value).toLowerCase().includes(needle))
    )
  }, [openRecord, query])

  if (section === 'rehearsal') {
    return (
      <div>
        <div className="border-b border-[var(--admin-line-soft)] px-4 py-3 sm:px-5 md:px-6">
          <button type="button" onClick={() => setSection('archive')} className={`rounded-full border px-3 py-1.5 text-[13px] ${chipClass(false)}`}>
            返回材料目录
          </button>
        </div>
        <ContractRenewalClient />
      </div>
    )
  }

  return (
    <div className="space-y-4 px-4 pb-8 pt-5 sm:px-5 md:px-6">
      <header className="border-b border-[var(--admin-line-soft)] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="mb-0 font-mono text-[11px] tracking-wide text-[#8b8d82]">述职材料</p>
          <StatusPill tone="neutral"><IconLock size={13} />仅站长可见</StatusPill>
        </div>
        <h1 className="mt-1 font-serif text-[1.7rem] font-semibold tracking-[-0.02em] text-[#15140f] dark:text-gray-100">{WORK_BRIEFING_TITLE}</h1>
        <p className="mb-0 mt-1 max-w-3xl text-[13px] leading-6 text-[#5f6158] dark:text-gray-400">
          按时间线排续签、季度年度、周报，以及下载目录里的个人述职和进度备忘。页内能打开的是 HTML 和评 A 名单。本机和 NAS 上的原件只登记路径。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setSection('rehearsal')} className={`rounded-full border px-3 py-1.5 text-[13px] ${chipClass(false)}`}>
            打开续签对稿
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { setView('timeline'); setOpenId('') }} className={`rounded-full border px-3 py-1.5 text-[13px] ${chipClass(view === 'timeline')}`}>
          时间线 {timeline.length}
        </button>
        <button type="button" onClick={() => { setView('category'); setOpenId('') }} className={`rounded-full border px-3 py-1.5 text-[13px] ${chipClass(view === 'category')}`}>
          分类
        </button>
        {view === 'category' ? (
          <>
            <button type="button" onClick={() => { setCategory('all'); setOpenId('') }} className={`rounded-full border px-3 py-1.5 text-[13px] ${chipClass(category === 'all')}`}>
              全部 {WORK_BRIEFING_RECORDS.length}
            </button>
            {WORK_BRIEFING_CATEGORIES.map((item) => {
              const count = WORK_BRIEFING_RECORDS.filter((record) => record.category === item.id).length
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setCategory(item.id); setOpenId('') }}
                  className={`rounded-full border px-3 py-1.5 text-[13px] ${chipClass(category === item.id)}`}
                >
                  {item.label} {count}
                </button>
              )
            })}
          </>
        ) : null}
      </div>

      {view === 'timeline' ? timelineGroups.map((group) => (
        <section key={group.label}>
          <h2 className="mb-2 font-mono text-[12px] tracking-wide text-[#8b8d82]">{group.label}</h2>
          <ul className="divide-y divide-[#e6e7df] overflow-hidden rounded-xl border border-[#e6e7df] bg-white dark:divide-[#1b2430] dark:border-[#1b2430] dark:bg-[#0f141c]">
            {group.items.map((record) => (
              <RecordRow
                key={record.id}
                record={record}
                openId={openId}
                onOpen={(id) => { setOpenId(id); setQuery('') }}
                onRehearsal={() => setSection('rehearsal')}
              />
            ))}
          </ul>
        </section>
      )) : (
        <ul className="divide-y divide-[#e6e7df] overflow-hidden rounded-xl border border-[#e6e7df] bg-white dark:divide-[#1b2430] dark:border-[#1b2430] dark:bg-[#0f141c]">
          {records.map((record) => (
            <RecordRow
              key={record.id}
              record={record}
              openId={openId}
              onOpen={(id) => { setOpenId(id); setQuery('') }}
              onRehearsal={() => setSection('rehearsal')}
            />
          ))}
        </ul>
      )}

      {openRecord?.kind === 'table' ? (
        <section className="overflow-hidden rounded-xl border border-[#e6e7df] bg-white dark:border-[#1b2430] dark:bg-[#0f141c]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e6e7df] px-4 py-2 dark:border-[#1b2430]">
            <p className="mb-0 text-[13px] font-medium text-[#15140f] dark:text-gray-100">{WORK_BRIEFING_A_LIST.title}</p>
            <div className="flex items-center gap-2">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜姓名、工号或部门"
                className="h-8 rounded-lg border border-[#d4d6cc] bg-transparent px-2 text-[12px] text-[#15140f] outline-none dark:border-[#2d3744] dark:text-gray-100"
              />
              <span className="text-[12px] text-[#6a6c63]">{listRows.length} 人</span>
              <button type="button" onClick={() => setOpenId('')} className="text-[12px] text-[#6a6c63]">收起</button>
            </div>
          </div>
          <div className="max-h-[75vh] overflow-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead className="sticky top-0 bg-[#f6f6f1] dark:bg-[#151c26]">
                <tr>
                  {WORK_BRIEFING_A_LIST.columns.map((column) => (
                    <th key={column.key} className="border-b border-[#e6e7df] px-3 py-2 font-medium text-[#5c5e55] dark:border-[#1b2430] dark:text-gray-300">{column.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {listRows.map((row) => (
                  <tr key={`${row.employeeId}-${row.index}`} className="odd:bg-white even:bg-[#fafaf7] dark:odd:bg-[#0f141c] dark:even:bg-[#121820]">
                    {WORK_BRIEFING_A_LIST.columns.map((column) => (
                      <td key={column.key} className="border-b border-[#eef0e8] px-3 py-2 text-[#15140f] dark:border-[#1b2430] dark:text-gray-100">{row[column.key]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {openHtml ? (
        <section className="overflow-hidden rounded-xl border border-[#e6e7df] bg-white dark:border-[#1b2430] dark:bg-[#0f141c]">
          <div className="flex items-center justify-between border-b border-[#e6e7df] px-4 py-2 dark:border-[#1b2430]">
            <p className="mb-0 text-[13px] font-medium text-[#15140f] dark:text-gray-100">{openRecord.title}</p>
            <button type="button" onClick={() => setOpenId('')} className="text-[12px] text-[#6a6c63]">收起</button>
          </div>
          <iframe
            title={openRecord.title}
            sandbox=""
            srcDoc={openHtml}
            className="h-[75vh] w-full bg-white"
          />
        </section>
      ) : null}
    </div>
  )
}
