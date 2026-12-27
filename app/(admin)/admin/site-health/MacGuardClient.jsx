'use client'

import { useEffect, useState } from 'react'
import { AdminButton, AdminPagination, DataTable, Section, StatCard } from '../../components/ui'
import { problems } from '../../../../lib/admin/macGuard'

const local = ts => new Date((ts + 28800) * 1000).toISOString().slice(0, 19).replace('T', ' ')
const columns = [
  { key: 'hour', header: '时段', render: r => String(r.hour).padStart(2, '0') + ':00' },
  { key: 'normal', header: '正常', align: 'right' },
  { key: 'abnormal', header: '异常', align: 'right', render: r => r.abnormal ? <strong className="text-rose-600">{r.abnormal}</strong> : 0 },
  { key: 'missing', header: '缺测', align: 'right' },
  { key: 'actions', header: '恢复请求', align: 'right' },
]

export default function MacGuardClient() {
  const [day, setDay] = useState(0)
  const [offset, setOffset] = useState(0)
  const [refresh, setRefresh] = useState(0)
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const res = await fetch('/api/admin/mac-guard?offset=' + day, { signal: controller.signal, cache: 'no-store' })
        if (!res.ok) throw new Error()
        const result = await res.json()
        if (!controller.signal.aborted) {
          setData(result)
          setFailed(false)
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, 60000)
    return () => { clearInterval(timer); controller.abort() }
  }, [day, refresh])

  const retry = <AdminButton size="sm" onClick={() => setRefresh(n => n + 1)}>刷新</AdminButton>
  if (failed || !data?.latest) return (
    <Section title="Mac 守护" actions={retry}>
      <p role="status">{failed ? '巡检记录读取失败，请检查登录和数据库状态。' : data ? '尚未收到这台 Mac 的巡检记录。' : '正在读取巡检记录…'}</p>
    </Section>
  )
  const { latest, hours, events, start, now } = data
  const stale = now - latest.ts > 180
  const issues = problems(latest)
  const sum = key => hours.reduce((n, h) => n + h[key], 0)
  const seen = sum('normal') + sum('abnormal')
  function jump(value) {
    setOffset(0)
    setData(null)
    setDay(value)
  }
  return <>
    <Section title="最近一次巡检" description={local(latest.ts) + ' · 北京时间 · 每分钟刷新'} actions={retry}>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="上报状态" value={stale ? '已过期' : issues.length ? '异常' : '正常'}
          tone={stale ? 'warning' : issues.length ? 'danger' : 'success'}
          sub={stale ? '超过 3 分钟未收到新样本，当前状态未知' : issues.join('、') || '本机检查通过'} />
        <StatCard label="T3 后端" value={latest.error ? '未知' : latest.http ? 'HTTP ' + latest.http : '无响应'} sub={latest.error ? '巡检失败' : latest.app ? '应用运行中' : '应用未运行'} />
        <StatCard label="远程隧道" value={({ ready: '就绪', reconnecting: '重连中', absent: '未运行', unknown: '未知' })[latest.tunnel]}
          sub={latest.error ? '网络未知' : !latest.wifi ? 'Wi-Fi 未开启' : latest.ip ? 'Wi-Fi 已开启 · 有 IPv4 地址' : '无 IPv4 地址'} />
        <StatCard label="供电与保活" value={latest.error ? '未知' : latest.ac ? '已接电' : '未检出接电'} sub={latest.error ? '巡检失败' : latest.awake ? '守护保活中' : '守护未保活'} />
      </div>
    </Section>
    <Section title={local(start).slice(0, 10) + ' · 巡检记录'} description="北京时间，保留近 30 天。每 30 秒计一格，缺测不算断线。接入前的快照只列在事件中。"
      actions={<>
        <AdminButton size="sm" disabled={day >= 29} onClick={() => jump(day + 1)}>前一天</AdminButton>
        <AdminButton size="sm" disabled={!day} onClick={() => jump(day - 1)}>后一天</AdminButton>
        <AdminButton size="sm" disabled={!day} onClick={() => jump(0)}>今天</AdminButton>
      </>}>
      <p className="mb-3 text-sm tabular-nums">
        {seen ? '巡检覆盖 ' + (100 * seen / (seen + sum('missing'))).toFixed(1) + '% · 正常 ' + sum('normal') + ' · 异常 ' + sum('abnormal') + ' · 缺测 ' + sum('missing') + ' · 恢复请求 ' + sum('actions') + ' 次' : '当天暂无逐次巡检数据。'}
      </p>
      {seen > 0 && <DataTable compact columns={columns} rows={hours.filter(h => h.expected || h.normal || h.abnormal).reverse()} rowKey={h => h.hour} />}
    </Section>
    <Section title="状态变化与恢复请求" description="显示当日首次采样、状态变化及尝试执行的恢复动作。隧道就绪并不能证明手机端全程可达。">
      {!events.length && <p>当天没有事件记录。</p>}
      <ul className="divide-y divide-gray-500/20 text-sm">
        {events.slice(offset, offset + 20).map(e => <li key={e.ts} className="flex gap-3 py-2"><time className="tabular-nums">{local(e.ts).slice(11)}</time><span>{e.text}</span></li>)}
      </ul>
      <AdminPagination total={events.length} offset={offset} onOffsetChange={setOffset} />
    </Section>
  </>
}
