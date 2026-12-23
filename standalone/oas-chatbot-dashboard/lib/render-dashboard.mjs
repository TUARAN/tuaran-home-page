import { readFileSync } from 'node:fs'
import { insertEvaluation } from './evaluation.mjs'

export function renderDashboard(source, privateView) {
  const marker = '<!-- iterations -->'
  if (!source.includes(marker)) throw Error('Missing site iteration log mount')
  const log = readFileSync(new URL('./iterations.html', import.meta.url), 'utf8')
  return insertEvaluation(source, privateView).replace(marker, () => log)
}
