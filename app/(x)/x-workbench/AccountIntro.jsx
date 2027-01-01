import { ACCOUNT_PROJECTS } from '../../../lib/interaction/accountMatrix.js'
import u from './ui.module.css'
import s from './board.module.css'

// 站内文案与平台采集的头像、关注数分开。改文案不回写采集快照。
export default function AccountIntro({ identity, profile }) {
  if (!identity) return profile?.bio ? <p className={s.accountBio}>{profile.bio}</p> : null
  const project = ACCOUNT_PROJECTS[identity.project]
  const platformName = profile?.displayName?.trim()
  return (
    <div className={s.accountIntro}>
      <div className={s.accountFocus}>
        <span>{identity.focus}</span>
        {platformName && platformName !== identity.name && <span>平台昵称 · {platformName}</span>}
      </div>
      <p className={s.accountBio} lang={identity.market === 'en' ? 'en' : undefined}>{identity.bio}</p>
      <a className={u.link} href={project.href} target="_blank"
        rel={identity.project === 'recharge' ? 'sponsored noopener noreferrer' : 'noopener noreferrer'}>
        {project.label} · {project.action} <span aria-hidden="true">↗</span>
      </a>
    </div>
  )
}
