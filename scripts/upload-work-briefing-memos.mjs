import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { MEMO_INDEX_KEY, memoCategory, memoPreviewKey, memoSourceKey } from '../lib/admin/workBriefingMemos.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const inputFlag = process.argv.indexOf('--input')
const input = inputFlag >= 0 ? path.resolve(process.argv[inputFlag + 1]) : path.join(os.homedir(), 'Downloads', '进度备忘-版本存档20250409')
const output = path.join(os.tmpdir(), 'work-briefing-memos')
const prepareOnly = process.argv.includes('--prepare-only')

await mkdir(output, { recursive: true })
execFileSync('python3', [path.join(root, 'scripts/parse-work-briefing-memos.py'), '--input', input, '--output', output], { stdio: 'inherit' })

const manifest = JSON.parse(await readFile(path.join(output, 'manifest.json'), 'utf8'))
const items = manifest.map(({ sourceName, ...item }) => ({ ...item, category: memoCategory(item.title) }))
items.sort((left, right) => left.sortKey.localeCompare(right.sortKey) || left.title.localeCompare(right.title, 'zh'))
await writeFile(path.join(output, 'index.json'), JSON.stringify({ version: 1, items }))

const counts = new Map()
for (const item of items) counts.set(item.category, (counts.get(item.category) || 0) + 1)
console.log(`prepared ${items.length}`)
for (const [category, count] of counts) console.log(`${category} ${count}`)

if (prepareOnly) process.exit(0)

const wrangler = path.join(root, 'node_modules/wrangler/bin/wrangler.js')
function put(key, file, contentType) {
  execFileSync(process.execPath, [
    wrangler, 'r2', 'object', 'put', `tuaran-private-documents/${key}`,
    '--file', file,
    '--remote',
    '--content-type', contentType,
    '--cache-control', 'private, no-store',
  ], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
}

for (const [index, item] of items.entries()) {
  const source = path.join(input, item.fileName)
  put(memoSourceKey(item.id), source, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  put(memoPreviewKey(item.id), path.join(output, `${item.id}.json`), 'application/json')
  if ((index + 1) % 10 === 0) console.log(`uploaded ${index + 1}/${items.length}`)
}
put(MEMO_INDEX_KEY, path.join(output, 'index.json'), 'application/json')
console.log(`uploaded ${items.length} memos to private R2`)
