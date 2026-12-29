import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { labAssets } from './lab/build.mjs'
import { inventory } from './lib/mango-inventory.mjs'
import { renderDashboard } from './lib/render-dashboard.mjs'

const files = [
  'index.html',
  'app.js',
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
  assets.push(['/lib/audit-postback.js', ['text/javascript',
    readFileSync(new URL('./lib/audit-postback.js', import.meta.url), 'utf8')]])
  assets.push(['/lib/answer-diagnostics.js', ['text/javascript',
    readFileSync(new URL('./lib/answer-diagnostics.js', import.meta.url), 'utf8')]])
  assets.push(['/mango-inventory.md', ['text/markdown', inventory]])
  const file = process.env.OAS_CARD_PREVIEW
  const entries = file ? JSON.parse(readFileSync(file,'utf8')).map(row=>[row.name,row.image]) : []
  if(file){
    const folder=join(dirname(file),'corpus1401')
    const manifest=join(folder,'approved.json')
    if(existsSync(manifest))for(const item of JSON.parse(readFileSync(manifest,'utf8'))){
      if(!/^(P)?[0-9]+$/.test(item.id))continue
      const thumb=join(folder,'previews',item.id+'.jpg')
      if(existsSync(thumb))entries.push([item.name,'data:image/jpeg;base64,'+readFileSync(thumb).toString('base64')])
    }
  }
  for(const key of ['shows','benefits','creative']){
    const image=readFileSync(new URL('./bridge/covers/'+key+'.jpg',import.meta.url))
    entries.push([key,'data:image/jpeg;base64,'+image.toString('base64')])
  }
  assets.push(['/card-images.json',['application/json',JSON.stringify(Object.fromEntries(entries))]])
  return [...assets, ...labAssets()]
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  writeFileSync(process.argv[2], 'export const privateAssets = new Map(' + JSON.stringify(bundle()) + ')\n')
}
