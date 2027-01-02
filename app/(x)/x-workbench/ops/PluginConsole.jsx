'use client'

import { workbenchPlatform } from '../../../../lib/x/workbench/platforms.mjs'

import { useCallback, useEffect, useRef, useState } from 'react'

import { COMMAND_STATUS_LABELS, monitorAccountRows } from '../../../../lib/x/workbench/monitorPublic'
import { ago, call } from '../api'
import u from '../ui.module.css'
import s from '../ops.module.css'

const DEVICE_PHASE = {
  online: ['在线', u.chipOk],
  running: ['运行中', u.chipOk],
  paused: ['已暂停', u.chipWarn],
  stopping: ['停止中', u.chipWarn],
  idle: ['空闲', ''],
  offline: ['离线', u.chipMuted],
  unknown: ['待心跳', u.chipMuted],
}

const TASK_PHASE = {
  running: '运行中',
  starting: '正在启动',
  waiting: '等待中',
  paused: '等待中',
  stopping: '停止中',
  idle: '已停止',
  unknown: '需处理',
  blocked: '需处理',
}

const COMMAND_LABEL = {
  'flow-start': '全流程启动',
  'flow-pause': '暂停全部',
  'task-start': '启动任务',
  'task-stop': '停止任务',
  'ext-update': '远程更新插件',
  'schedule-set': '历史排班配置',
}

const RESULT_LABEL = { success: '成功', failed: '失败', skipped: '跳过', limited: '受限' }
const RESULT_CLASS = { success: u.chipOk, failed: u.chipBad, skipped: u.chipMuted, limited: u.chipWarn }

const todayInShanghai = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const clock = (value) => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))

function tasksOf(device) {
  return (device.groups || []).flatMap((group) => (group.tasks || []).map((task) => ({ ...task, groupLabel: group.label })))
}

// view：devices 只看设备状态（所有人）；schedule 远程启停与排班；events 动作明细。后两个只给站长。
const VIEW_HEAD = {
  devices: ['插件状态', '每台设备的版本、心跳与当前任务'],
  schedule: ['X 远程操作', '启动或暂停此账号的排班，必要时手动执行任务'],
  events: ['动作明细', '插件确认执行的每一条动作'],
}

export default function PluginConsole({ view = 'devices', platform = 'x' }) {
  const [date, setDate] = useState(todayInShanghai)
  const [account, setAccount] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState('')
  const [note, setNote] = useState('')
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
    const handle = view === 'events' ? (nextAccount ?? accountRef.current) : ''
    const res = await call(`/monitor?scope=ops&account=${encodeURIComponent(handle || '__all__')}&platform=${encodeURIComponent(platform)}&date=${encodeURIComponent(nextDate || dateRef.current)}`)
    if (id !== requestRef.current) return
    if (res.ok) {
      setData(res.data)
      setError('')
    } else {
      setError(res.data?.error === 'MIGRATION_REQUIRED' ? '插件数据表还没就绪' : '监控暂时读不到')
    }
    setLoading(false)
  }, [platform, view])

  useEffect(() => { setAccount(''); load({ nextAccount: '' }) }, [load])
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load({ quiet: true })
    }, 60000)
    return () => clearInterval(timer)
  }, [load])

  const send = async (deviceId, command, mode = '') => {
    const key = `${deviceId}:${command}:${mode}`
    setBusyKey(key)
    setNote('')
    try {
      const res = await fetch('/api/admin/community-actions/monitor', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId, command, mode }),
        signal: AbortSignal.timeout(15000),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) {
        setNote(body?.error === 'MIGRATION_REQUIRED' ? '指令表还没就绪' : '指令下发失败')
        return { ok: false }
      }
      setNote(`${COMMAND_LABEL[command] || command}${mode ? ` · ${TASK_PHASE[mode] || ''}` : ''}已排队，等插件心跳执行`)
      load({ quiet: true })
      return { ok: true }
    } catch {
      setNote('指令下发失败')
      return { ok: false }
    } finally {
      setBusyKey('')
    }
  }

  const devices = monitorAccountRows(platform, data)
  const owner = Boolean(data?.owner)
  const events = data?.events || []
  const handles = [...new Set([account, ...(data?.accounts || []), ...events.map(event => event.accountHandle)].filter(Boolean))]
  const today = todayInShanghai()
  const controls = owner && view === 'schedule' && platform === 'x'
  const [title, question] = VIEW_HEAD[view] || VIEW_HEAD.devices

  return (
    <section id="plugin-console" className={u.section}>
      <div className={u.sectionHead}>
        <span className={u.sectionMark} aria-hidden="true" />
        <h2 className={u.sectionTitle}>{title}</h2>
        <p className={u.sectionQ}>{platform !== 'x' && view === 'devices' ? '已登记账号与插件最近一次心跳' : question}</p>
      </div>

      {error ? <p className={u.hint} role="status">{error}，稍后自动重试。</p> : null}
      {note ? <p className={u.hint} role="status">{note} · 更新于 {clock(Date.now())}</p> : null}
      <p className={u.hint}>{!owner ? '这里展示站长账号的运行记录。请在自己的浏览器插件中查看个人任务。' : platform === 'x' ? '远程启停、排班和动作明细在这里看。名录采集、推文转 PDF、共享雷达配对要读 X 页面，仍在插件「设置中心 › 低频工具」里运行。' : `${workbenchPlatform(platform).label} 任务由已登录对应网站的浏览器插件执行，这里只读插件现场与回执；不绑定 X 账号。`}</p>
      {view !== 'events' ? (
      <div className={s.consoleGrid}>
        {devices.map((device) => {
          const [phaseLabel, phaseClass] = device.attention
            ? [device.attention === 'login' ? '需登录' : '需验证账号', u.chipWarn]
            : DEVICE_PHASE[device.phase] || DEVICE_PHASE.unknown
          const tasks = tasksOf(device)
          const flowBusy = busyKey.startsWith(`${device.id}:`)
          return (
            <article key={device.id || device.accountHandle} className={u.card}>
              <div className={s.consoleHead}>
                <span className={s.consoleWho}>@{device.accountHandle || '账号待识别'}</span>
                <span className={`${u.chip} ${phaseClass || ''}`}>{phaseLabel}</span>
              </div>
              <p className={s.consoleMetaRow}>
                <span>v{device.extensionVersion || '—'}</span>
                <span>心跳 {device.lastSeenAt ? ago(device.lastSeenAt) : '—'}</span>
                {device.updateAvailable ? <span className={u.update}>可更新到 v{data?.latestExtensionVersion}</span> : null}
              </p>

              {controls ? (
                <div className={s.consoleActions}>
                  {device.schedule?.enabled ? (
                    <button type="button" className={`${u.btn} ${u.sm}`} disabled={flowBusy} onClick={() => send(device.id, 'flow-pause')}>暂停全部</button>
                  ) : (
                    <button type="button" className={`${u.btn} ${u.sm} ${u.primary}`} disabled={flowBusy} onClick={() => send(device.id, 'flow-start')}>全流程启动</button>
                  )}
                  <button type="button" className={`${u.btn} ${u.sm}`} disabled={flowBusy || busyKey === `${device.id}:ext-update:`} onClick={() => send(device.id, 'ext-update')}>更新插件</button>
                </div>
              ) : null}

              {platform === 'x' ? <p className={s.consoleNow}>
                当前：<strong>{device.schedule?.now?.label || (device.schedule?.enabled ? '调度中' : '排班已暂停')}</strong>
                {device.schedule?.next?.label ? <span> · 预计候选 {device.schedule.next.label}</span> : null}
              </p> : null}

              {tasks.length ? (
                <>
                  <h3 className={s.consoleSub}>全部任务 · {tasks.length} 项</h3>
                  <ul className={s.consoleTasks}>
                    {tasks.map((task) => {
                      const active = task.phase === 'running' || task.phase === 'starting'
                      const taskBusy = busyKey === `${device.id}:${active ? 'task-stop' : 'task-start'}:${task.mode}`
                      return (
                        <li key={task.mode} className={s.consoleTask}>
                          <span className={s.consoleTaskName}>{task.label || task.mode}</span>
                          <span className={s.consoleTaskState}>{TASK_PHASE[task.phase] || task.phase}</span>
                          {controls ? (
                            <button
                              type="button"
                              className={`${u.btn} ${u.sm}`}
                              disabled={taskBusy || (!active && (flowBusy || !device.schedule?.enabled))}
                              onClick={() => send(device.id, active ? 'task-stop' : 'task-start', task.mode)}
                            >
                              {taskBusy ? '…' : active ? '停止' : '立即执行'}
                            </button>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : (
                <p className={u.hint}>{platform !== 'x'
                  ? (device.lastAction ? `最近动作 · ${device.lastAction.taskLabel} · ${RESULT_LABEL[device.lastAction.result]} · ${ago(device.lastAction.occurredAt)}` : '暂无近期动作回执。')
                  : (device.telemetry ? '插件还没上报任务列表。' : '等待插件上报任务状态。')}</p>
              )}

              {controls && (device.commands || []).length ? (
                <>
                  <h3 className={s.consoleSub}>最近指令</h3>
                  <ul className={s.consoleCommands}>
                    {device.commands.slice(0, 4).map((item) => (
                      <li key={item.id}>
                        {clock(item.createdAt)} · {item.command === 'schedule-set' ? '排班' : (item.modeLabel || COMMAND_LABEL[item.command] || item.command)} · {COMMAND_STATUS_LABELS[item.status] || item.status}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </article>
          )
        })}
        {!devices.length ? <p className={u.hint}>{loading ? '正在读取插件实例。' : platform === 'x' ? '还没有插件上报心跳。' : '还没有识别到已登录账号。'}</p> : null}
      </div>
      ) : null}

      {view === 'events' && (owner || loading) ? (
      <div className={`${u.card} ${s.consoleEvents}`}>
        <div className={u.toolbar}>
          <h3 className={s.consoleSub}>{date === today ? '今天' : date}</h3>
          <select
            className={`${u.input} ${u.inputSm}`}
            value={account}
            aria-label="选择动作明细账号"
            onChange={event => {
              const nextAccount = event.target.value
              setAccount(nextAccount)
              load({ nextAccount })
            }}
          >
            <option value="">全部账号</option>
            {handles.map(handle => <option key={handle} value={handle}>@{handle}</option>)}
          </select>
          <input
            type="date"
            className={`${u.input} ${u.inputSm}`}
            value={date}
            max={data?.maxDate || today}
            min={data?.minDate || undefined}
            aria-label="选择动作明细日期"
            onChange={(event) => {
              const next = event.target.value
              if (!next || next === date) return
              setDate(next)
              load({ nextDate: next })
            }}
          />
          <button type="button" className={`${u.btn} ${u.sm}`} disabled={date === today} onClick={() => { setDate(today); load({ nextDate: today }) }}>今天</button>
        </div>
        {data && !data.countsMigrationRequired ? (
          <p className={u.hint}>当日回执 · {Object.entries(RESULT_LABEL).map(([key, label]) =>
            `${label} ${data.tasks.reduce((sum, task) => sum + task[key], 0)}`
          ).join(' · ')}</p>
        ) : null}
        {events.length ? (
            <div className={u.tableWrap}>
              <table className={u.table}>
                <thead>
                  <tr><th scope="col">时间</th><th scope="col">账号</th><th scope="col">任务</th><th scope="col">结果</th><th scope="col">错误码</th></tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id}>
                      <th scope="row">{clock(event.occurredAt)}</th>
                      <td>{event.accountHandle ? '@' + event.accountHandle : '未识别'}</td>
                      <td>{event.taskLabel || event.task}</td>
                      <td><span className={`${u.chip} ${u.chipSm} ${RESULT_CLASS[event.result] || ''}`}>{RESULT_LABEL[event.result] || event.result}</span></td>
                      <td>{event.errorCode || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className={u.hint}>{loading ? '正在读取动作明细。' : '这一天没有确认动作。'}</p>}
      </div>
      ) : null}
    </section>
  )
}
