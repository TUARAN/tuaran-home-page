// Run only on a private --no-schema export created by the operator with Wrangler.
import { readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tables } from './import.mjs'

const db = new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('../monitor/schema.sql', import.meta.url), 'utf8'))
db.exec('BEGIN;\n' + readFileSync(process.argv[2], 'utf8') + '\nCOMMIT;')
const data = {}
for (const [name, columns] of Object.entries(tables)) {
  const rows = db.prepare('SELECT ' + columns + ' FROM ' + name).all()
  data[name] = rows.map((row) => Object.values(row))
  console.log(name, rows.length)
}
writeFileSync(process.argv[3], JSON.stringify(data), { mode: 0o600, flag: 'wx' })
db.close()
