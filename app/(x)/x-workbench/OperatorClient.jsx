'use client'

import { useCallback, useEffect, useState } from 'react'

import AgentTab from './AgentTab'
import PersonaRolesTab from './PersonaRolesTab'
import OpsFrame from './ops/OpsFrame'
import PluginConsole from './ops/PluginConsole'
import { useSharedSession } from './sharedSession'
import { call } from './api'
import u from './ui.module.css'
import s from './ops.module.css'

// 后台分区。普通用户只有「账号与插件」；排班和动作明细只给站长，不留占位。
const TABS = [
  { id: 'accounts', label: '账号与插件' },
  { id: 'roles', label: '角色设定', owner: true },
  { id: 'schedule', label: '排班', owner: true },
  { id: 'events', label: '动作明细', owner: true },
]

const TAB_COPY = {
  accounts: '绑定账号并连接浏览器插件；X、掘金与小红书共用同一套配对。',
  roles: '维护公开首页展示的角色定位、目标与回复语气。',
  schedule: '查看插件现场、远程启停与各项任务的排班状态。',
  events: '按日期回看插件确认执行的每一条动作。',
}

const readTab = () => new URLSearchParams(window.location.search).get('tab') || 'accounts'

export default function OperatorClient() {
  const { isOwner, loading: sessionLoading } = useSharedSession()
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

  const tabs = TABS.filter((item) => !item.owner || isOwner)
  const title = isOwner ? '站长后台' : '账号与插件'
  // 会话读完前先停在默认分区，读完后非站长访问 ?tab=schedule 也落回账号与插件
  const current = !sessionLoading && tabs.some((item) => item.id === tab) ? tab : 'accounts'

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
            <p className={s.opsHeroDesc}>{TAB_COPY[current] || TAB_COPY.accounts}</p>
          </div>
          <div className={s.opsHeroChips} aria-label="后台范围">
            <span>X</span><span>掘金</span><span>小红书</span><span>插件配对</span>
          </div>
        </header>
      ) : null}
      {ready && signedIn && current === 'accounts' && (
        <>
          <p className={`${u.hint} ${s.opsLead}`}>绑定 X 账号、配对浏览器插件。六路角色可在「角色设定」维护，插件会同步站点人格；掘金与小红书任务同样由这套插件执行。</p>
          <AgentTab accounts={accounts} active={handle} onSelect={setHandle} onAccounts={loadAccounts} />
          <PluginConsole view="devices" />
        </>
      )}
      {ready && signedIn && current === 'roles' && isOwner && <PersonaRolesTab accounts={accounts} onAccounts={loadAccounts} />}
      {ready && signedIn && current === 'schedule' && <PluginConsole view="schedule" />}
      {ready && signedIn && current === 'events' && <PluginConsole view="events" />}
    </OpsFrame>
  )
}
