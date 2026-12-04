import { BookShell, BookCover, BookSpread, PaperPage } from './ResearchBook'
import BookNavigation from './BookNavigation'
import styles from './ResearchBook.module.css'

/** 后台书籍式手册的阅读外壳。新手册只放在 app/(admin)/admin/books/，体例见 docs/specs/admin-books.md。 */
export default function AdminBook({ title, slogan, description, line, groups, children }) {
  return <BookShell>
    <BookCover title={slogan || title} subtitle={description} edition="站长手册 · 第一版" spine={title} line={line || ''} />
    <BookSpread>
      <BookNavigation title={title} groups={groups} />
      <div className={styles.chapters}>{children}</div>
    </BookSpread>
  </BookShell>
}

export function AdminBookChapter({ id, chapter, title, description, children, actions, running = '站长手册' }) {
  return <section id={id} className={styles.bookChapter}>
    <PaperPage title={title} summary={description} running={running} chapter={chapter} folio={false}>
      {actions ? <div className="mb-4">{actions}</div> : null}
      {children}
    </PaperPage>
  </section>
}
