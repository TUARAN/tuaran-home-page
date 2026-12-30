import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { inventory } from './lib/mango-inventory.mjs'
import { renderDashboard } from './lib/render-dashboard.mjs'

const files = [
  'index.html',
  'app.js',
  'doc-checks.js',
  'doc-clock.js',
  'card-preview.js',
  'card-preview.css',
  'mango-auto-test.js',
  'message-audit.html',
  'message-audit.css',
  'message-audit.js',
  'intent-flow.js',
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
  const assets = files.map((file) => [
    file === 'index.html' ? '/details' : file === 'message-audit.html' ? '/message-audit' : '/' + file,
    [types[file.split('.').pop()], readAsset(file)],
  ])
  // Keep the overview behind the session check even if static hosting falls back to assets.
  const site = file => readFileSync(new URL('site/' + file, import.meta.url), 'utf8')
  assets.push(['/', ['text/html', renderDashboard(site('index.html'), false)]])
  // Build the shared view without the private corpus, audit UI or trial scripts.
  const shared = readFileSync(new URL('public/index.html', import.meta.url), 'utf8')
    .replace('<a href="#mango-requirements">文档同步与迭代开发</a>', '<a href="#mango-inventory">语料与接口</a>')
    .replace(/<section class="content-width" id="mango-auto-test"[\s\S]*?<\/section>/, '')
    .replace(/<a (?:class="chip" )?href="(?:\/message-audit|#mango-(?:auto-test|requirements|versions|architecture|harness)|#retest-\d+|#meeting-\d+)">[^<]*<\/a>/g, '')
    .replace(/<script type="module" src="\/(?:mango-auto-test|doc-checks)\.js"><\/script>/g, '')
    .replace('<link rel="stylesheet" href="/card-preview.css" />', '')
    .replace('联调工作台</strong>', '联调工作台 · 只读</strong>')
  const readerDetails = renderDashboard(shared, false)
    .replace(/<a href="\/details#[^"]+">登录查看[^<]*<\/a>/g, '')
    .replace('<a href="/overview">', '<a href="/login?next=/message-audit">管理登录</a><a href="/overview">')
  const readerOverview = assets.find(([path]) => path === '/')[1][1]
    .replace('查看联调详情 ↗', '查看联调详情（只读）↗')
    .replaceAll('登录查看', '查看')
  assets.push(['/reader-details', ['text/html', readerDetails]], ['/reader-overview', ['text/html', readerOverview]])
  for (const file of ['overview.css', 'overview.js', 'panel.js'])
    assets.push(['/' + file, [types[file.split('.').pop()], site(file)]])
  assets.push(['/lib/audit-postback.js', ['text/javascript',
    readFileSync(new URL('./lib/audit-postback.js', import.meta.url), 'utf8')]])
  assets.push(['/lib/answer-diagnostics.js', ['text/javascript',
    readFileSync(new URL('./lib/answer-diagnostics.js', import.meta.url), 'utf8')]])
  assets.push(['/mango-inventory.md', ['text/markdown', inventory]])
  const file = process.env.OAS_CARD_PREVIEW
  const entries = file ? JSON.parse(readFileSync(file,'utf8')).map(row=>[row.name,row.image]) : []
  if (file) {
    const variants = join(dirname(file), 'card-variants.json')
    if (existsSync(variants)) {
      entries.length = 0
      for (const [key, image] of Object.entries(JSON.parse(readFileSync(variants, 'utf8')))) {
        if (!/^(?:[BP][1-9]\d{0,2}-[1-5]|U[AB]-(?:[1-9]|10))$/.test(key) || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image)) throw Error('Invalid cover preview')
        assets.push(['/card-images/' + key + '.json', ['application/json', JSON.stringify({ [key]: image })]])
      }
    }
  }
  assets.push(['/card-images.json',['application/json',JSON.stringify(Object.fromEntries(entries))]])
  return assets
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  writeFileSync(process.argv[2], 'export const privateAssets = new Map(' + JSON.stringify(bundle()) + ')\n')
}
