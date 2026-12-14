import styles from './HomeFilm.module.css'

// 刊头示意图：横向时间轴，分叉和合并均连接到 main 的提交节点。
const branches = [
  { color: '#3b82f6', path: 'M16 48H344', nodes: [[16,48],[56,48],[136,48],[216,48],[296,48],[344,48]] },
  { color: '#a855f7', path: 'M56 48C68 48 68 16 80 16H112C124 16 124 48 136 48', nodes: [[80,16],[112,16]] },
  { color: '#16a34a', path: 'M136 48C148 48 148 80 160 80H192C204 80 204 48 216 48', nodes: [[160,80],[192,80]] },
  { color: '#d97706', path: 'M216 48C228 48 228 16 240 16H272C284 16 284 48 296 48', nodes: [[240,16],[272,16]] },
]

export default function HomeBranchTrace() {
  return (
    <div className={styles.branch} aria-hidden="true">
      <svg className={styles.commitGraph} viewBox="0 0 360 96" fill="none">
        <g className={styles.commitHistory}>
          {branches.map(({ color, path }) => (
            <path key={color} d={path} stroke={color} strokeWidth="2.5" strokeLinecap="round" />
          ))}
          {branches.map(({ color, nodes }) => nodes.map(([x, y]) => (
            <circle key={`${color}-${x}`} cx={x} cy={y} r="4"
              fill="var(--site-panel-strong)" stroke={color} strokeWidth="2.5" />
          )))}
          {[136, 216, 296].map((x) => (
            <circle key={x} cx={x} cy="48" r="1.5" fill="#3b82f6" />
          ))}
        </g>
      </svg>
    </div>
  )
}
