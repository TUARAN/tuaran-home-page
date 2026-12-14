import styles from './HomeFilm.module.css'

// 每条路线从左到右连续贯通，底线、光点和悬停高亮共用同一条路径。
const tracks = [
  'M0 32H1000',
  'M0 32H40c24 0 24-18 48-18h108c24 0 24 18 48 18h139c22 0 22-15 44-15h29c20 0 20-11 40-11h56c20 0 20 11 40 11h19c22 0 22 15 44 15h77c24 0 24-19 48-19h95c24 0 24 19 48 19H1000',
  'M0 32h128c22 0 22 18 44 18h23c19 0 19 9 38 9h42c19 0 19-9 38-9c22 0 22-18 44-18h120c25 0 25 20 50 20h117c25 0 25-20 50-20h132c20 0 20 15 40 15h65c20 0 20-15 40-15H1000',
]

// 圆头短线用屏幕像素描边，横向拉伸图形时节点仍是圆的。
const nodes = 'M40 32h.01M104 14h.01M128 32h.01M195 50h.01M244 32h.01M275 59h.01M357 32h.01M427 17h.01M477 32h.01M517 6h.01M560 52h.01M611 17h.01M655 32h.01M694 32h.01M780 13h.01M826 32h.01M875 13h.01M898 47h.01M923 32h.01M971 32h.01'

export default function HomeBranchTrace() {
  return (
    <div className={styles.branch} aria-hidden="true">
      <svg className={styles.tracks} viewBox="0 0 1000 64" preserveAspectRatio="none" fill="none" strokeLinecap="round">
        <g className={styles.rails}>
          {tracks.map((d) => <path key={d} d={d} />)}
          <path d="M195 50H313M456 17H592" />
        </g>
        <path d={nodes} stroke="currentColor" strokeWidth="6" />
        <path d={nodes} className={styles.nodes} strokeWidth="3.6" />
        <path d={nodes} className={styles.litNodes} strokeWidth="3.6" />
        <g className={styles.flow}>
          {tracks.map((d) => (
            <g key={d} className={styles.signal}>
              <path d={d} strokeWidth="11" opacity=".17" />
              <path d={d} strokeWidth="4.5" />
            </g>
          ))}
        </g>
        <g className={styles.sweep}>
          {tracks.map((d) => <path key={d} d={d} pathLength="1" />)}
        </g>
      </svg>
      <svg className={styles.planet} viewBox="0 0 64 64" fill="none" stroke="currentColor">
        <circle cx="32" cy="32" r="19" strokeDasharray="1 4" />
        <g className={styles.ring}>
          <ellipse cx="32" cy="32" rx="29" ry="8" />
          <ellipse className={styles.satellite} cx="32" cy="32" rx="29" ry="8" pathLength="1" />
        </g>
        <circle cx="32" cy="32" r="7" fill="var(--orbit-accent)" stroke="none" />
        <circle className={styles.arrival} cx="32" cy="32" r="7" />
      </svg>
    </div>
  )
}
