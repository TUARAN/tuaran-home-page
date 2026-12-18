'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { poolPersonaCatalog } from '../../../lib/x/workbench/poolPersonaDefaults.js'
import { PERSONA_LIMITS } from '../../../lib/x/workbench/workbenchCore.js'
import { call, message, post } from './api'
import u from './ui.module.css'
import s from './ops.module.css'

const CATALOG = poolPersonaCatalog()
const FIELD_LABELS = Object.freeze([['role', '定位'], ['goal', '目标'], ['tone', '回复']])

export default function PersonaRolesTab({ accounts, onAccounts }) {
  const bound = useMemo(() => new Set((accounts || []).map((row) => String(row.handle).toLowerCase())), [accounts])
  const [active, setActive] = useState(CATALOG[0]?.handle || '')
  const [draft, setDraft] = useState({ role: '', goal: '', tone: '' })
  const [memory, setMemory] = useState([])
  const [source, setSource] = useState('default')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)

  const agent = CATALOG.find((row) => row.handle === active) || CATALOG[0]

  const loadProfile = useCallback(async (handle) => {
    if (!handle) return
    const entry = CATALOG.find((row) => row.handle === handle) || CATALOG[0]
    const key = handle.toLowerCase()
    setLoading(true)
    setNote('')
    if (!bound.has(key)) {
      setDraft({ ...entry.defaults })
      setMemory([])
      setSource('default')
      setLoading(false)
      setNote('该账号尚未绑定，请先绑定后再保存到站点。以下显示既定角色参考。')
      return
    }
    const res = await call(`/profile?handle=${encodeURIComponent(handle)}`)
    if (!res.ok) {
      setDraft({ ...entry.defaults })
      setMemory([])
      setSource('default')
      setNote(message(res.data) || '暂时读不到已保存设定，先展示既定角色。')
      setLoading(false)
      return
    }
    const stored = res.data.persona || {}
    setMemory(Array.isArray(res.data.memory) ? res.data.memory : [])
    const merged = { role: '', goal: '', tone: '' }
    let nextSource = 'default'
    for (const [field] of FIELD_LABELS) {
      const fromSite = String(stored[field] || '').trim()
      if (fromSite) {
        merged[field] = fromSite
        nextSource = 'site'
      } else {
        merged[field] = entry.defaults[field] || ''
      }
    }
    setDraft(merged)
    setSource(nextSource)
    setLoading(false)
  }, [bound])

  useEffect(() => {
    loadProfile(active)
  }, [active, loadProfile, accounts])

  async function save(event) {
    event.preventDefault()
    if (!bound.has(active.toLowerCase())) return setNote('请先绑定该账号。')
    const res = await post('/profile', { handle: active, persona: draft, memory }, 'PUT')
    if (!res.ok) return setNote(message(res.data))
    setSource('site')
    setNote('已保存到站点。插件下次同步会拉到最新人格（不含记忆以外的密钥）。')
    await onAccounts?.()
  }

  return (
    <section className={s.opsStack}>
      {note && <p role="status" className={s.opsStatus}>{note}</p>}
      <section className={u.card}>
        <div className={u.cardHead}>
          <h2>六路智能体角色</h2>
          <span>仅站长可改；公开首页读取站点已保存内容</span>
        </div>
        <p className={u.note}>空字段在首页仍显示既定角色参考。已写入的人格不会被代码默认值覆盖。</p>
        <div className={s.accountChips}>
          {CATALOG.map((row) => (
            <button
              key={row.handle}
              type="button"
              className={`${s.accountChip} ${active === row.handle ? s.accountChipOn : ''} ${s.accountPick}`}
              aria-pressed={active === row.handle}
              onClick={() => setActive(row.handle)}
            >
              {row.name} · @{row.handle}
            </button>
          ))}
        </div>
      </section>

      {agent && (
        <section className={u.card}>
          <div className={u.cardHead}>
            <h2>{agent.name}</h2>
            <span>@{agent.handle}{source === 'site' ? ' · 已同步站点' : ' · 参考既定角色'}</span>
          </div>
          {loading ? <p className={u.hint}>读取中</p> : (
            <form className={s.personaForm} onSubmit={save}>
              {FIELD_LABELS.map(([field, label]) => (
                <label key={field} className={s.personaField}>
                  <span>{label}</span>
                  <textarea
                    className={u.input}
                    value={draft[field] || ''}
                    maxLength={PERSONA_LIMITS[field]}
                    rows={field === 'tone' ? 2 : 3}
                    onChange={(e) => setDraft((prev) => ({ ...prev, [field]: e.target.value }))}
                  />
                </label>
              ))}
              <button type="submit" className={`${u.btn} ${u.primary}`} disabled={!bound.has(agent.handle.toLowerCase())}>
                保存到站点
              </button>
            </form>
          )}
        </section>
      )}
    </section>
  )
}