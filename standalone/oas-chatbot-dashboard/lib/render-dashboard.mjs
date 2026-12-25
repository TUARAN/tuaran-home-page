import { readFileSync } from 'node:fs'
import { renderDemo } from './demo.mjs'
import { insertEvaluation } from './evaluation.mjs'

export function renderDashboard(source, privateView) {
  const marker = '<!-- iterations -->'
  if (!source.includes(marker)) throw Error('Missing site iteration log mount')
  const log = readFileSync(new URL('./iterations.html', import.meta.url), 'utf8')
  const demo = '<!-- openclaw-demo -->'
  if (!source.includes(demo)) throw Error('Missing OpenClaw demo mount')
  return insertEvaluation(source.replace(demo, () => renderDemo(privateView)), privateView).replace(marker, () => log)
}
