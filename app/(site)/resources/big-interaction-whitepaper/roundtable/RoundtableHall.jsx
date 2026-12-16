'use client'

import { useEffect, useMemo, useState } from 'react'
import InteractionAccountSelect from '../InteractionAccountSelect'
import { DAILY_TOP_SUBJECT, canonicalDailyTopSubject, dailyTopSubjectKey, isDailyTopSubject } from '../../../../../lib/interaction/dailyTop/model.js'
import { historySeats, seatPosition } from '../../../../../lib/interaction/roundtable/history.js'
import styles from './historyTable.module.css'

export default function RoundtableHall({ days = [] }) {
  const [account, setAccount] = useState(DAILY_TOP_SUBJECT)
  const [date, setDate] = useState('')
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const candidate = canonicalDailyTopSubject(params.get('account') || DAILY_TOP_SUBJECT)
    if (isDailyTopSubject(candidate)) setAccount(candidate)
    setDate(params.get('date') || '')
  }, [])
  const dates = useMemo(() => [...new Set(days.filter(day => dailyTopSubjectKey(day.subject) === dailyTopSubjectKey(account)).map(day => day.date))].sort().reverse(), [days, account])
  const people = useMemo(() => historySeats(days, account, date), [days, account, date])
  const person = people.find(item => item.handle === selected) || people[0]
  const term = query.trim().toLowerCase().replace(/^@/, '')
  const matches = item => !term || `${item.name} ${item.handle}`.toLowerCase().includes(term)
  function choose(nextAccount, nextDate) {
    setAccount(nextAccount); setDate(nextDate); setSelected(''); setQuery('')
    const url = new URL(window.location.href)
    url.searchParams.set('account', nextAccount)
    if (nextDate) url.searchParams.set('date', nextDate)
    else url.searchParams.delete('date')
    window.history.replaceState(null, '', `${url.pathname}${url.search}`)
  }
  return <div className={styles.root}>
    <div className={styles.toolbar}>
      <InteractionAccountSelect account={account} onChoose={next => choose(next, '')} label="圆桌账号" ariaLabel="圆桌账号" />
      <label>互动记录<select value={date} onChange={event => choose(account, event.target.value)}><option value="">历史累计 · 前 100 位</option>{date && !dates.includes(date) && <option value={date}>{date} · 未收录</option>}{dates.map(day => <option key={day} value={day}>{day}</option>)}</select></label>
      <label>找一位伙伴<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="昵称或 @账号" /></label>
    </div>
    <div className={styles.caption}><strong>{date || '历史互动'} · {people.length} 位在席</strong><span>已收录 {dates.length} 天 · 最近记录 {dates[0] || '暂无'} · 上海时间</span></div>
    <p className={styles.note}>席位来自已收录的每日互动前十，按回复、提及和引用累计排序；不含私信，也不代表完整历史。记录更新后重新打开即可看到新排名。不足 100 位时保留实际席位。</p>
    {!people.length ? <p className={styles.empty}>这个账号{date ? `在 ${date}` : ''}还没有收录互动记录。选择其他日期或账号查看。</p> : <>
      <p className={styles.mobileHint}>横向滑动查看整张圆桌，也可在下方名单中查找。点击席位查看记录。</p>
      <div className={styles.viewport} tabIndex={0} aria-label="互动圆桌，可横向滚动">
        <div className={styles.table}>
          <div className={styles.center}><span>大互动圆桌</span><strong>{people.length}</strong><span>位交流伙伴</span><small>{date || '从一次回应，到持续交流'}</small></div>
          {people.map((item, index) => <button key={item.handle} type="button" className={`${styles.seat} ${matches(item) ? '' : styles.dim}`} style={seatPosition(index, people.length)} aria-pressed={person?.handle === item.handle} onClick={() => setSelected(item.handle)} title={`第 ${item.rank} · ${item.name} @${item.handle} · ${item.count} 次`}><span>{item.name.slice(0, 2)}</span><small>{item.rank}</small></button>)}
        </div>
      </div>
      {person && <aside className={styles.detail} aria-live="polite"><strong>#{person.rank} {person.name}</strong><a href={`https://x.com/${person.handle}`} target="_blank" rel="noopener noreferrer">@{person.handle} ↗</a><span>{person.count} 次已收录互动 · {person.days} 天上榜 · 最近 {person.lastDate}</span></aside>}
      <details className={styles.list} open={Boolean(term) || undefined}><summary>查看席位名单（{people.filter(matches).length} 位）</summary><ol>{people.filter(matches).map(item => <li key={item.handle}><button onClick={() => setSelected(item.handle)}>#{item.rank} {item.name} <small>@{item.handle}</small></button><span>{item.count} 次 · {item.days} 天</span><a href={`https://x.com/${item.handle}`} target="_blank" rel="noopener noreferrer">主页 ↗</a></li>)}</ol>{term && !people.some(matches) && <p>当前席位没有匹配的伙伴。</p>}</details>
    </>}
  </div>
}
