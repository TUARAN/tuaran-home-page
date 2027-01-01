'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'

const RelationshipChart = dynamic(() => import('./RelationshipChart'), {
  ssr: false,
  loading: () => <div className="h-96 grid place-items-center text-sm">正在加载关系图…</div>,
})

export default function RelationshipBoard({ circles }) {
  const relations = circles.flatMap(({ name, color, members }) =>
    members.map(([label, role, theme, detail]) => ({ label, role, theme, detail, group: name, color }))
  )
  const [selected, select] = useState('我')
  const item = relations.find(({ label }) => label === selected)
  const group = circles.find(({ name }) => name === (item?.group || selected))
  const visible = group ? relations.filter(entry => entry.group === group.name) : relations
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0 rounded-xl bg-[#f6f7f1] p-1 text-gray-800 dark:bg-[#121b23] dark:text-gray-100">
        <RelationshipChart circles={circles} selected={selected} select={select} />
      </div>
      <div className="flex flex-col gap-4">
        <label className="text-xs text-gray-600 dark:text-gray-300">
          查看关系
          <select value={selected} onChange={e => select(e.target.value)}
            className="mt-2 block w-full rounded-lg border border-gray-300 bg-white p-2 text-sm dark:border-gray-600 dark:bg-gray-900">
            <option value="我">全部关系</option>
            {circles.map(({ name, members }) => (
              <optgroup key={name} label={name}>
                <option value={name}>{name}概览</option>
                {members.map(([label]) => <option key={label}>{label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <div aria-live="polite" className="border-l-2 pl-4" style={{ borderColor: group?.color || '#808961' }}>
          <p className="text-xs text-gray-500 dark:text-gray-400">{item ? selected + ' · ' + item.role : group ? group.name + ' · 我的角色' : '涂阿燃 · ' + circles.length + ' 个圈子'}</p>
          <h3 className="my-2 font-serif text-xl font-semibold">{item?.theme || (group ? visible.map(r => r.role).join('、') : '归属与自主')}</h3>
          <p className="text-sm leading-7 text-gray-600 dark:text-gray-300">
            {item?.detail || (group ? visible.map(r => r.theme).join(' · ') : '我想在家人和同行中找到归属，也想保留自己的时间和决定权。从照顾孩子到发起博主联盟，这两个愿望一直同时存在。')}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {visible.map(({ label, color }) => (
            <button type="button" key={label} onClick={() => select(label)} aria-pressed={selected === label}
              className="rounded-lg border py-2 text-xs aria-pressed:text-white"
              style={{ borderColor: color, backgroundColor: selected === label ? color : undefined }}>{label}</button>
          ))}
        </div>
        {group && <button type="button" className="self-start text-sm underline underline-offset-4" onClick={() => select('我')}>返回全部关系</button>}
      </div>
    </div>
  )
}
