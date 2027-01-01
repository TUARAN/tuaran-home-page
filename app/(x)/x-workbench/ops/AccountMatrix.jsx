'use client'

import { useState } from 'react'

import { ACCOUNT_MATRIX, ACCOUNT_PROJECTS } from '../../../../lib/interaction/accountMatrix.js'
import { WORKBENCH_PLATFORMS, workbenchPlatform } from '../../../../lib/x/workbench/platforms.mjs'
import u from '../ui.module.css'
import s from '../ops.module.css'

function ProfileCopy({ row }) {
  const [notice, setNotice] = useState('')
  async function copy(label, value) {
    try {
      await navigator.clipboard.writeText(value)
      setNotice(label + '已复制')
    } catch {
      setNotice('请选中文字手动复制')
    }
  }

  return (
    <article className={`${u.card} ${s.matrixProfile}`}>
      <header className={u.toolbar}>
        <span className={`${u.chip} ${u.chipAccent}`}>{workbenchPlatform(row.platform).label}</span>
        <h3>{row.name}</h3>
        {row.keepName && <span className={u.chip}>保留原名</span>}
      </header>
      <div className={u.note}><bdi>@{row.handle}</bdi> · {row.focus}</div>
      <p lang={row.market === 'en' ? 'en' : undefined}>{row.bio}</p>
      <div className={u.toolbar}>
        <button type="button" className={`${u.btn} ${u.sm}`} onClick={() => copy('昵称', row.name)}>复制昵称</button>
        <button type="button" className={`${u.btn} ${u.sm}`} onClick={() => copy('简介', row.bio)}>复制简介</button>
        <button type="button" className={`${u.btn} ${u.sm}`} onClick={() => copy('链接', ACCOUNT_PROJECTS[row.project].href)}>复制产品链接</button>
        <span className={u.note} role="status">{notice}</span>
      </div>
    </article>
  )
}

export default function AccountMatrix() {
  const [platform, setPlatform] = useState('')
  const rows = ACCOUNT_MATRIX.filter(row => !platform || row.platform === platform)
  return (
    <div className={s.opsStack}>
      <div className={u.toolbar} aria-label="筛选账号平台" role="group">
        {[{ id: '', label: '全部平台' }, ...WORKBENCH_PLATFORMS].map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={platform === id} onClick={() => setPlatform(id)}
            className={`${u.btn} ${u.sm} ${platform === id ? u.on : ''}`}>{label}</button>
        ))}
        <span className={u.note} aria-live="polite">{rows.length} 个账号</span>
      </div>
      {Object.entries(ACCOUNT_PROJECTS).map(([id, project]) => {
        const group = rows.filter(row => row.project === id)
        if (!group.length) return null
        return (
          <section key={id} aria-labelledby={`matrix-${id}`}>
            <div className={u.sectionHead}>
              <span className={u.sectionMark} aria-hidden="true" />
              <h2 id={`matrix-${id}`} className={u.subHead}>{project.label} · {group.length}</h2>
              <a className={u.link} href={project.href} target="_blank" rel="noopener noreferrer">{project.href} ↗</a>
            </div>
            <div className={s.matrixGrid}>
              {group.map(row => <ProfileCopy key={row.platform + ':' + row.handle} row={row} />)}
            </div>
          </section>
        )
      })}
    </div>
  )
}
