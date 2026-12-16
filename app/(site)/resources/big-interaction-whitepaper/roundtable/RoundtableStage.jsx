import { useEffect, useRef } from 'react'
import { seatPosition } from '../../../../../lib/interaction/roundtable/history.js'
import styles from './historyTable.module.css'

function Avatar({ handle }) {
  const seed = Array.from(handle.toLowerCase()).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0)
  const hue = seed % 360
  return <span className={styles.avatar} aria-hidden="true">
    <svg viewBox="0 0 64 64">
      <rect width="64" height="64" fill={`hsl(${hue} 85% 85%)`} />
      <g transform={`rotate(${seed % 31 - 15} 32 32)`}>
        <rect x="7" y="13" width="50" height="60" rx={14 + seed % 12} fill={`hsl(${hue} 55% 39%)`} />
        <path d="M22 32v3m19-3v3" stroke="white" strokeWidth="5" strokeLinecap="round" />
        <path d={seed % 2 ? 'M26 42q6 7 12 0' : 'M28 43h8'} stroke="white" strokeWidth="3" strokeLinecap="round" fill="none" />
      </g>
    </svg>
    {/* Public X handles only. Keep the local portrait visible until the image loads. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img alt="" referrerPolicy="no-referrer" src={`https://unavatar.io/x/${encodeURIComponent(handle)}?fallback=false`}
      onError={event => { event.currentTarget.hidden = true }} />
  </span>
}

function Tabletop({ rank }) {
  const canvas = useRef(null)
  const scene = useRef(null)
  const active = useRef(rank)
  useEffect(() => {
    active.current = rank
    scene.current?.select(rank)
  }, [rank])
  useEffect(() => {
    const node = canvas.current
    if (!node.getContext('webgl2', { alpha: true, antialias: true })) return
    let cancelled = false
    import('./tableScene').then(({ mountTable }) => {
      if (!cancelled) scene.current = mountTable(node, active.current)
    }).catch(() => { node.hidden = true })
    return () => {
      cancelled = true
      scene.current?.dispose()
      scene.current = null
    }
  }, [])
  return <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
}

export default function RoundtableStage({ people, person, matches, onSelect }) {
  return <div className={styles.viewport} role="group" aria-label="十人互动圆桌">
    <div className={styles.table}>
      <Tabletop rank={person.rank} />
      <div className={styles.center} aria-hidden="true">
        <small>第 {person.rank} 席</small>
        <strong>{person.name}</strong>
        <span>{person.count} 次互动</span>
      </div>
      {Array.from({ length: 10 }, (_, index) => {
        const item = people[index]
        const style = seatPosition(index)
        if (!item) return <span key={index} className={styles.vacant} style={style}>空席</span>
        const label = `第 ${item.rank} 席 · ${item.name} @${item.handle} · ${item.count} 次互动`
        return <button key={item.handle} type="button" style={style}
          className={`${styles.seat} ${matches(item) ? '' : styles.dim}`}
          aria-pressed={person.handle === item.handle} aria-label={label} title={label}
          onClick={() => onSelect(item.handle)}>
          <Avatar handle={item.handle} />
          <small>{item.rank}</small>
          <span className={styles.name}>{item.name}</span>
        </button>
      })}
    </div>
  </div>
}
