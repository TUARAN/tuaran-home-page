import styles from './whitepaper.module.css'

const CHINESE = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '二十一', '二十二']

export function chapterLabel(number) {
  return `CHAPTER ${String(number).padStart(2, '0')} / 第${CHINESE[number] || number}章`
}

export function ChapterSection({ id, number, appendix, title, summary, note, children }) {
  const eyebrow = appendix ? `附录 ${appendix}` : chapterLabel(number)
  return (
    <section id={id} className={styles.section}>
      <header className={styles.chapterHeader}>
        <p className={styles.sectionIndex}>{eyebrow}{note ? ` · ${note}` : ''}</p>
        <h2>{title}</h2>
        {summary ? <p className={styles.chapterSummary}>{summary}</p> : null}
      </header>
      {children}
    </section>
  )
}

export function ChapterGroup({ id, heading }) {
  return (
    <div id={id} className={styles.chapterGroup}>
      <span>{heading}</span>
    </div>
  )
}
