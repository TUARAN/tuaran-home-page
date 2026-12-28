import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, existsSync, writeFileSync, lstatSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { offlinePage } from './search.mjs'

const hash = data => createHash('sha256').update(data).digest('hex')
const json = data => JSON.stringify(data) + '\n'
const text = value => typeof value === 'string' ? value : ''

export function exportPublic(entries, output, images = new Map()) {
  mkdirSync(output, { recursive: true })
  const files = {}, rows = [], missing = [], seen = new Set()
  let reused = 0
  function write(name, data) {
    const file = path.join(output, name)
    files[name] = hash(data)
    if (existsSync(file) && !lstatSync(file).isSymbolicLink() && hash(readFileSync(file)) === files[name]) {
      reused++
      return
    }
    const tmp = file + '.' + randomUUID()
    writeFileSync(tmp, data, { flag: 'wx' })
    renameSync(tmp, file)
  }
  for (const entry of entries) {
    if (entry.status !== 'published' || entry.audience !== 'public' || entry.encrypted || entry.private) continue
    const key = text(entry.contentKey)
    assert.ok(key && !seen.has(key), '重复或缺失的内容键')
    seen.add(key)
    const row = {
      key, title: text(entry.title), path: key.replaceAll(':', '/'),
      summary: text(entry.summary), body: text(entry.body), date: text(entry.date),
    }
    if (text(entry.cover)) {
      const bytes = images.get(entry.cover)
      if (bytes) {
        row.cover = hash(bytes) + '.image'
        write(row.cover, bytes)
      } else missing.push(key)
    }
    rows.push(row)
    write(hash(key) + '.json', json(row))
  }
  write('index.html', offlinePage(rows))
  const manifest = { version: 1, count: rows.length, missing, files }
  const tmp = path.join(output, randomUUID())
  writeFileSync(tmp, json(manifest), { flag: 'wx' })
  renameSync(tmp, path.join(output, 'manifest.json'))
  return { count: rows.length, missing, reused }
}

export function verify(output) {
  const manifest = JSON.parse(readFileSync(path.join(output, 'manifest.json')))
  assert.equal(manifest.version, 1)
  const rows = []
  for (const [name, digest] of Object.entries(manifest.files)) {
    assert.match(name, /^(index\.html|[a-f0-9]{64}\.(json|image))$/)
    const file = path.join(output, name)
    assert.ok(lstatSync(file).isFile())
    const data = readFileSync(file)
    assert.equal(hash(data), digest, name)
    if (name.endsWith('.json')) {
      const row = JSON.parse(data)
      assert.equal(hash(row.key) + '.json', name)
      if (row.cover) assert.ok(Object.hasOwn(manifest.files, row.cover))
      rows.push(row)
    }
  }
  assert.equal(rows.length, manifest.count)
  assert.equal(hash(offlinePage(rows)), manifest.files['index.html'])
  return rows.length
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , mode, out] = process.argv
  assert.ok(out && ['export', 'verify'].includes(mode), '用法：node scripts/offline/archive.mjs export|verify 输出目录')
  if (mode === 'export') {
    const catalog = JSON.parse(readFileSync('public/data/content-catalog.json'))
    const images = new Map()
    const entries = catalog.entries.filter(e => !e.audience || e.audience === 'public').map(e => {
      const row = { ...e, audience: 'public', status: e.status || 'published' }
      if (e.type === 'article' && /^[a-z0-9_-]+$/i.test(e.slug)) {
        const file = 'public/data/article-archive/' + e.slug + '.json'
        if (existsSync(file)) {
          const post = JSON.parse(readFileSync(file))
          if (post.slug === e.slug && Array.isArray(post.content)) {
            row.body = post.content.map(block => text(block) || text(block?.text) || text(block?.label)).filter(Boolean).join('\n\n')
            row.cover = text(post.cover)
            if (/^\/[\w/-]+\.(png|webp|jpe?g)$/i.test(row.cover) && existsSync('public' + row.cover)) {
              images.set(row.cover, readFileSync('public' + row.cover))
            }
          }
        }
      }
      return row
    })
    console.log(exportPublic(entries, out, images))
  }
  console.log('已验证记录数', verify(out))
}
