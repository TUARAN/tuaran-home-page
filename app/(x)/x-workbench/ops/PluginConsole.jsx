'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { COMMAND_STATUS_LABELS } from '../../../../lib/x/workbench/monitorPublic'
import { ago, call } from '../api'
import u from '../ui.module.css'
import s from '../ops.module.css'

const DEVICE_PHASE = {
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
  'schedule-set': '排班',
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
  schedule: ['排班', '全流程启停、单项任务与是否参与排班'],
  events: ['动作明细', '插件确认执行的每一条动作'],
}

export default function PluginConsole({ view = 'devices' }) {
  const [date, setDate] = useState(todayInShanghai)
  const [platform, setPlatform] = useState('x')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState('')
  const [note, setNote] = useState('')
  const [pendingRules, setPendingRules] = useState({})
  const requestRef = useRef(0)
  const dateRef = useRef(date)
  dateRef.current = date

  const load = useCallback(async ({ nextDate, quiet = false } = {}) => {
    const id = ++requestRef.current
    if (!quiet) setLoading(true)
    const res = await call(`/monitor?platform=${encodeURIComponent(platform)}&date=${encodeURIComponent(nextDate || dateRef.current)}`)
    if (id !== requestRef.current) return
    if (res.ok) {
      setData(res.data)
      setError('')
    } else {
      setError(res.data?.error === 'MIGRATION_REQUIRED' ? '插件数据表还没就绪' : '监控暂时读不到')
    }
    setLoading(false)
  }, [platform])

  useEffect(() => { setData(null); load() }, [load])
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load({ quiet: true })
    }, 60000)
    return () => clearInterval(timer)
  }, [load])

  const send = async (deviceId, command, mode = '', payload = null) => {
    const key = `${deviceId}:${command}:${mode}`
    setBusyKey(key)
    setNote('')
    try {
      const res = await fetch('/api/admin/community-actions/monitor', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId, command, mode, ...(payload ? { payload } : {}) }),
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

  const ruleEnabled = (device, mode) => {
    const key = `${device.id}:${mode}`
    if (key in pendingRules) return pendingRules[key]
    const rule = (device.schedule?.rules || []).find((item) => item.mode === mode)
    return rule ? rule.enabled !== false : true
  }

  const toggleRule = async (device, mode, enabled) => {
    const key = `${device.id}:${mode}`
    setPendingRules((current) => ({ ...current, [key]: enabled }))
    const result = await send(device.id, 'schedule-set', '', { rules: { [mode]: { enabled } } })
    if (!result.ok) {
      setPendingRules((current) => {
        const next = { ...current }
        delete next[key]
        return next
      })
    }
  }

  const devices = data?.devices || []
  const owner = Boolean(data?.owner)
  const events = data?.events || []
  const today = todayInShanghai()
  const controls = owner && view === 'schedule' && platform === 'x'
  const [title, question] = VIEW_HEAD[view] || VIEW_HEAD.devices

  return (
    <section id="plugin-console" className={u.section}>
      <div className={u.sectionHead}>
        <span className={u.sectionMark} aria-hidden="true" />
        <h2 className={u.sectionTitle}>{title}</h2>
        <p className={u.sectionQ}>{question}</p>
      </div>

      <div className={s.opsPlatformTabs} role="tablist" aria-label="后台平台">
        {[['x', 'X'], ['juejin', '掘金'], ['xhs', '小红书']].map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={platform === value} className={platform === value ? s.opsPlatformOn : ''} onClick={() => setPlatform(value)}>{label}</button>
        ))}
        <span>{platform === 'x' ? 'X 账号日报、排班与动作明细' : platform === 'juejin' ? '掘金签到、沸点与草稿回执' : '小红书推荐评论、笔记浇给与高质帖管理回执'}</span>
      </div>
      {error ? <p className={u.hint} role="status">{error}，稍后自动重试。</p> : null}
      {note ? <p className={u.hint} role="status">{note} · 更新于 {clock(Date.now())}</p> : null}
      <p className={u.hint}>远程启停、排班和动作明细在这里看。名录采集、推文转 PDF、共享雷达配对要读 X 页面，仍在插件「设置中心 › 低频工具」里运行。</p>
      {view !== 'events' ? (
      <div className={s.consoleGrid}>
        {devices.map((device) => {
          const [phaseLabel, phaseClass] = DEVICE_PHASE[device.phase] || DEVICE_PHASE.unknown
          const tasks = tasksOf(device)
          const joined = tasks.filter((task) => ruleEnabled(device, task.mode)).length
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

              <p className={s.consoleNow}>
                当前：<strong>{device.schedule?.now?.label || (device.schedule?.enabled ? '调度中' : '排班已暂停')}</strong>
                {device.schedule?.next?.label ? <span> · 下一项 {device.schedule.next.label}</span> : null}
              </p>

              {tasks.length ? (
                <>
                  <h3 className={s.consoleSub}>任务 {controls ? `· ${joined}/${tasks.length} 项在排班` : ''}</h3>
                  <ul className={s.consoleTasks}>
                    {tasks.map((task) => {
                      const active = task.phase === 'running' || task.phase === 'starting'
                      const taskBusy = busyKey === `${device.id}:${active ? 'task-stop' : 'task-start'}:${task.mode}`
                      return (
                        <li key={task.mode} className={s.consoleTask}>
                          <span className={s.consoleTaskName}>{task.label || task.mode}</span>
                          <span className={s.consoleTaskState}>{TASK_PHASE[task.phase] || task.phase}</span>
                          {controls ? (
                            <>
                              <button
                                type="button"
                                className={`${u.btn} ${u.sm}`}
                                disabled={taskBusy || flowBusy && !active}
                                onClick={() => send(device.id, active ? 'task-stop' : 'task-start', task.mode)}
                              >
                                {taskBusy ? '…' : active ? '停止' : '启动'}
                              </button>
                              <label className={s.consoleJoin}>
                                <input
                                  type="checkbox"
                                  checked={ruleEnabled(device, task.mode)}
                                  disabled={flowBusy}
                                  aria-label={`${task.label || task.mode}参与排班`}
                                  onChange={(event) => toggleRule(device, task.mode, event.target.checked)}
                                />
                                排班
                              </label>
                            </>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : (
                <p className={u.hint}>{device.telemetry ? '插件还没上报任务列表。' : '等待插件上报任务状态。'}</p>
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
        {!devices.length ? <p className={u.hint}>{loading ? '正在读取插件实例。' : '还没有插件上报心跳。'}</p> : null}
      </div>
      ) : null}

      {view === 'events' && (owner || loading) ? (
      <div className={`${u.card} ${s.consoleEvents}`}>
        <div className={u.toolbar}>
          <h3 className={s.consoleSub}>{date === today ? '今天' : date}</h3>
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
        {events.length ? (
            <div className={u.tableWrap}>
              <table className={u.table}>
                <thead>
                  <tr><th scope="col">时间</th><th scope="col">任务</th><th scope="col">结果</th><th scope="col">错误码</th></tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id}>
                      <th scope="row">{clock(event.occurredAt)}</th>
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
