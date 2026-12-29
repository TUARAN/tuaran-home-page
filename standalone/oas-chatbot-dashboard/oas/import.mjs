// Local operator only. No SQL or uploaded paths are accepted by the web service.
import { readFileSync } from 'node:fs'
import { openStore } from './storage.mjs'

export const tables = {
  checks: 'started,finished,source,report',
  mango_doc_checks: 'started,report',
  mango_audit: 'id,created,revision,state,route,kind,accepted_ms,delivered_ms,data',
  mango_review: 'message_id,effective,followup,avoidable,wasted',
  dashboard_visits: 'host,day,visitor,views',
}
export function restore(store, data) {
  const statements = []
  for (const [name, columns] of Object.entries(tables)) {
    const args = columns
      .split(',')
      .map(() => '?')
      .join(',')
    const insert = store.prepare('INSERT INTO ' + name + '(' + columns + ') VALUES (' + args + ')')
    for (const row of data[name]) statements.push(insert.bind(...row))
  }
  store.batch(statements)
}
if (import.meta.main) {
  process.umask(0o077)
  const db = openStore(process.argv[2])
  try {
    restore(db, JSON.parse(readFileSync(process.argv[3], 'utf8')))
    for (const name of Object.keys(tables))
      console.log(name, db.prepare('SELECT COUNT(*) AS n FROM ' + name).first('n'))
  } finally {
    db.close()
  }
}
