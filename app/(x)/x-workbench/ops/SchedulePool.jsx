'use client'

import { useEffect, useState } from 'react'
import { call } from '../api'
import { WORKBENCH_PLATFORMS, workbenchPlatform } from '../../../../lib/x/workbench/platforms.mjs'
import taxonomy from '../../../../tools/x-reply-clipboard-extension/actionTaxonomy.js'
import u from '../ui.module.css'
import s from '../ops.module.css'

const STATES = {
  running: ['执行中', u.chipOk], ready: ['可调度', u.chipAccent],
  waiting: ['等待中', ''], paused: ['已暂停', u.chipMuted], cooling: ['冷却或时段等待', ''],
  quota: ['额度已到', u.chipWarn], blocked: ['待处理', u.chipWarn],
}
const time = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' })

const accountKey = row => row.platform + ':' + row.account

// 与插件共用动作、任务名称和展示顺序。只合并标题，账号的分数和状态始终逐条保留。
function groupTasks(rows) {
  const families = new Map(taxonomy.TASK_FAMILIES.map(family => [family.id, { ...family, entries: [] }]))
  for (const row of rows) {
    for (const task of row.tasks) {
      const family = taxonomy.taskFamily(row.platform, task.id)
      const id = family?.id || row.platform + ':' + task.id
      if (!families.has(id)) {
        const categoryId = [...taxonomy.CATEGORIES, taxonomy.MAINTAIN].find(item => item.label === task.action)?.id
        families.set(id, { id, categoryId, label: task.label, entries: [] })
      }
      families.get(id).entries.push({ row, task })
    }
  }
  const category = ({ id, label }) => {
    const tasks = [...families.values()].filter(item => item.categoryId === id && item.entries.length)
    return { id, label, tasks, count: tasks.reduce((sum, item) => sum + item.entries.length, 0) }
  }
  return { actions: taxonomy.CATEGORIES.map(category), maintenance: category(taxonomy.MAINTAIN) }
}

function Candidate({ row, task }) {
  const [label, tone] = STATES[task.state]
  return (
    <li className={s.poolCandidate}>
      <div className={s.poolIdentity}>
        <strong>{workbenchPlatform(row.platform).label} · <bdi>@{row.account}</bdi></strong>
        <span>{task.label}</span>
      </div>
      <span className={s.poolStrategy}><span className={u.srOnly}>账号策略 </span>{row.strategy}</span>
      <span className={s.poolScore}>
        {task.weight ? `人设 ${task.weight > 0 ? '+' : ''}${task.weight} · ` : ''}
        <strong>{task.score} 分</strong>
      </span>
      <span className={`${u.chip} ${tone} ${s.poolState}`}>{label}</span>
      <time className={s.poolTime} dateTime={new Date(row.at).toISOString()}>{time.format(row.at)} 上报</time>
    </li>
  )
}

function ActionGroup({ group }) {
  const sense = group.id === 'sense'
  return (
    <section className={`${u.card} ${s.poolGroup}`} aria-labelledby={`pool-${group.id}`}>
      <div className={u.toolbar}>
        <h3 id={`pool-${group.id}`}>{group.label}</h3>
        {sense && <p>读帖、查看主页、选择目标是互动前的准备步骤，不单独计数。</p>}
        {group.id === taxonomy.MAINTAIN.id && <p>签到、补签不计入七类互动。</p>}
        {!sense && !group.count && <p>当前筛选下没有候选任务。</p>}
      </div>
      {group.tasks.map(family => (
        <div className={s.poolFamily} key={family.id}>
          <div className={s.poolFamilyTitle}>
            <h4>{family.label}</h4>
            {family.anchor && (
              <a className={u.link} href={`/theory#${family.anchor}`} target="_blank" rel="noopener noreferrer"
                aria-label={`查看${family.label}规则（在新标签页打开）`}>
                规则 <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
          <ul>
            {family.entries.map(({ row, task }) => (
              <Candidate key={accountKey(row) + ':' + task.id} row={row} task={task} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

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
      const valid = result.ok && Array.isArray(result.data?.accounts)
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

  // 已选账号的回执过期时保持筛选，不要自动换成另一个同名账号。
  const platforms = WORKBENCH_PLATFORMS.filter(({ id }) => accounts?.some(row => row.platform === id))
  const scope = (accounts || []).filter(row => !filter || row.platform === filter)
  const rows = scope.filter(row => !account || accountKey(row) === account)
  const { actions, maintenance } = groupTasks(rows)
  const visible = actions.filter(group => action ? action === group.id : group.count || group.id === 'sense')
  const count = visible.reduce((sum, group) => sum + group.count, 0)
  const showMaintenance = action === maintenance.id || (!action && maintenance.count > 0)
  const summary = []
  if (!rows.length) summary.push('所选范围近 5 分钟没有任务池回执。')
  else if (action === 'sense') summary.push('感知是互动前置步骤')
  else {
    if (action !== maintenance.id) summary.push(`${count} 项互动候选`)
    if (showMaintenance) summary.push(`${maintenance.count} 项账号维护`)
  }
  return (
    <section className={u.section} aria-label="统一排班台">
      <div className={u.sectionHead}>
        <h2 className={u.sectionTitle}>统一排班台</h2>
        <p className={u.sectionQ}>每个浏览器配置文件一次执行一项</p>
      </div>
      <p className={u.hint}>在插件「我的」中修改当前目标和账号定位。智能体先核对登录、时段、冷却、额度和风险，再按人设和等待时长选择。筛选只影响展示。</p>
      {accounts === null ? <p className={u.hint} role="status">读取排班中…</p> : null}
      {failed ? <p className={u.hint} role="alert">排班记录暂时不可用，稍后自动重试。</p> : null}
      {!failed && accounts?.length === 0 ? <p className={u.hint}>近 5 分钟没有任务池回执。请确认已更新插件并打开登录后的平台页面。</p> : null}
      {accounts?.length > 0 && (
        <div className={s.poolBoard}>
          <div className={u.toolbar} role="group" aria-label="按动作筛选">
            {[{ id: '', label: '全部动作' }, ...actions].map(({ id, label, count }) => (
              <button key={id} type="button" aria-pressed={action === id} onClick={() => setAction(id)}
                className={`${u.btn} ${u.sm} ${action === id ? u.on : ''}`}>
                {label}
                {id && rows.length > 0 && <span className={s.poolCount}>{id === 'sense' ? '前置' : count}</span>}
              </button>
            ))}
          </div>
          <div className={`${u.toolbar} ${s.poolFilters}`}>
            <select className={u.input} aria-label="按平台筛选" value={filter}
              onChange={event => { setFilter(event.target.value); setAccount('') }}>
              <option value="">全部平台</option>
              {filter && !scope.length && <option value={filter}>{workbenchPlatform(filter).label}（暂无回执）</option>}
              {platforms.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
            <select className={u.input} aria-label="按账号筛选" value={account} onChange={event => setAccount(event.target.value)}>
              <option value="">全部账号</option>
              {account && !rows.length && <option value={account}>所选账号暂无回执</option>}
              {scope.map(row => (
                <option key={accountKey(row)} value={accountKey(row)}>{workbenchPlatform(row.platform).label} · @{row.account}</option>
              ))}
            </select>
            {(maintenance.count > 0 || action === maintenance.id) && (
              <button type="button" className={`${u.btn} ${u.sm} ${action === maintenance.id ? u.on : ''}`}
                aria-pressed={action === maintenance.id} onClick={() => setAction(action === maintenance.id ? '' : maintenance.id)}>
                只看账号维护
              </button>
            )}
            <span className={u.note} role="status">{summary.join(' · ')}</span>
          </div>
          {rows.length > 0 && visible.map(group => <ActionGroup key={group.id} group={group} />)}
          {rows.length > 0 && showMaintenance && <ActionGroup group={maintenance} />}
        </div>
      )}
    </section>
  )
}
