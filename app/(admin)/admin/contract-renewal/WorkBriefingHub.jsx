'use client'

import { useMemo, useState } from 'react'
import { IconLock } from '@tabler/icons-react'

import {
  WORK_BRIEFING_CATEGORIES,
  WORK_BRIEFING_RECORDS,
  WORK_BRIEFING_TITLE,
  workBriefingRecordsByCategory,
} from '../../../../lib/admin/workBriefingCatalog'
import { WORK_BRIEFING_REPORT_HTML } from '../work-briefing/reportHtml'
import { StatusPill } from '../../components/ui'
import ContractRenewalClient from './ContractRenewalClient'

function chipClass(active) {
  return active
    ? 'border-[#15140f] bg-[#15140f] text-white dark:border-gray-100 dark:bg-gray-100 dark:text-[#111827]'
    : 'border-[#d4d6cc] text-[#5c5e55] hover:border-[#8b8d82] dark:border-[#2d3744] dark:text-gray-300'
}

export default function WorkBriefingHub() {
  const [section, setSection] = useState('archive')
  const [category, setCategory] = useState('all')
  const [openId, setOpenId] = useState('')

  const records = useMemo(() => workBriefingRecordsByCategory(category), [category])
  const openRecord = WORK_BRIEFING_RECORDS.find((item) => item.id === openId) || null
  const openHtml = openRecord?.kind === 'html' ? WORK_BRIEFING_REPORT_HTML[openRecord.id] : ''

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
          续签对稿留在这一页。季度和年度原件记在 NAS，周报和季度总结的 HTML 可以直接打开。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setSection('rehearsal')} className={`rounded-full border px-3 py-1.5 text-[13px] ${chipClass(false)}`}>
            打开续签对稿
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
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
      </div>

      <ul className="divide-y divide-[#e6e7df] overflow-hidden rounded-xl border border-[#e6e7df] bg-white dark:divide-[#1b2430] dark:border-[#1b2430] dark:bg-[#0f141c]">
        {records.map((record) => (
          <li key={record.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="mb-0 text-[14px] font-medium text-[#15140f] dark:text-gray-100">{record.title}</p>
              <p className="mb-0 mt-1 text-[12px] text-[#6a6c63] dark:text-gray-400">
                {record.period} · {record.format}
                {record.note ? ` · ${record.note}` : ''}
              </p>
              {record.kind === 'archive' ? (
                <p className="mb-0 mt-1 break-all font-mono text-[11px] text-[#8b8d82]">{record.location}</p>
              ) : null}
            </div>
            {record.kind === 'html' ? (
              <button type="button" onClick={() => setOpenId(record.id)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] ${chipClass(openId === record.id)}`}>
                打开
              </button>
            ) : record.kind === 'rehearsal' ? (
              <button type="button" onClick={() => setSection('rehearsal')} className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] ${chipClass(false)}`}>
                进入对稿
              </button>
            ) : (
              <span className="shrink-0 text-[12px] text-[#8b8d82]">原件在 NAS</span>
            )}
          </li>
        ))}
      </ul>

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
