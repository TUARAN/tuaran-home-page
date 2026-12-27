'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { WORKBENCH_PLATFORMS } from '../../../lib/x/workbench/platforms.mjs'
import { summarizePlatformDashboard, summarizePlatformMonitor } from '../../../lib/x/workbench/platformDashboard.mjs'
import styles from './platformDataBoard.module.css'

const API = '/api/x-workbench/monitor'
const REFRESH_MS = 60000
const ACTION_LABELS = { success: '确认成功', failed: '失败', limited: '受限', skipped: '跳过' }
const PLATFORM_MARKS = { x: 'X', juejin: '掘', xhs: '红', csdn: 'C', zhihu: '知', toutiao: '头', github: 'GH' }

const emptyRow = (platform) => ({
  platformId: platform.id,
  label: platform.label,
  detail: platform.intro || '',
  ok: false,
  error: '',
  loading: true,
  accounts: null,
  devices: null,
  staleDevices: null,
  online: null,
  offline: null,
  blocked: null,
  login: null,
  pending: null,
  success: null,
  failed: null,
  skipped: null,
  limited: null,
  profiles: null,
  followers: null,
  following: null,
  taskCount: null,
  topTasks: [],
  selectedDate: '',
  lastSeenAt: 0,
})

const formatNumber = (value) => value == null ? '—' : new Intl.NumberFormat('zh-CN').format(value)
const formatTime = (value) => {
  const date = value ? new Date(value) : null
  if (!date || !Number.isFinite(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(date)
}
const formatAge = (value) => {
  if (!value) return '暂无心跳'
  const minutes = Math.max(0, Math.round((Date.now() - value) / 60000))
  if (minutes < 1) return '刚刚有心跳'
  if (minutes < 60) return `${minutes} 分钟前有心跳`
  return `${Math.round(minutes / 60)} 小时前有心跳`
}

function statusText(row) {
  if (row.loading) return '读数中'
  if (!row.ok) return row.error || '读取失败'
  const needs = (row.blocked || 0) + (row.login || 0)
  if (row.online > 0) return needs > 0 ? `${row.online} 在线 · ${needs} 需处理` : `${row.online} 个在线`
  if (row.blocked > 0) return `账号验证 ${row.blocked}`
  if (row.login > 0) return `登录失效 ${row.login}`
  if ((row.offline || 0) > 0 || (row.devices || 0) > 0) return `离线 ${row.offline ?? row.devices}`
  if ((row.pending || 0) > 0) return `未启动 ${row.pending}`
  return '暂无实例'
}

function statusTone(row) {
  if (row.loading) return 'loading'
  if (!row.ok) return 'error'
  if (row.online > 0) return 'online'
  if ((row.blocked || 0) + (row.login || 0) + (row.pending || 0) > 0) return 'attention'
  return 'offline'
}

function actionBar(row) {
  const total = row.success + row.failed + row.limited + row.skipped
  if (!total) return null
  return (
    <div className={styles.actionBar} aria-label="今日动作构成">
      {row.success > 0 ? <span data-kind="success" style={{ flexGrow: row.success }} /> : null}
      {row.failed > 0 ? <span data-kind="failed" style={{ flexGrow: row.failed }} /> : null}
      {row.limited > 0 ? <span data-kind="limited" style={{ flexGrow: row.limited }} /> : null}
      {row.skipped > 0 ? <span data-kind="skipped" style={{ flexGrow: row.skipped }} /> : null}
    </div>
  )
}

function PlatformCard({ row }) {
  const mark = PLATFORM_MARKS[row.platformId] || row.label.slice(0, 1)
  const total = row.ok ? row.success + row.failed + row.limited + row.skipped : null
  return (
    <article className={styles.platformCard} data-platform={row.platformId} aria-label={`${row.label}数据`}>
      <header className={styles.cardHead}>
        <span className={styles.mark} aria-hidden="true">{mark}</span>
        <div className={styles.cardIdentity}>
          <h4>{row.label}</h4>
          <small>{row.ok ? `${formatAge(row.lastSeenAt)}${row.selectedDate ? ` · ${row.selectedDate}` : ''}` : row.loading ? '正在读取公开回执…' : '未读到平台数据'}</small>
        </div>
        <span className={styles.status} data-tone={statusTone(row)}>{statusText(row)}</span>
      </header>

      {row.loading ? (
        <div className={styles.skeletonGrid} aria-hidden="true">
          <span /><span /><span /><span />
        </div>
      ) : row.ok ? (
        <>
          <div className={styles.statGrid}>
            <div className={styles.stat}><small>平台账号</small><strong>{formatNumber(row.accounts)}</strong></div>
            <div className={styles.stat}><small>在线实例</small><strong>{formatNumber(row.online)}<em>/{formatNumber(row.devices)}</em></strong></div>
            <div className={styles.stat}><small>今日确认</small><strong>{formatNumber(row.success)}</strong></div>
            <div className={styles.stat}><small>今日异常</small><strong>{formatNumber(row.failed + row.limited + row.skipped)}</strong></div>
          </div>
          <div className={styles.stateLine} aria-label="实例状态分类">
            <span>在线 {formatNumber(row.online)}</span>
            <span>离线 {formatNumber(row.offline)}</span>
            <span data-tone="attention">账号验证 {formatNumber(row.blocked)}</span>
            <span data-tone="attention">登录失效 {formatNumber(row.login)}</span>
            <span>未启动 {formatNumber(row.pending)}</span>
            {row.staleDevices > 0 ? <span data-tone="muted">旧版本离线 {formatNumber(row.staleDevices)} 已排除</span> : null}
          </div>
          {actionBar(row)}
          <div className={styles.cardFoot}>
            <span>资料 {formatNumber(row.profiles)} 条 · 粉丝 {formatNumber(row.followers)} · 关注 {formatNumber(row.following)}</span>
            <span>任务 {formatNumber(row.taskCount)} 项{total == null ? '' : ` · 动作 ${formatNumber(total)}`}</span>
          </div>
          {row.topTasks.length ? (
            <div className={styles.taskStrip} aria-label="今日主要动作">
              {row.topTasks.map((task) => (
                <span key={task.task}>
                  {task.label} <b>{task.success}</b>
                  {task.failed + task.limited + task.skipped > 0 ? <em>/{task.failed + task.limited + task.skipped}</em> : null}
                </span>
              ))}
            </div>
          ) : <p className={styles.cardEmpty}>今日暂无确认动作</p>}
        </>
      ) : (
        <div className={styles.cardError} role="status">
          <strong>读取失败</strong>
          <span>{row.error || '公开监控暂时不可用，稍后重试。'}</span>
        </div>
      )}
    </article>
  )
}

function PlatformActionChart({ rows }) {
  const containerRef = useRef(null)
  const readyRows = useMemo(() => rows.filter((row) => row.ok), [rows])

  useEffect(() => {
    const node = containerRef.current
    if (!node || !readyRows.length) return undefined
    let cancelled = false
    let chart = null
    let observer = null
    const draw = async () => {
      const [echarts, charts, components, renderers] = await Promise.all([
        import('echarts/core'),
        import('echarts/charts'),
        import('echarts/components'),
        import('echarts/renderers'),
      ])
      if (cancelled) return
      const { BarChart } = charts
      const { GridComponent, LegendComponent, TooltipComponent } = components
      const { SVGRenderer } = renderers
      echarts.use([BarChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer])
      const style = getComputedStyle(node)
      const ink = style.getPropertyValue('--ink').trim() || '#0f172a'
      const muted = style.getPropertyValue('--sub').trim() || '#64748b'
      const line = style.getPropertyValue('--edge').trim() || 'rgba(148,163,184,.28)'
      chart = echarts.init(node, null, { renderer: 'svg' })
      chart.setOption({
        animationDuration: 360,
        backgroundColor: 'transparent',
        grid: { left: 58, right: 14, top: 30, bottom: 24, containLabel: false },
        legend: {
          top: 0, right: 0, itemWidth: 9, itemHeight: 9, itemGap: 12,
          textStyle: { color: muted, fontSize: 10 },
          data: Object.values(ACTION_LABELS),
        },
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        xAxis: {
          type: 'value', minInterval: 1,
          axisLabel: { color: muted, fontSize: 10 },
          splitLine: { lineStyle: { color: line } },
        },
        yAxis: {
          type: 'category', inverse: true,
          data: readyRows.map((row) => row.label),
          axisLine: { show: false }, axisTick: { show: false },
          axisLabel: { color: ink, fontSize: 11, width: 48, overflow: 'truncate' },
        },
        series: [
          { name: ACTION_LABELS.success, type: 'bar', stack: 'actions', barMaxWidth: 16, data: readyRows.map((row) => row.success), itemStyle: { color: '#2563eb' } },
          { name: ACTION_LABELS.failed, type: 'bar', stack: 'actions', barMaxWidth: 16, data: readyRows.map((row) => row.failed), itemStyle: { color: '#dc2626' } },
          { name: ACTION_LABELS.limited, type: 'bar', stack: 'actions', barMaxWidth: 16, data: readyRows.map((row) => row.limited), itemStyle: { color: '#d97706' } },
          { name: ACTION_LABELS.skipped, type: 'bar', stack: 'actions', barMaxWidth: 16, data: readyRows.map((row) => row.skipped), itemStyle: { color: '#94a3b8' } },
        ],
      })
      if (typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(() => chart?.resize?.())
        observer.observe(node)
      }
    }
    draw().catch(() => { /* chart failure should not block platform cards */ })
    return () => {
      cancelled = true
      observer?.disconnect?.()
      chart?.dispose?.()
    }
  }, [readyRows])

  if (!readyRows.length) return null
  const label = readyRows.map((row) => `${row.label}确认${row.success}失败${row.failed}受限${row.limited}跳过${row.skipped}`).join('；')
  return (
    <div className={styles.chartCard}>
      <div className={styles.chartHead}>
        <div>
          <h4>今日动作分布</h4>
          <p>按平台对比确认成功、失败、受限与跳过；只读公开回执。</p>
        </div>
        <span className={styles.chartHint}>单位：次</span>
      </div>
      <div ref={containerRef} className={styles.chart} role="img" aria-label={`全平台今日动作分布：${label}`} />
    </div>
  )
}

export default function PlatformDataBoard() {
  const [rows, setRows] = useState(() => WORKBENCH_PLATFORMS.map(emptyRow))
  const [loading, setLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState(0)
  const [refreshError, setRefreshError] = useState('')
  const requestRef = useRef(0)

  const load = useCallback(async () => {
    const requestId = ++requestRef.current
    setLoading(true)
    setRefreshError('')
    const results = await Promise.all(WORKBENCH_PLATFORMS.map(async (platform) => {
      try {
        const response = await fetch(`${API}?platform=${encodeURIComponent(platform.monitorPlatform)}`, { credentials: 'include', cache: 'no-store' })
        const payload = await response.json().catch(() => null)
        if (!response.ok) return { ...summarizePlatformMonitor(platform, { ok: false, error: `HTTP ${response.status}` }), error: `HTTP ${response.status}` }
        return summarizePlatformMonitor(platform, payload)
      } catch {
        return { ...summarizePlatformMonitor(platform, { ok: false, error: '网络不可用' }), error: '网络不可用' }
      }
    }))
    if (requestId !== requestRef.current) return
    setRows(results)
    setLoading(false)
    if (results.some((row) => row.ok)) {
      setUpdatedAt(Date.now())
      setRefreshError(results.some((row) => !row.ok) ? '部分平台暂时没有读到公开数据' : '')
    } else {
      setRefreshError('公开监控暂时不可用，请稍后重试')
    }
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load()
    }, REFRESH_MS)
    return () => {
      requestRef.current += 1
      clearInterval(timer)
    }
  }, [load])

  const totals = useMemo(() => summarizePlatformDashboard(rows), [rows])
  const selectedDate = rows.find((row) => row.selectedDate)?.selectedDate || ''
  const allLoading = loading && !updatedAt
  const hasReady = totals.ready > 0
  const totalText = (value) => hasReady ? formatNumber(value) : '—'

  return (
    <section id="platform-data-board" className={styles.board} aria-label="全平台实时数据看板" aria-busy={allLoading}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}><span className={styles.liveDot} aria-hidden="true" />PLATFORM PULSE / LIVE</p>
          <h2 className={styles.title}>全平台实时数据看板</h2>
          <p className={styles.subtitle}>汇总七个平台的插件心跳、账号资料与今日动作回执。未上报显示「—」，不按 0 计算。</p>
        </div>
        <div className={styles.headerSide}>
          <span className={styles.stamp}>{selectedDate ? `数据日期 ${selectedDate}` : '数据日期 —'} · 更新 {formatTime(updatedAt)}</span>
          <button type="button" className={styles.refresh} onClick={load} disabled={loading}>
            {loading ? '读数中…' : '刷新数据 ↻'}
          </button>
        </div>
      </header>

      <div className={styles.totals} aria-label="全平台汇总">
        <div><small>接入平台</small><strong>{totals.platforms}</strong><span>{totals.ready}/{totals.platforms} 已读到</span></div>
        <div><small>在线实例</small><strong>{totalText(totals.online)}<em>/{totalText(totals.devices)}</em></strong><span>普通离线 {totalText(totals.offline)} · 账号验证 {totalText(totals.blocked)} · 登录失效 {totalText(totals.login)}</span></div>
        <div><small>今日确认成功</small><strong>{totalText(totals.success)}</strong><span>已确认动作回执</span></div>
        <div><small>今日异常</small><strong>{totalText(totals.failed + totals.limited + totals.skipped)}</strong><span>失败 {totalText(totals.failed)} · 受限 {totalText(totals.limited)} · 跳过 {totalText(totals.skipped)}</span></div>
      </div>

      {refreshError ? <p className={styles.notice} role="status">{refreshError}</p> : null}
      <PlatformActionChart rows={rows} />
      <div className={styles.grid}>
        {rows.map((row) => <PlatformCard key={row.platformId} row={row} />)}
      </div>
      <p className={styles.footnote}>账号资料与粉丝、关注数约每 24 小时刷新；心跳约 1–2 分钟一次，5 分钟无心跳算离线。旧版本离线实例已从在线分母排除；账号验证、登录失效与普通离线分开统计。X 的账号按账号池展示，其他平台按当前登录账号展示。</p>
    </section>
  )
}
