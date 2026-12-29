import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'

// Only the prepared statement operations used by the existing dashboard handlers.
export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE;')
  db.exec(readFileSync(new URL('../monitor/schema.sql', import.meta.url), 'utf8'))
  const prepare = (sql, args = []) => ({
    bind: (...values) => prepare(sql, values),
    all: () => ({ results: db.prepare(sql).all(...args) }),
    first: (name) => {
      const row = db.prepare(sql).get(...args)
      return (name ? row?.[name] : row) ?? null
    },
  })
  return {
    prepare,
    batch(statements) {
      db.exec('BEGIN')
      try {
        const rows = statements.map((statement) => statement.all())
        db.exec('COMMIT')
        return rows
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close: () => db.close(),
  }
}
