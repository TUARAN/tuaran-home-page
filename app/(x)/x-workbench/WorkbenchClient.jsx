'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

import XPage from './XPage'
import AccountIntro from './AccountIntro'
import { accountIdentity } from '../../../lib/interaction/accountMatrix.js'
import MonitorSection from './MonitorSection'
import PlatformDataBoard from './PlatformDataBoard'
import AgentRobotAvatar from './AgentRobotAvatar'
import CreatorJoin from './CreatorJoin'
import PromoFilms from './PromoFilms.jsx'
import { call, compact } from './api'
import { interactionMarketLabel } from '../../../lib/interaction/marketProfile.js'
import {
  ACTION_LABELS,
  AGENT_REPORT_STATE_LABELS,
  OBSERVED_AGENTS,
  OUTCOME_FOOTNOTE,
  OUTCOME_LABELS,
  actionCount,
  agentFootnote,
  agentReportState,
  formatShanghaiMinute,
  presentOutcome,
} from '../../../lib/x/workbench/observeCore'
import { useWorkbenchPlatform } from './PlatformPicker'
import { workbenchPlatform } from '../../../lib/x/workbench/platforms.mjs'
import u from './ui.module.css'
import s from './board.module.css'

const DETAIL_TABS = [
  { id: 'accounts', label: '账号' },
  { id: 'monitor', label: '运行' },
  { id: 'interactions', label: '互动' },
]

function Metric({ ready, value }) {
  if (!ready) return <span className={u.skeleton} aria-hidden="true" />
  if (value == null) return <span className={s.missing}>—</span>
  return compact(value)
}

const STATE_CHIP = { active: u.chipOk, idle: u.chipMuted }

function Audience({ data, ready }) {
  const stamp = formatShanghaiMinute(data?.observedAt)
  return (
    <div className={s.audience} role="group" aria-label="关注和粉丝总数">
      {[['following', '正在关注', 'followingApproximate'], ['followers', '粉丝', 'followersApproximate']].map(([key, label, approximateKey]) => (
        <span key={key}>
          <strong>
            {!ready ? <span className={u.skeleton} />
              : data?.[key] == null ? '—'
                : `${data?.[approximateKey] ? '约 ' : ''}${data[key].toLocaleString('zh-CN')}`}
          </strong> {label}
        </span>
      ))}
      {stamp ? <time dateTime={new Date(Number(data.observedAt)).toISOString()} title={stamp + ' 北京时间'}>{stamp} 采集</time>
        : ready && <span>未采集</span>}
    </div>
  )
}

function OutcomeCell({ ready, label, metricKey, metric }) {
  const shown = presentOutcome(metricKey, metric)
  return (
    <div className={s.outcomeCell}>
      <dd>
        {!ready ? <span className={u.skeleton} aria-hidden="true" />
          : shown.value == null ? <span className={s.missing}>未采集</span>
            : shown.value}
      </dd>
      <dt>{label}</dt>
      {ready && shown.sample ? <span className={s.outcomeSample}>{shown.sample}</span> : null}
    </div>
  )
}

function AgentAccounts({ agents, ready, account, onSelect }) {
  const selected = agents.find((agent) => agent.handle.toLowerCase() === String(account || '').toLowerCase()) || agents[0]
  const identity = accountIdentity('x', selected?.handle)
  return (
    <section id="agents" className={s.tabBody} aria-label="X 账号">
      <div className={s.agentGrid} role="tablist" aria-label="选择 X 账号">
        {agents.map((agent) => {
          const state = agentReportState(agent.actions, { ready })
          const active = selected && agent.handle === selected.handle
          return (
            <button
              key={agent.handle}
              type="button"
              role="tab"
              aria-selected={active}
              className={`${s.agentPickerCard} ${active ? s.agentPickerCardOn : ''}`}
              onClick={() => onSelect(agent.handle)}
            >
              <AgentRobotAvatar handle={agent.handle} src={agent.profile?.avatarUrl} className={s.agentRobot} />
              <span className={s.agentIdentity}>
                <strong className={s.agentName}>{accountIdentity('x', agent.handle)?.name || agent.name || agent.profile?.displayName || agent.handle}</strong>
                <span className={s.agentHandle}>@{agent.handle}</span>
              </span>
              <span className={`${u.chip} ${s.statusChip} ${STATE_CHIP[state] || ''}`}>
                {AGENT_REPORT_STATE_LABELS[state]}
              </span>
            </button>
          )
        })}
      </div>
      {selected ? (
        <article className={`${u.card} ${s.agentCard} ${s.agentDetail}`}>
          <div className={s.agentCardHead}>
            <AgentRobotAvatar handle={selected.handle} src={selected.profile?.avatarUrl} className={s.agentRobot} />
            <div className={s.agentIdentity}>
              <h3 className={s.agentName}>{identity?.name || selected.name || selected.profile?.displayName || selected.handle}</h3>
              <a href={`https://x.com/${selected.handle}`} target="_blank" rel="noreferrer noopener" className={s.agentHandle}>@{selected.handle}</a>
              {selected.market ? (
                <span className={`${s.agentMarket} ${selected.market === 'en' ? s.agentMarketEn : ''}`}>
                  {interactionMarketLabel(selected.market)}
                </span>
              ) : null}
            </div>
            <span className={`${u.chip} ${s.statusChip} ${STATE_CHIP[agentReportState(selected.actions, { ready })] || ''}`}>
              {AGENT_REPORT_STATE_LABELS[agentReportState(selected.actions, { ready })]}
            </span>
          </div>
          <AccountIntro identity={identity} profile={selected.profile} />
          <Audience data={selected.audience} ready={ready} />
          {selected.persona?.role || selected.persona?.goal || selected.persona?.tone ? (
            <details className={s.personaDetails}>
              <summary>查看当前运行设定（与公开简介分开维护）</summary>
              <dl className={s.personaBlock} aria-label="角色设定">
                {[
                  ['role', '定位'],
                  ['goal', '目标'],
                  ['tone', '回复'],
                ].map(([field, label]) => (
                  selected.persona[field] ? (
                    <div key={field} className={s.personaLine}>
                      <dt>{label}</dt>
                      <dd>{selected.persona[field]}</dd>
                    </div>
                  ) : null
                ))}
              </dl>
            </details>
          ) : null}
          <dl className={s.metricRow} aria-label="今日操作次数">
            {ACTION_LABELS.map(([key, label]) => (
              <div key={key} className={s.metricCell}>
                <dd><Metric ready={ready} value={actionCount(selected.actions, key)} /></dd>
                <dt>{label}</dt>
              </div>
            ))}
          </dl>
          <dl className={s.outcomeRow} aria-label="动作效果">
            {OUTCOME_LABELS.map(([key, label]) => (
              <OutcomeCell key={key} ready={ready} label={label} metricKey={key} metric={selected.outcomes?.[key]} />
            ))}
          </dl>
        </article>
      ) : null}
    </section>
  )
}

export default function WorkbenchClient() {
  const [platform, setPlatform] = useWorkbenchPlatform()
  const platformMeta = workbenchPlatform(platform)
  const [detailTab, setDetailTab] = useState('accounts')
  const [account, setAccount] = useState(() => OBSERVED_AGENTS[0]?.handle || '')
  const [observe, setObserve] = useState(null)

  useEffect(() => {
    if (platform !== 'x') {
      setObserve(null)
      return
    }
    call('/observe').then((res) => setObserve(res.ok ? res.data : { agents: [], gaps: ['暂时读不到，请稍后再试。'] }))
  }, [platform])

  useEffect(() => {
    if (platform !== 'x') {
      setAccount('')
      return
    }
    const requested = new URLSearchParams(window.location.search).get('account')?.toLowerCase()
    const matched = OBSERVED_AGENTS.find((agent) => agent.handle.toLowerCase() === requested)
    setAccount(matched?.handle || OBSERVED_AGENTS[0]?.handle || '')
  }, [platform])

  const selectAccount = useCallback((handle) => {
    const matched = OBSERVED_AGENTS.find((agent) => agent.handle.toLowerCase() === String(handle || '').toLowerCase())
    if (!matched) return
    setAccount(matched.handle)
    const url = new URL(window.location.href)
    url.searchParams.set('platform', 'x')
    url.searchParams.set('account', matched.handle)
    window.history.replaceState({}, '', url)
  }, [])

  const selectPlatform = useCallback((next) => {
    if (next === platform) return
    setPlatform(next)
    setDetailTab('accounts')
  }, [platform, setPlatform])

  const ready = Boolean(observe)
  const agents = observe?.agents?.length ? observe.agents : OBSERVED_AGENTS.map((agent) => ({ ...agent, actions: {} }))
  const showMonitor = platform !== 'x' || detailTab !== 'accounts'

  return (
    <XPage
      active="/x-workbench"
      kicker="大互动智能体 · Chrome 插件"
      title={<>下一位客户，<br /><span>可能就在评论区。</span></>}
      intro="你最拿手的事，正好有人在问。你判断哪些问题值得答，大互动智能体按你的账号策略跨平台排班，跟进评论和回复。我是阿燃，想带你试试怎样用作品推广自己、靠互动获客，再看看各个平台有哪些适合你的创作者收益计划。"
      actions={(
        <>
          <CreatorJoin />
          <a className={u.link} href="#platform-overview">看站长实测 ↓</a>
        </>
      )}
      media={<PromoFilms />}
    >
      <PlatformDataBoard platform={platform} onSelect={selectPlatform} />

      <section id="platform-detail" className={u.section} aria-label="当前平台">
        <div className={s.detailHead}>
          <div className={s.detailTitle}>
            <p className={s.detailKicker}>站长实测 · 当前平台</p>
            <h2 className={u.sectionTitle}>
              {platformMeta.label}
              {platformMeta.beta ? <span className={`${u.chip} ${u.chipSm}`}>beta</span> : null}
            </h2>
            <p className={u.sectionQ}>{platformMeta.intro}</p>
          </div>
          <div className={s.quickLinks}>
            <Link href="/roundtable">圆桌 ↗</Link>
            <Link href="/theory">使用说明 ↗</Link>
          </div>
        </div>

        <div className={s.detailTabs} role="tablist" aria-label="当前平台详情">
          {DETAIL_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={detailTab === tab.id}
              className={`${s.detailTab} ${detailTab === tab.id ? s.detailTabOn : ''}`}
              onClick={() => setDetailTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" aria-label={`${platformMeta.label}${DETAIL_TABS.find((tab) => tab.id === detailTab)?.label || ''}`}>
          {platform === 'x' && detailTab === 'accounts' ? (
            <AgentAccounts agents={agents} ready={ready} account={account} onSelect={selectAccount} />
          ) : null}
          {showMonitor ? (
            <MonitorSection
              key={platform}
              platform={platform}
              view={detailTab}
              account={platform === 'x' ? account : ''}
              onAccountChange={selectAccount}
            />
          ) : null}
        </div>

        <details className={s.scopeNote}>
          <summary>统计口径与刷新节奏 <span className={s.scopeNoteHint}>按需查看</span></summary>
          <p className={u.hint}>{observe?.footnote || agentFootnote({ reportDate: observe?.reportDate, pendingUpdate: observe === null })}</p>
          <p className={u.hint}>{OUTCOME_FOOTNOTE}</p>
          {(observe?.gaps || []).map((gap) => <p key={gap} className={u.hint}>{gap}</p>)}
        </details>
        <div className={s.invite}>
          <div>
            <h3>你想在 {platformMeta.label} 上接什么活儿？</h3>
            <p>带一件作品来，聊聊谁可能用得上、在哪儿能遇见他们。想靠创作拿收益，也可以一起核对平台的参与条件。上面是站长的互动记录，你的账号不会自动公开。</p>
          </div>
          <CreatorJoin platform={platformMeta.label} />
        </div>
      </section>
    </XPage>
  )
}
