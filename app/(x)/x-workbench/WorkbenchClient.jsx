'use client'

import { useEffect, useState } from 'react'

import XPage from './XPage'
import MonitorSection from './MonitorSection'
import PlatformDataBoard from './PlatformDataBoard'
import AgentRobotAvatar from './AgentRobotAvatar'
import RoundtableHall from '../../(site)/resources/big-interaction-whitepaper/roundtable/RoundtableHall'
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
import CreatorLetter from './CreatorLetter'
import HomeNav from './HomeNav'
import PlatformPicker, { useWorkbenchPlatform } from './PlatformPicker'
import { workbenchPlatform } from '../../../lib/x/workbench/platforms.mjs'
import u from './ui.module.css'
import s from './board.module.css'
import h from './homeNav.module.css'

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

export default function WorkbenchClient() {
  const [platform, setPlatform] = useWorkbenchPlatform()
  const platformMeta = workbenchPlatform(platform)
  const [observe, setObserve] = useState(null)
  const [roundtableDays, setRoundtableDays] = useState(null)

  useEffect(() => {
    if (platform !== 'x') {
      setObserve(null)
      return
    }
    call('/observe').then((res) => setObserve(res.ok ? res.data : { agents: [], gaps: ['暂时读不到，请稍后再试。'] }))
  }, [platform])

  useEffect(() => {
    let cancelled = false
    fetch('/api/interaction/daily-top?all=1')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setRoundtableDays(Array.isArray(data?.days) ? data.days : [])
      })
      .catch(() => { if (!cancelled) setRoundtableDays([]) })
    return () => { cancelled = true }
  }, [])

  const ready = Boolean(observe)
  const agents = observe?.agents?.length ? observe.agents : OBSERVED_AGENTS.map((agent) => ({ ...agent, actions: {} }))

  return (
    <XPage
      active="/x-workbench"
      title="大互动智能体"
      intro="先选平台，再看账号状态与日报；插件在本地浏览器运行，本站汇总回执。"
      meta={platformMeta.intro}
    >
      <div className={h.layout}>
        <HomeNav platform={platform} />
        <div className={h.content}>
          <section id="promo" className={u.section} aria-label="大互动智能体应用介绍">
            <div className={h.promoGrid}>
              <div className={h.promoMedia}>
                <div className={h.promoFrame}>
                  <video
                    className={h.promo}
                    controls
                    playsInline
                    preload="none"
                    poster="/resources/big-interaction-promo/poster.jpg"
                    aria-label="大互动智能体应用介绍，50 秒，有配乐，无旁白"
                  >
                    <source src="/resources/big-interaction-promo/big-interaction-agent-1080p.mp4" type="video/mp4" />
                  </video>
                </div>
                <p className={h.promoCredit}>来源于 opus5.6 代码生视频</p>
              </div>
              <div className={h.promoCopy}>
                <p className={h.promoKicker}>PROMO / 50 秒</p>
                <h2 className={h.promoTitle}>50 秒看懂大互动智能体</h2>
                <p className={h.promoLead}>把评论、点赞、关注、发帖与内容分发，装进一个会自己排班的浏览器智能体。</p>
                <p className={h.promoLead}>多平台按自己的节奏运行，状态与回执汇总到同一张工作台；重复动作交给它，判断和确认留给你。</p>
                <ul className={h.promoKeywords} aria-label="应用介绍关键词">
                  {['浏览器扩展', '自动排班', '多平台', '本地运行'].map((keyword) => <li key={keyword}>{keyword}</li>)}
                </ul>
                <CreatorLetter />
                <p className={h.promoMeta}>50 秒 · 有配乐 · 无旁白</p>
              </div>
            </div>
          </section>
          <PlatformDataBoard />
          <section id="platforms" className={u.section} aria-label="平台">
            <div className={u.sectionHead}>
        <span className={u.sectionMark} aria-hidden="true" />
        <h2 className={u.sectionTitle}>平台现场</h2>
        <p className={u.sectionQ}>选择平台，查看账号、插件与互动现场</p>
      </div>
      <PlatformPicker platform={platform} onChange={setPlatform} />
      <p className={s.cadenceNote}>回报节奏：插件约 1–2 分钟心跳，5 分钟无心跳算离线；动作成功后上报回执；X 日报约每小时汇总；账号资料与 X 粉丝/关注快照约每 24 小时更新一次。</p>
          </section>
          {platform === 'juejin' ? (
            <section className={u.section}>
              <p className={u.hint}>{platformMeta.intro}在已登录的掘金页面打开大互动插件，完成签到、沸点或草稿后，状态会出现在下方。</p>
              <MonitorSection platform="juejin" />
            </section>
          ) : null}
          {platform === 'xhs' ? (
            <section className={u.section}>
              <p className={u.hint}>小红书侧展示插件现场与任务回执。在已登录的小红书或创作服务平台页面打开统一大互动插件，完成评论推荐页、发布笔记或调整笔记可见后，状态会出现在下方。</p>
              <MonitorSection platform="xhs" />
            </section>
          ) : null}
          {platform === 'github' ? (
            <section className={u.section}>
              <p className={u.hint}>{platformMeta.intro}</p>
              <MonitorSection platform="github" />
            </section>
          ) : null}
          {platform === 'csdn' ? (
            <section className={u.section}>
              <p className={u.hint}>CSDN 侧展示插件现场与任务回执。在已登录的 CSDN 页面打开统一大互动插件，完成群发粉丝私信后，状态会出现在下方。</p>
              <MonitorSection platform="csdn" />
            </section>
          ) : null}
          {platform === 'zhihu' ? (
            <section className={u.section}>
              <p className={u.hint}>知乎侧展示插件现场与任务回执。在已登录的知乎页面打开统一大互动插件，完成点赞、评论或关注后，状态会出现在下方。</p>
              <MonitorSection platform="zhihu" />
            </section>
          ) : null}
          {platform === 'toutiao' ? (
            <section className={u.section}>
              <p className={u.hint}>今日头条侧展示插件现场与任务回执。在已登录的今日头条页面打开统一大互动插件，完成点赞、评论或关注后，状态会出现在下方。</p>
              <MonitorSection platform="toutiao" />
            </section>
          ) : null}
      {platform === 'x' ? <section id="agents" className={u.section}>
        <div className={u.sectionHead}>
          <span className={u.sectionMark} aria-hidden="true" />
          <h2 className={u.sectionTitle}>账号现场</h2>
          <p className={u.sectionQ}>X 账号的关注、粉丝与动作效果</p>
        </div>
        <p className={s.sectionNote}>资料更新：头像、昵称、简介、粉丝数、关注数约每 24 小时刷新一次。</p>
        <div className={s.agentGrid}>
              {agents.map((agent) => {
                const state = agentReportState(agent.actions, { ready })
                return (
                  <article key={agent.handle} className={`${u.card} ${s.agentCard}`}>
                    <div className={s.agentCardHead}>
                  <AgentRobotAvatar handle={agent.handle} src={agent.profile?.avatarUrl} className={s.agentRobot} />
                  <div className={s.agentIdentity}>
                    <h3 className={s.agentName}>{agent.profile?.displayName || agent.name || agent.handle}</h3>
                    <a href={`https://x.com/${agent.handle}`} target="_blank" rel="noreferrer noopener" className={s.agentHandle}>@{agent.handle}</a>
                        {agent.market ? (
                          <span className={`${s.agentMarket} ${agent.market === 'en' ? s.agentMarketEn : ''}`}>
                            {interactionMarketLabel(agent.market)}
                          </span>
                        ) : null}
                      </div>
                      <span className={`${u.chip} ${STATE_CHIP[state] || ''}`}>
                        {AGENT_REPORT_STATE_LABELS[state]}
                      </span>
                    </div>
                    {agent.profile?.bio ? <p className={s.accountBio}>{agent.profile.bio}</p> : null}
                <Audience data={agent.audience} ready={ready} />
                    {agent.persona?.role || agent.persona?.goal || agent.persona?.tone ? (
                      <dl className={s.personaBlock} aria-label="角色设定">
                        {[
                          ['role', '定位'],
                          ['goal', '目标'],
                          ['tone', '回复'],
                        ].map(([field, label]) => (
                          agent.persona[field] ? (
                            <div key={field} className={s.personaLine}>
                              <dt>{label}</dt>
                              <dd>{agent.persona[field]}</dd>
                            </div>
                          ) : null
                        ))}
                      </dl>
                    ) : null}
                    <dl className={s.metricRow} aria-label="今日操作次数">
                      {ACTION_LABELS.map(([key, label]) => (
                        <div key={key} className={s.metricCell}>
                          <dd><Metric ready={ready} value={actionCount(agent.actions, key)} /></dd>
                          <dt>{label}</dt>
                        </div>
                      ))}
                    </dl>
                    <dl className={s.outcomeRow} aria-label="动作效果">
                      {OUTCOME_LABELS.map(([key, label]) => (
                        <OutcomeCell key={key} ready={ready} label={label} metricKey={key} metric={agent.outcomes?.[key]} />
                      ))}
                    </dl>
                  </article>
                )
              })}
            </div>
            <div className={s.scopeNote}>
              <h3 className={u.subHead}>统计口径</h3>
              <p className={u.hint}>
                {observe?.footnote || agentFootnote({ reportDate: observe?.reportDate, pendingUpdate: observe === null })}
              </p>
              <p className={u.hint}>{OUTCOME_FOOTNOTE}</p>
            </div>
            {(observe?.gaps || []).map((gap) => <p key={gap} className={u.hint}>{gap}</p>)}
          </section> : null}
          {platform === 'x' ? <MonitorSection platform="x" /> : null}
          {platform === 'x' ? (
            <section id="roundtable" className={u.section}>
              <div className={u.sectionHead}>
                <span className={u.sectionMark} aria-hidden="true" />
                <h2 className={u.sectionTitle}>圆桌</h2>
                <p className={u.sectionQ}>每日互动前十上桌，切换日榜、周榜和月榜回看</p>
              </div>
              <div className={u.card}>
                {roundtableDays ? <RoundtableHall days={roundtableDays} /> : <p className={u.hint}>正在读取圆桌记录。</p>}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </XPage>
  )
}
