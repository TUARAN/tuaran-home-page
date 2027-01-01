'use client'

import { useCallback, useEffect, useState } from 'react'

import AgentTab from './AgentTab'
import PersonaRolesTab from './PersonaRolesTab'
import PlatformPicker, { useWorkbenchPlatform } from './PlatformPicker'
import OpsFrame from './ops/OpsFrame'
import PluginConsole from './ops/PluginConsole'
import SchedulePool from './ops/SchedulePool'
import AccountMatrix from './ops/AccountMatrix'
import { useSharedSession } from './sharedSession'
import { call } from './api'
import { workbenchPlatform } from '../../../lib/x/workbench/platforms.mjs'
import u from './ui.module.css'
import s from './ops.module.css'

// 后台先按平台切换，再进入该平台的分区。X 有账号绑定与角色设定；掘金、小红书只有插件。
const TABS = [
  { id: 'accounts', label: '账号与插件' },
  { id: 'matrix', label: '账号矩阵', owner: true },
  { id: 'roles', label: '角色设定', owner: true, platforms: ['x'] },
  { id: 'schedule', label: '排班', owner: true },
  { id: 'events', label: '动作明细', owner: true },
]


function tabCopy(platform, tab) {
  const label = workbenchPlatform(platform).label
  if (tab === 'accounts') {
    return platform === 'x'
      ? '绑定 X 账号并连接浏览器插件。在排班台查看各平台的候选任务和账号策略。'
      : `查看${label}插件现场、心跳与当前任务；${label}任务在已登录${label}页面的插件里运行，不绑定 X 账号。`
  }
  if (tab === 'matrix') return '按产品查看各账号的昵称、简介和产品链接。复制后可在对应平台使用，不会自动修改第三方主页。'
  if (tab === 'roles') return '维护 X 账号在公开首页展示的定位、目标与回复语气。'
  if (tab === 'schedule') return '任务中心按七类动作汇总近 5 分钟的回执。同类任务放在一起，方便对照各平台账号的策略、分数和状态。'
  if (tab === 'events') return `按日期回看${label}插件确认执行的每一条动作。`
  return ''
}

const readTab = () => new URLSearchParams(window.location.search).get('tab') || 'accounts'

export default function OperatorClient() {
  const { isOwner, loading: sessionLoading } = useSharedSession()
  const [platform, setPlatform] = useWorkbenchPlatform()
  const platformMeta = workbenchPlatform(platform)
  const [signedIn, setSignedIn] = useState(false)
  const [ready, setReady] = useState(false)
  const [accounts, setAccounts] = useState([])
  const [handle, setHandle] = useState('')
  const [tab, setTab] = useState('accounts')
  const [returnTo, setReturnTo] = useState('https://x.2aran.com/x-workbench/ops')

  const loadAccounts = useCallback(async () => {
    const res = await call('/accounts')
    if (!res.ok) {
      setSignedIn(false)
      setAccounts([])
      setReady(true)
      return
    }
    setAccounts(res.data.accounts || [])
    setHandle((current) => (res.data.accounts.some((account) => account.handle === current) ? current : res.data.accounts[0]?.handle || ''))
    setSignedIn(true)
    setReady(true)
  }, [])

  useEffect(() => { loadAccounts() }, [loadAccounts])
  useEffect(() => {
    setReturnTo(window.location.href)
    setTab(readTab())
    const onPop = () => setTab(readTab())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const tabs = TABS
    .filter((item) => (!item.owner || isOwner) && (!item.platforms || item.platforms.includes(platform)))
    .map((item) => (item.id === 'accounts' && platform !== 'x' ? { ...item, label: '插件状态' } : item))
  const title = isOwner ? '站长后台' : (platform === 'x' ? '账号与插件' : '插件状态')
  const current = !sessionLoading && tabs.some((item) => item.id === tab) ? tab : 'accounts'
  const allPlatforms = current === 'schedule' || current === 'matrix'

  useEffect(() => {
    if (sessionLoading) return
    document.title = `${title} · 大互动`
    if (current !== tab) {
      const url = new URL(window.location.href)
      url.searchParams.delete('tab')
      window.history.replaceState(null, '', url)
    }
  }, [sessionLoading, title, current, tab])

  const pickTab = (id) => {
    if (id === current) return
    setTab(id)
    const url = new URL(window.location.href)
    if (id === 'accounts') url.searchParams.delete('tab')
    else url.searchParams.set('tab', id)
    window.history.pushState(null, '', url)
    window.scrollTo({ top: 0 })
  }

  const loginHref = `https://2aran.com/login?returnTo=${encodeURIComponent(returnTo)}`

  return (
    <OpsFrame title={title} tabs={signedIn ? tabs : []} current={current} onTab={pickTab} returnTo={returnTo}>
      {!ready && <p className={u.hint}>读取中</p>}
      {ready && !signedIn && (
        <section className={u.card}>
          <h1 className={u.h2}>登录后继续</h1>
          <a className={`${u.btn} ${u.primary}`} href={loginHref}>登录</a>
        </section>
      )}
      {ready && signedIn ? (
        <header className={s.opsHero}>
          <div>
            <p className={s.opsKicker}>{isOwner ? 'Owner Console' : 'Account & Plugin'}</p>
            <h1 className={s.opsHeroTitle}>{title}</h1>
            <p className={s.opsHeroDesc}>{tabCopy(platform, current)}</p>
          </div>
          <div className={s.opsHeroChips} aria-label="后台范围">
            <span>{current === 'matrix' ? '账号矩阵' : current === 'schedule' ? '智能排班' : platformMeta.label}</span>
            {allPlatforms ? <span>全平台</span> : platform === 'x'
              ? <><span>账号与角色</span><span>插件配对</span><span>排班</span></>
              : <><span>插件状态</span><span>排班</span><span>动作明细</span></>}
          </div>
        </header>
      ) : null}
      {ready && signedIn && !allPlatforms ? <PlatformPicker platform={platform} onChange={setPlatform} /> : null}
      {ready && signedIn && current === 'accounts' && platform === 'x' && (
        <>
          <p className={`${u.hint} ${s.opsLead}`}>绑定 X 账号、配对浏览器插件。六路角色可在「角色设定」维护，插件会同步站点人格；掘金与小红书按各自平台查看插件现场。</p>
          <AgentTab accounts={accounts} active={handle} onSelect={setHandle} onAccounts={loadAccounts} />
          <PluginConsole view="devices" platform="x" />
        </>
      )}
      {ready && signedIn && current === 'accounts' && platform !== 'x' && (
        <>
          <p className={`${u.hint} ${s.opsLead}`}>{platformMeta.intro} 这里只查看插件现场与回执，不绑定 X 账号。</p>
          <PluginConsole view="devices" platform={platform} />
        </>
      )}
      {ready && signedIn && isOwner && current === 'matrix' && <AccountMatrix />}
      {ready && signedIn && current === 'roles' && isOwner && platform === 'x' && <PersonaRolesTab accounts={accounts} onAccounts={loadAccounts} />}
      {ready && signedIn && isOwner && current === 'schedule' && (
        <>
          <SchedulePool />
          <details className={s.scheduleControls}>
            <summary>X 远程操作与指令记录</summary>
            <PluginConsole view="schedule" platform="x" />
          </details>
        </>
      )}
      {ready && signedIn && current === 'events' && <PluginConsole view="events" platform={platform} />}
    </OpsFrame>
  )
}
