import { readFileSync, writeFileSync } from 'node:fs'
import { renderDashboard } from './lib/render-dashboard.mjs'

const source = readFileSync(new URL('site/index.html', import.meta.url), 'utf8')
writeFileSync(process.argv[2], renderDashboard(source, false))
