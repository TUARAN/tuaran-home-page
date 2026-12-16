'use client'

import { useEffect, useMemo, useState } from 'react'
import InteractionAccountSelect from '../InteractionAccountSelect'
import { DAILY_TOP_SUBJECT, canonicalDailyTopSubject, dailyTopSubjectKey, isDailyTopSubject, shanghaiDateKey } from '../../../../../lib/interaction/dailyTop/model.js'
import { historySeats, seatPosition, rankingWindow } from '../../../../../lib/interaction/roundtable/history.js'
import styles from './historyTable.module.css'

export default function RoundtableHall({ days = [] }) {
  const [account, setAccount] = useState(DAILY_TOP_SUBJECT)
  const [date, setDate] = useState('')
  const [period, setPeriod] = useState('day')
  const [selected, setSelected] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const candidate = canonicalDailyTopSubject(params.get('account') || DAILY_TOP_SUBJECT)
    if (isDailyTopSubject(candidate)) setAccount(candidate)
    const requested = params.get('date') || ''
    setDate(rankingWindow(requested) ? requested : '')
    const mode = params.get('period')
    if (['day', 'week', 'month'].includes(mode)) setPeriod(mode)
  }, [])
  const dates = useMemo(() => [...new Set(days.filter(day => dailyTopSubjectKey(day.subject) === dailyTopSubjectKey(account)).map(day => day.date))].sort().reverse(), [days, account])
  const anchor = date || dates[0] || shanghaiDateKey()
  const window = rankingWindow(anchor, period)
  const covered = dates.filter(day => day >= window.start && day <= window.end).length
  const periodLabel = { day: '日榜', week: '周榜', month: '月榜' }[period]
  const people = useMemo(() => historySeats(days, account, anchor, period), [days, account, anchor, period])
  const person = people.find(item => item.handle === selected) || people[0]
  const term = query.trim().toLowerCase().replace(/^@/, '')
  const matches = item => !term || `${item.name} ${item.handle}`.toLowerCase().includes(term)
  function choose(nextAccount, nextDate, nextPeriod = period) {
    setAccount(nextAccount); setDate(nextDate); setPeriod(nextPeriod); setSelected(''); setQuery('')
    const url = new URL(window.location.href)
    url.searchParams.set('account', nextAccount)
    url.searchParams.set('period', nextPeriod)
    if (nextDate) url.searchParams.set('date', nextDate)
    else url.searchParams.delete('date')
    window.history.replaceState(null, '', `${url.pathname}${url.search}`)
  }
  return <div className={styles.root}>
    <div className={styles.toolbar}>
      <InteractionAccountSelect account={account} onChoose={next => choose(next, '')} label="圆桌账号" ariaLabel="圆桌账号" />
      <div className={styles.periods} role="group" aria-label="榜单周期">{[['day', '日榜'], ['week', '周榜'], ['month', '月榜']].map(([value, label]) => <button key={value} type="button" aria-pressed={period === value} onClick={() => choose(account, anchor, value)}>{label}</button>)}</div>
      <label>选择日期<input type="date" value={anchor} onChange={event => { if (rankingWindow(event.target.value)) choose(account, event.target.value) }} /></label>
      <label>找一位伙伴<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="昵称或 @账号" /></label>
    </div>
    <div className={styles.caption}><strong>{periodLabel} · {people.length} 位在席</strong><span>{window.start} 至 {window.end} · 已收录 {covered} 天 · 上海时间</span></div>
    <p className={styles.note}>席位来自已收录的每日互动前十，按回复、提及和引用累计排序；不含私信，也不代表完整历史。记录更新后重新打开即可看到新排名。日榜取当天，周榜按周一至周日，月榜按自然月汇总。未收录日期不视为零互动，不足 10 位时保留空席。</p>
    {!people.length ? <p className={styles.empty}>这个账号在所选{periodLabel}时段还没有收录互动记录。选择其他日期或账号查看。</p> : <>
      <p className={styles.mobileHint}>十个席位，每个周期重新排名。点击席位查看这位伙伴的记录。</p>
      <div className={styles.viewport} tabIndex={0} aria-label="十人互动圆桌">
        <div className={styles.table}>
          <div className={styles.center}><span>大互动圆桌</span><strong>{people.length}</strong><span>位交流伙伴</span><small>{periodLabel}</small></div>
          {people.map((item, index) => <button key={item.handle} type="button" className={`${styles.seat} ${matches(item) ? '' : styles.dim}`} style={seatPosition(index)} aria-pressed={person?.handle === item.handle} onClick={() => setSelected(item.handle)} title={`第 ${item.rank} · ${item.name} @${item.handle} · ${item.count} 次`}><span>{item.name.slice(0, 2)}</span><small>{item.rank}</small></button>)}
        </div>
      </div>
      {person && <aside className={styles.detail} aria-live="polite"><strong>#{person.rank} {person.name}</strong><a href={`https://x.com/${person.handle}`} target="_blank" rel="noopener noreferrer">@{person.handle} ↗</a><span>{person.count} 次已收录互动 · {person.days} 天上榜 · 最近 {person.lastDate}</span></aside>}
      <details className={styles.list} open={Boolean(term) || undefined}><summary>查看席位名单（{people.filter(matches).length} 位）</summary><ol>{people.filter(matches).map(item => <li key={item.handle}><button onClick={() => setSelected(item.handle)}>#{item.rank} {item.name} <small>@{item.handle}</small></button><span>{item.count} 次 · {item.days} 天</span><a href={`https://x.com/${item.handle}`} target="_blank" rel="noopener noreferrer">主页 ↗</a></li>)}</ol>{term && !people.some(matches) && <p>当前席位没有匹配的伙伴。</p>}</details>
    </>}
  </div>
}
