'use client'

import AccountIntro from './AccountIntro'
import { accountIdentity } from '../../../lib/interaction/accountMatrix.js'
import { showcaseAccounts } from '../../../lib/x/workbench/showcase.js'
import { workbenchPlatform } from '../../../lib/x/workbench/platforms.mjs'

import { useCallback, useEffect, useRef, useState } from 'react'

import { ACTION_LABELS, OBSERVED_AGENTS } from '../../../lib/x/workbench/observeCore'
import { monitorAccountRows, splitStaleOfflineDevices, summarizeReports, summarizeTaskSuccesses } from '../../../lib/x/workbench/monitorPublic'
import { ago, call } from './api'
import u from './ui.module.css'
import s from './board.module.css'

const DEFAULT_MONITOR_ACCOUNT = OBSERVED_AGENTS[0]?.handle || ''

const PHASES = {
  online: ['在线', 'ok'],
  running: ['运行中', 'ok'],
  paused: ['已暂停', 'warn'],
  stopping: ['停止中', 'warn'],
  idle: ['空闲', 'idle'],
  offline: ['离线', 'off'],
  unknown: ['待心跳', 'off'],
}

const RESULTS = [['success', '成功'], ['failed', '失败'], ['skipped', '跳过'], ['limited', '受限']]

// CSS Modules 的类名必须逐字写进源码，模板拼接的类不会进编译产物。
const PHASE_CLASS = { ok: u.chipOk, warn: u.chipWarn, idle: '', off: u.chipMuted }
const RESULT_LABEL = { success: '成功', failed: '失败', skipped: '跳过', limited: '受限' }
const RESULT_CLASS = { success: u.chipOk, failed: u.chipBad, skipped: u.chipMuted, limited: u.chipWarn }

const todayInShanghai = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

function formatProfileCount(value, approximate = false) {
  if (value == null) return '未采集'
  return `${approximate ? '约 ' : ''}${new Intl.NumberFormat('zh-CN').format(value)}`
}

function AccountProfiles({ platform, profiles }) {
  const snapshots = new Map(profiles.map(profile => [profile.accountHandle.toLowerCase(), profile]))
  const handles = showcaseAccounts(platform)
  if (!handles.length) return <p className={u.hint}>还没有公开账号。</p>
  return (
    <ul className={s.deviceList}>
      {handles.map((handle) => {
        const profile = snapshots.get(handle) || { accountHandle: handle }
        const identity = accountIdentity(platform, handle)
        const name = identity?.name || profile.displayName || '@' + handle
        return (
          <li key={profile.accountHandle} className={u.card}>
            <div className={s.agentCardHead}>
              <span className={s.agentRobot} aria-hidden="true">
                {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className={s.accountAvatarFallback}>{String(name).slice(0, 1).toUpperCase()}</span>}
              </span>
              <div className={s.agentIdentity}>
                <h3 className={s.agentName}>{name}</h3>
                <span className={s.agentHandle}>@{identity?.handle || profile.accountHandle}</span>
              </div>
            </div>
            <AccountIntro identity={identity} profile={profile} />
            <div className={s.deviceMeta}>
              <span>粉丝 {formatProfileCount(profile.followers, profile.followersApproximate)}</span>
              <span>关注 {formatProfileCount(profile.following, profile.followingApproximate)}</span>
              {profile.observedAt ? <span>采集 {ago(profile.observedAt)}</span> : null}
            </div>
            {profile.profileUrl ? <a className={u.hint} href={profile.profileUrl} target="_blank" rel="noreferrer noopener">查看主页 ↗</a> : null}
          </li>
        )
      })}
    </ul>
  )
}
const adjacentDate = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)

function EventLine({ label, event }) {
  if (!event) return null
  return (
    <p className={s.deviceEvent}>
      {label}：{event.taskLabel || event.task}
      <span className={`${u.chip} ${u.chipSm} ${RESULT_CLASS[event.result] || ''}`}>{RESULT_LABEL[event.result] || event.result}</span>
      {event.occurredAt ? <span className={s.deviceAgo}>{ago(event.occurredAt)}</span> : null}
    </p>
  )
}

function deviceKey(device, index) {
  return device.id || `${device.accountHandle || 'unknown'}:${device.extensionVersion || ''}:${device.lastSeenAt || index}`
}

function DeviceCard({ device, latestVersion, owner }) {
  const [phaseLabel, tone] = device.attention
    ? [device.attention === 'login' ? '需登录' : '需验证账号', 'warn']
    : PHASES[device.phase] || PHASES.unknown
  return (
    <li className={u.card}>
      <div className={s.deviceHead}>
        <span className={s.deviceWho}>@{device.accountHandle || '账号待识别'}</span>
        <span className={`${u.chip} ${PHASE_CLASS[tone] || ''}`}>{phaseLabel}</span>
      </div>
      <div className={s.deviceMeta}>
        <span>心跳 {device.lastSeenAt ? ago(device.lastSeenAt) : '—'}</span>
        <span>v{device.extensionVersion || '—'}</span>
        {device.updateAvailable ? <span className={u.update}>可更新到 v{latestVersion}</span> : null}
      </div>
      {owner && OBSERVED_AGENTS.some(agent => agent.handle.toLowerCase() === device.accountHandle?.toLowerCase()) && (
        <a className={u.hint} href={'https://admin.2aran.com/admin/operation-tasks?account=' + encodeURIComponent(device.accountHandle)}>查看运营任务 ↗</a>
      )}
      <EventLine label="最近动作" event={device.lastAction} />
      <EventLine label="最近失败" event={device.lastFailure} />
    </li>
  )
}

export default function MonitorSection({ platform = 'x', view = 'accounts', account: accountProp = '', onAccountChange }) {
  const [date, setDate] = useState(todayInShanghai)
  const [account, setAccount] = useState(platform === 'x' ? String(accountProp || DEFAULT_MONITOR_ACCOUNT) : '')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [calendarOpen, setCalendarOpen] = useState(true)
  const [staleOpen, setStaleOpen] = useState(false)
  const requestRef = useRef(0)
  const dateRef = useRef(date)
  const accountRef = useRef(account)
  dateRef.current = date
  accountRef.current = account

  const load = useCallback(async ({ nextDate, nextAccount, quiet = false } = {}) => {
    const id = ++requestRef.current
    if (!quiet) {
      setLoading(true)
      setData(null)
    }
    const queryDate = nextDate || dateRef.current
    const queryAccount = nextAccount ?? accountRef.current
    const res = await call(`/monitor?platform=${encodeURIComponent(platform)}&date=${encodeURIComponent(queryDate)}&account=${encodeURIComponent(queryAccount)}`)
    if (id !== requestRef.current) return
    if (res.ok) {
      setData(res.data)
      setError('')
      if (res.data?.accountHandle && res.data.accountHandle.toLowerCase() !== accountRef.current.toLowerCase()) {
        setAccount(res.data.accountHandle)
      }
    } else {
      setError(res.data?.error === 'MIGRATION_REQUIRED' ? '监控数据表还没就绪' : '监控暂时读不到')
    }
    setLoading(false)
  }, [platform])

  useEffect(() => {
    const defaultAccount = platform === 'x' ? String(accountProp || DEFAULT_MONITOR_ACCOUNT) : ''
    setAccount(defaultAccount)
    load({ nextAccount: defaultAccount })
  }, [platform, accountProp, load])
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load({ quiet: true })
    }, 60000)
    return () => clearInterval(timer)
  }, [load])

  const changeDate = (next) => {
    if (!next || next === date) return
    setDate(next)
    load({ nextDate: next })
  }

  const changeAccount = (next) => {
    const handle = String(next || '').trim()
    if ((platform === 'x' && !handle) || handle.toLowerCase() === account.toLowerCase()) return
    if (platform === 'x' && typeof onAccountChange === 'function') {
      onAccountChange(handle)
      return
    }
    setAccount(handle)
    load({ nextAccount: handle })
  }

  const activeAgent = platform === 'x' ? OBSERVED_AGENTS.find((agent) => agent.handle.toLowerCase() === account.toLowerCase()) : null
  const calendarAccountLabel = activeAgent ? `${activeAgent.name} · @${activeAgent.handle}`
    : (account ? accountIdentity(platform, account)?.name || `@${account}` : '全部账号')
  const platformLabel = workbenchPlatform(platform).label

  const devices = monitorAccountRows(platform, data)
  const { current: currentDevices, stale: staleDevices } = splitStaleOfflineDevices(devices, data?.latestExtensionVersion || '')
  const staleVersions = [...new Set(staleDevices.map((device) => device.extensionVersion).filter(Boolean))]
  const tasks = data?.tasks || []
  const reports = data?.reports || []
  const trend = data?.trend || []
  const online = currentDevices.filter((device) => device.online && !device.attention).length
  const running = devices.filter((device) => device.phase === 'running').length
  const updateable = devices.filter((device) => device.updateAvailable).length
  const successes = tasks.reduce((sum, task) => sum + task.success, 0)
  const activeTasks = tasks.filter((task) => task.success + task.failed + task.skipped + task.limited > 0)
  const hasReport = platform === 'x' && reports.length > 0
  const dayActions = platform === 'x'
    ? (hasReport ? summarizeReports(reports) : summarizeTaskSuccesses(tasks))
    : Object.fromEntries(RESULTS.map(([key]) => [key, tasks.reduce((sum, task) => sum + task[key], 0)]))
  const showDayActions = hasReport || activeTasks.length > 0
  const maxBar = Math.max(1, ...trend.map((day) => day.success + day.failed + day.skipped + day.limited))
  const minDate = data?.minDate || adjacentDate(todayInShanghai(), -365)
  const maxDate = data?.maxDate || todayInShanghai()
  const today = todayInShanghai()
  const showAccounts = view === 'all' || view === 'accounts'
  const showMonitor = view === 'all' || view === 'monitor'
  const showInteractions = view === 'all' || view === 'interactions'

  return (
    <>
      {showAccounts && platform !== 'x' ? (
        <section id="accounts" className={s.tabBody}>
          <h3 className={u.subHead}>{platformLabel} 账号资料</h3>
          {error && <p className={u.hint} role="status">{error}</p>}
          <AccountProfiles platform={platform} profiles={data?.accountProfiles || []} />
        </section>
      ) : null}
      {showMonitor ? (
      <section id="monitor" className={s.tabBody}>
      <h3 className={u.subHead}>运行状态</h3>
      {error ? <p className={u.hint} role="status">{error}，稍后自动重试。</p> : null}

      <div className={s.monitorBoard}>
        <dl className={`${u.card} ${u.flush} ${s.monitorMetrics}`}>
          {[
            platform === 'x'
              ? ['在线实例', loading && !data ? '—' : online, '5 分钟内有心跳']
              : ['平台账号', !data ? '—' : devices.length, `${online} 个在线 · 近 5 分钟`],
            platform === 'x'
              ? ['运行中', !data ? '—' : running, '任务正在执行']
              : ['需登录', !data ? '—' : currentDevices.filter(device => device.attention === 'login').length, '插件提示登录失效'],
            platform === 'x'
              ? ['可更新', !data ? '—' : updateable, `站点 v${data?.latestExtensionVersion || '—'}`]
              : ['需验证', !data ? '—' : currentDevices.filter(device => device.attention === 'account-access').length, '账号访问受限'],
            ['当日确认成功', !data ? '—' : successes, account ? (date === today ? `@${account} 今日回执` : `@${account} · ${date}`) : `${platformLabel} · ${date}`],
          ].map(([label, value, detail]) => (
            <div key={label} className={s.monitorMetric}>
              <dt>{label}</dt>
              <dd>{value}</dd>
              <p>{detail}</p>
            </div>
          ))}
        </dl>

        {currentDevices.length ? (
          <ul className={s.deviceList}>
            {currentDevices.map((device, index) => (
              <DeviceCard key={deviceKey(device, index)} device={device} latestVersion={data?.latestExtensionVersion} owner={platform === 'x' && data?.owner} />
            ))}
          </ul>
        ) : staleDevices.length ? null : (
          <p className={u.hint}>{loading ? '正在读取插件实例。' : '还没有插件上报心跳。'}</p>
        )}

        {staleDevices.length ? (
          <div className={`${u.card} ${u.flush}`}>
            <button
              type="button"
              className={s.staleToggle}
              aria-expanded={staleOpen}
              aria-controls="x-monitor-stale-devices"
              onClick={() => setStaleOpen((open) => !open)}
            >
              <span>过时版本 · {staleDevices.length} 台离线{staleVersions.length ? ` · v${staleVersions.join('、v')}` : ''}</span>
              <span className={s.staleHint}>{staleOpen ? '收起' : '展开'}</span>
            </button>
            {staleOpen ? (
              <ul id="x-monitor-stale-devices" className={`${s.deviceList} ${s.staleList}`}>
                {staleDevices.map((device, index) => (
                  <DeviceCard key={deviceKey(device, index)} device={device} latestVersion={data?.latestExtensionVersion} owner={platform === 'x' && data?.owner} />
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
      </section>
      ) : null}

      {showInteractions ? (
      <section id="interactions" className={s.tabBody}>
      {error ? <p className={u.hint} role="status">{error}，稍后自动重试。</p> : null}
      <div className={`${u.card} ${u.flush} ${s.calendarPanel}`}>
        <button
          type="button"
          className={s.calendarToggle}
          aria-expanded={calendarOpen}
          aria-controls="x-monitor-calendar"
          onClick={() => setCalendarOpen((open) => !open)}
        >
          <span>日历 · {calendarAccountLabel} · {date === today ? '今天' : date}</span>
          <span className={s.calendarHint}>{calendarOpen ? '收起' : '展开趋势与单日明细'}</span>
        </button>
        {calendarOpen ? (
          <div id="x-monitor-calendar" className={s.calendarBody}>
            {platform === 'x' ? (
              <div className={s.calendarAccounts} role="tablist" aria-label="日历账号">
                {OBSERVED_AGENTS.map((agent) => {
                  const on = agent.handle.toLowerCase() === account.toLowerCase()
                  return (
                    <button
                      key={agent.handle}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      className={`${u.btn} ${u.sm} ${on ? u.on : ''}`}
                      onClick={() => changeAccount(agent.handle)}
                    >
                      {agent.name}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className={s.calendarAccounts}>
                <select className={u.input} aria-label="选择日历账号" value={account} onChange={event => changeAccount(event.target.value)}>
                  <option value="">全部账号</option>
                  {showcaseAccounts(platform).map(handle => (
                    <option key={handle} value={handle}>{accountIdentity(platform, handle)?.name || '@' + handle}</option>
                  ))}
                </select>
              </div>
            )}
            <div className={u.toolbar}>
              <button type="button" className={`${u.btn} ${u.sm} ${u.square}`} onClick={() => changeDate(adjacentDate(date, -1))} disabled={date <= minDate} aria-label="前一天">←</button>
              <input
                type="date"
                className={`${u.input} ${u.inputSm}`}
                value={date}
                min={minDate}
                max={maxDate}
                aria-label="选择日期"
                onChange={(event) => changeDate(event.target.value)}
              />
              <button type="button" className={`${u.btn} ${u.sm} ${u.square}`} onClick={() => changeDate(adjacentDate(date, 1))} disabled={date >= maxDate} aria-label="后一天">→</button>
              <button type="button" className={`${u.btn} ${u.sm}`} onClick={() => changeDate(today)} disabled={date === today}>今天</button>
            </div>

            <div className={s.trendScroll}>
              <div className={s.trendRow} role="group" aria-label={`${calendarAccountLabel} 近 ${trend.length} 天确认回执`}>
                {trend.map((day) => {
                  const total = day.success + day.failed + day.skipped + day.limited
                  const detail = RESULTS.map(([key, label]) => `${label} ${day[key]}`).join('，')
                  const selected = day.date === date
                  return (
                    <button
                      key={day.date}
                      type="button"
                      className={`${s.trendDay} ${selected ? s.trendDayOn : ''}`}
                      title={`${day.date}：${detail}`}
                      aria-label={`${day.date}，${detail}`}
                      aria-current={selected ? 'date' : undefined}
                      onClick={() => changeDate(day.date)}
                    >
                      <span className={s.trendCount}>{total || ''}</span>
                      <span className={s.trendBar} aria-hidden="true">
                        <i style={{ height: `${Math.round((total / maxBar) * 100)}%` }} />
                      </span>
                      <span className={s.trendDate}>{day.date.slice(5)}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className={s.daySummary}>
              <h3 className={u.subHead}>{calendarAccountLabel} · {date === today ? '今日动作' : `${date} 动作`}</h3>
              <dl className={s.actionGrid}>
                {(platform === 'x' ? ACTION_LABELS : RESULTS).map(([key, label]) => (
                  <div key={key}>
                    <dd>{showDayActions ? dayActions[key] : '—'}</dd>
                    <dt>{label}</dt>
                  </div>
                ))}
              </dl>
              {hasReport ? <p className={u.hint}>动作次数来自插件同步的日报。</p> : null}

              {activeTasks.length ? (
                <div className={u.tableWrap}>
                  <table className={u.table}>
                    <thead>
                      <tr><th scope="col">任务</th><th scope="col">成功</th><th scope="col">失败</th><th scope="col">跳过</th><th scope="col">受限</th></tr>
                    </thead>
                    <tbody>
                      {activeTasks.map((task) => (
                        <tr key={task.task}>
                          <th scope="row">{task.label}</th>
                          <td>{task.success}</td>
                          <td>{task.failed}</td>
                          <td>{task.skipped}</td>
                          <td>{task.limited}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : !error && <p className={u.hint}>{loading ? '正在读取回执。' : '这一天没有动作回执。'}</p>}
            </div>
          </div>
        ) : null}
      </div>
      </section>
      ) : null}
    </>
  )
}
