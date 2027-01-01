'use client'

import { useEffect, useState } from 'react'
import { call } from '../api'
import { workbenchPlatform } from '../../../../lib/x/workbench/platforms.mjs'
import u from '../ui.module.css'
import s from '../ops.module.css'

const STATES = {
  running: ['执行中', u.chipOk], ready: ['可调度', u.chipAccent],
  waiting: ['等待中', ''], paused: ['已暂停', u.chipMuted], cooling: ['冷却或时段等待', ''],
  quota: ['额度已到', u.chipWarn], blocked: ['待处理', u.chipWarn],
}
const time = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' })

const accountKey = row => row.platform + ':' + row.account

export default function SchedulePool() {
  const [accounts, setAccounts] = useState(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState('')
  const [account, setAccount] = useState('')
  const [action, setAction] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let refreshing = false
    async function refresh() {
      if (refreshing) return
      refreshing = true
      const result = await call('/pool', { signal: controller.signal })
      refreshing = false
      if (controller.signal.aborted) return
      const valid = result.ok && Array.isArray(result.data.accounts)
      setFailed(!valid)
      setAccounts(valid ? result.data.accounts : [])
    }
    refresh()
    const refreshVisible = () => { if (!document.hidden) refresh() }
    const interval = setInterval(refreshVisible, 60000)
    document.addEventListener('visibilitychange', refreshVisible)
    return () => {
      controller.abort()
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshVisible)
    }
  }, [])

  const platforms = [...new Set((accounts || []).map(row => row.platform))]
  const active = platforms.includes(filter) ? filter : ''
  const scope = (accounts || []).filter(row => !active || row.platform === active)
  const selected = scope.some(row => accountKey(row) === account) ? account : ''
  const rows = scope.filter(row => !selected || accountKey(row) === selected)
  const actions = [...new Set(rows.flatMap(row => row.tasks.map(task => task.action)))]
  const category = actions.includes(action) ? action : ''
  const visible = rows.map(row => ({
    ...row, tasks: row.tasks.filter(task => !category || task.action === category),
  })).filter(row => row.tasks.length)
  return (
    <section className={u.section} aria-label="统一排班台">
      <div className={u.sectionHead}>
        <h2 className={u.sectionTitle}>统一排班台</h2>
        <p className={u.sectionQ}>全部任务自动候选 · 每个浏览器配置文件一次执行一项</p>
      </div>
      <p className={u.hint}>在插件「我的」中修改当前目标和账号定位。智能体先核对登录、时段、冷却、额度和风险，再按人设和等待时长选择。筛选只影响展示。</p>
      <div className={u.toolbar} role="group" aria-label="筛选候选任务">
        {['', ...platforms].map(id => (
          <button type="button" className={`${u.btn} ${u.sm} ${active === id ? u.on : ''}`} key={id}
            aria-pressed={active === id} onClick={() => { setFilter(id); setAccount(''); setAction('') }}>
            {id ? workbenchPlatform(id).label : '全部平台'}
          </button>
        ))}
        <select className={u.input} aria-label="按账号筛选" value={selected}
          onChange={event => { setAccount(event.target.value); setAction('') }}>
          <option value="">全部账号</option>
          {scope.map(row => (
            <option key={accountKey(row)} value={accountKey(row)}>{workbenchPlatform(row.platform).label} · @{row.account}</option>
          ))}
        </select>
        <select className={u.input} aria-label="按动作筛选" value={category} onChange={event => setAction(event.target.value)}>
          <option value="">全部动作</option>
          {actions.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      {accounts === null ? <p className={u.hint} role="status">读取排班中…</p> : null}
      {failed ? <p className={u.hint} role="alert">排班记录暂时不可用，稍后自动重试。</p> : null}
      {!failed && accounts?.length === 0 ? <p className={u.hint}>近 5 分钟没有任务池回执。请确认已更新插件并打开登录后的平台页面。</p> : null}
      <div className={s.consoleGrid}>
        {visible.map(row => (
          <article className={u.card} key={accountKey(row)}>
            <div className={s.consoleHead}>
              <strong className={s.consoleWho}>{workbenchPlatform(row.platform).label} · @{row.account}</strong>
              <span className={u.hint}>{time.format(row.at)} 上报</span>
            </div>
            <p className={s.consoleMetaRow}>{row.strategy} · {row.tasks.length} 项候选</p>
            <ul className={s.consoleTasks}>
              {row.tasks.map(task => {
                const [label, tone] = STATES[task.state]
                return (
                  <li key={task.id} className={s.consoleTask}>
                    <span className={s.consoleTaskName}>{task.label}</span>
                    <span className={s.consoleTaskState}>{task.weight ? `人设 ${task.weight > 0 ? '+' : ''}${task.weight} · ` : ''}{task.score} 分</span>
                    <span className={`${u.chip} ${tone}`}>{label}</span>
                  </li>
                )
              })}
            </ul>
          </article>
        ))}
      </div>
    </section>
  )
}
