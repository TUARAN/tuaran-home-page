import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { renderDashboard } from './lib/render-dashboard.mjs'

const files = [
  'index.html',
  'app.js',
  'monitor.js',
  'data.js',
  'styles.css',
  'monitor.css',
  'vendor/echarts.min.js',
]
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' }
function readAsset(file) {
  const source = readFileSync(new URL('public/' + file, import.meta.url), 'utf8')
  return file === 'index.html' ? renderDashboard(source, true) : source
}

export function bundle() {
  return files.map((file) => [
    file === 'index.html' ? '/details' : '/' + file,
    [types[file.split('.').pop()], readAsset(file)],
  ])
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  writeFileSync(process.argv[2], 'export const privateAssets = new Map(' + JSON.stringify(bundle()) + ')\n')
}
