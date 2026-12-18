import BookToc from '../../components/book-reader/BookToc'
import { BOOK_GROUPS } from '../../../../lib/interaction/interactionBook.mjs'
import styles from './whitepaper.module.css'

export default function ChapterNav() {
  return <BookToc title="章节目录" caption="方法 · 实践 · 内容生产线 · 复盘" className={styles.chapterNav} groups={BOOK_GROUPS} />
}
