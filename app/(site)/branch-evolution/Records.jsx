'use client'

import { useMemo, useState } from 'react'
import { clock, cycle, duration } from '../../../lib/home/iteration.mjs'
import s from './dashboard.module.css'

const repo = 'https://github.com/TUARAN/tuaran-home-page/'
const size = 10
const status = row => row.branchStatus || (row.merged ? '已合并' : row.closed ? '已关闭' : '进行中')
const lastEvent = row => row.merged || row.closed || row.created

// Each fork starts at the base and reconnects only when GitHub records a merge.
function Fork({ row }) {
  return (
    <svg className={s.fork} viewBox="0 0 44 100" preserveAspectRatio="none" aria-hidden="true" fill="none" strokeWidth="2">
      <path d="M6 0V100" stroke="var(--blue)" />
      <path d={'M6 86C6 67 33 80 33 58V42' + (row.merged ? 'C33 21 6 32 6 14' : '')} stroke="currentColor" />
      <path d="M6 82a4 4 0 1 0 0 8a4 4 0 1 0 0-8 M33 38a4 4 0 1 0 0 8a4 4 0 1 0 0-8" fill="currentColor" />
      {row.merged && <path d="M6 9a5 5 0 1 0 0 10a5 5 0 1 0 0-10" fill="currentColor" />}
    </svg>
  )
}

export default function Records({ data, snapshot }) {
  const [tab, setTab] = useState(0)
  const issues = tab === 1
  const branches = tab === 2
  const gitRows = useMemo(() => {
    const time = t => new Date((snapshot.t0 + t) * 1000).toISOString()
    const names = { merged: '已回接', open: '未回接', parked: '已搁置' }
    return snapshot.branches.map(([title, fork, end, state, commits], i) => ({
      title, number: i + 1, branchStatus: names[state], created: time(fork), closed: time(end),
      commits: commits.map(time),
    }))
  }, [snapshot])
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const source = branches ? gitRows : issues ? data.issues : data.prs
  const rows = source.filter(row => (!filter || status(row) === filter) &&
    [row.title, '#' + row.number, row.head, row.base, row.sha, clock(lastEvent(row))].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Date.parse(lastEvent(b)) - Date.parse(lastEvent(a)))
  const pages = Math.ceil(rows.length / size)
  const merged = data.prs.filter(p => p.merged).length
  const closed = data.issues.filter(i => i.closed).length
  return (
    <section className={s.panel} aria-label="分支与问题记录">
      <div className={s.toolbar}>
        <h2>分支与问题记录</h2>
        <div className={s.filters}>{['PR 树', 'Issue', 'Git 分支'].map((label, i) => (
          <button key={label} aria-pressed={tab === i} onClick={() => {
            setTab(i); setPage(0); setFilter(''); setQuery('')
          }}>{label} · {[data.prs, data.issues, gitRows][i].length}</button>
        ))}</div>
      </div>
      <p className={s.caption}>{branches
        ? `首页动画快照 · ${snapshot.generatedAt}。回接状态按 Git 记录和文件重合度推断，压缩合并可能显示未回接。合并结果以 PR 树为准。`
        : issues
        ? `累计关闭 ${closed} 个，待处理 ${source.length - closed} 个`
        : `累计合并 ${merged} 个 PR · 蓝线是目标分支，合并后支线回接。按最近一次合并、关闭或创建时间排列。`}</p>
      <div className={s.search}>
        <input aria-label="搜索记录" type="search" placeholder={branches ? '搜索分支或日期' : issues ? '搜索编号、标题或日期' : '搜索分支、编号、标题、提交或日期'} value={query}
          onChange={e => { setQuery(e.target.value); setPage(0) }} />
        <select value={filter} aria-label="按状态筛选" onChange={e => { setFilter(e.target.value); setPage(0) }}>
          <option value="">全部状态</option>
          {(branches ? ['已回接', '未回接', '已搁置'] : issues ? ['进行中', '已关闭'] : ['已合并', '进行中', '已关闭'])
            .map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      {rows.slice(page * size, page * size + size).map(row => {
        if (branches) return (
          <div key={row.number} className={s.row}>
            <details>
              <summary>
                <span className={s.title}>{row.title}</span>
                <span className={s.state}>{status(row)}</span>
                <span className={s.meta}>{clock(row.created)} — {clock(row.closed)} · {row.commits.length} 次提交</span>
              </summary>
              <div className={s.detail}>提交时间 {row.commits.map(clock).join(' · ')}</div>
            </details>
          </div>
        )
        const url = repo + (issues ? 'issues/' : 'pull/') + row.number
        return (
          <div key={url} className={s.row} data-status={status(row)}>
            {!issues && <Fork row={row} />}
            <details>
              <summary>
                <span className={s.title}><b>#{row.number}</b> {row.title.replace(/^\[CF-Pages-Skip\]\s*/, '')}</span>
                <span className={s.state}>{status(row)}</span>
                <span className={s.meta}>{!issues && <code>{row.head} → {row.base}</code>} {clock(lastEvent(row))}{row.merged && ' · 耗时 ' + duration(cycle(row))}</span>
              </summary>
              <div className={s.detail}>
                <span>创建于 {clock(row.created)}</span>
                {row.closed && <span>{row.merged ? '合并' : '关闭'}于 {clock(lastEvent(row))}</span>}
                <a href={url}>查看 {issues ? 'Issue' : 'PR'} ↗</a>
                {row.sha && <a href={repo + 'commit/' + row.sha}>提交 {row.sha.slice(0, 7)} ↗</a>}
              </div>
            </details>
          </div>
        )
      })}
      {!rows.length && <p role="status">没有匹配的记录，试试其他关键词或状态。</p>}
      <div className={s.pager}>
        <span aria-live="polite">{rows.length} 条 · {pages ? page + 1 : 0} / {pages} 页</span>
        <button disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
        <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>下一页</button>
      </div>
    </section>
  )
}
