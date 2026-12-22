'use client'

import { useState } from 'react'
import { AdminButton, EmptyState, Section } from '../../../components/ui'

export default function ProtalDirectory({ sections }) {
  const [query, setQuery] = useState('')
  const terms = query.trim().toLowerCase().split(/\s+/)
  const matches = sections.map((group) => ({
    ...group,
    links: group.links.filter((link) => {
      const text = [group.title, link.title, link.note, link.date, link.access].join(' ').toLowerCase()
      return terms.every((term) => text.includes(term))
    }),
  })).filter((group) => group.links.length)
  const count = matches.reduce((sum, group) => sum + group.links.length, 0)

  return (
    <Section
      className="mt-5"
      title="中国移动相关资料"
      description="按主题定位标题、标准编号或年份。主站、站长后台和独立看板沿用各自的访问权限。"
      actions={<span role="status" className="text-xs tabular-nums">{count} 个入口</span>}
    >
      <div className="mb-3 flex items-center gap-2">
        <input
          type="search"
          aria-label="搜索站内资料"
          placeholder="例如 OAS、消息、QB-F-017"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-10 w-full min-w-0 max-w-lg rounded-lg border border-[#caccc0] bg-transparent px-3 text-sm focus:border-[#617152] dark:border-gray-700"
        />
        {query && <AdminButton type="button" onClick={() => setQuery('')}>清空</AdminButton>}
      </div>
      {!count && <EmptyState title="未找到相关入口" description="可更换关键词。查门户原件请用 NAS 中的业务资料检索。" />}
      <nav aria-label="按资料分类定位" className="flex flex-wrap gap-2">
        {matches.map(({ title, links }) => (
          <a key={title} href={'#protal-' + title} className="rounded-full bg-[#eff2ea] px-3 py-1.5 text-xs text-[#405536] no-underline hover:underline dark:bg-gray-800 dark:text-gray-200">
            {title} · {links.length}
          </a>
        ))}
      </nav>
      <div className="mt-4 grid gap-x-7 gap-y-5 lg:grid-cols-2">
        {matches.map(({ title, guide, links }) => (
          <section key={title} id={'protal-' + title} className="min-w-0 scroll-mt-24 border-t border-[#e3e5df] pt-4 dark:border-gray-800">
            <h3 className="font-serif text-base font-semibold">{title}</h3>
            <p className="mb-2 mt-1 text-xs leading-5 text-[#67695d] dark:text-gray-400">{guide}</p>
            <ul className="m-0 list-none divide-y divide-[#eceee9] p-0 dark:divide-gray-800">
              {links.map(({ href, title: label, date, note, access }) => (
                <li key={href} className="py-2">
                  <a href={href} target="_blank" rel="noreferrer" className="break-words text-sm font-medium leading-6 text-[#435e38] underline-offset-4 hover:underline dark:text-[#b9cdb1]">
                    {label} <span aria-hidden="true">↗</span>
                  </a>
                  <span className="mt-0.5 block text-xs text-[#67695d] dark:text-gray-400">{[access, date, note].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Section>
  )
}
