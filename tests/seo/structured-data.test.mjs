import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { serializeJsonLd } from '../../lib/site/jsonLd.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const siteDir = path.join(root, 'app', '(site)')
// Admin Pages 构建会先移除公开路由，公开页面源码检查只在公开站构建中执行。
const publicRoutesExcluded = process.env.ADMIN_PAGES_BUILD === '1'

async function listSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = await Promise.all(entries.map(async (entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return listSourceFiles(full)
    return /\.(jsx?|mdx)$/.test(entry.name) ? [full] : []
  }))
  return files.flat()
}

test('serializeJsonLd escapes characters that can break out of an inline script', () => {
  const data = {
    '@type': 'Article',
    headline: '</script><script>alert(1)</script> & <!-- x -->',
    description: `行分隔\u2028段分隔\u2029结束`,
  }
  const html = serializeJsonLd(data)

  assert.doesNotMatch(html, /[<>&\u2028\u2029]/)
  assert.match(html, /\\u003c\/script\\u003e/)
  assert.deepEqual(JSON.parse(html), data)
})

test('serializeJsonLd returns an empty string for values JSON cannot represent', () => {
  assert.equal(serializeJsonLd(undefined), '')
})

test('public pages emit JSON-LD as plain escaped script tags, not next/script', { skip: publicRoutesExcluded }, async () => {
  const offenders = []
  for (const file of await listSourceFiles(siteDir)) {
    const source = await readFile(file, 'utf8')
    if (!source.includes('ld+json')) continue
    const rel = path.relative(root, file)

    // next/script 的 beforeInteractive 会把内容放进 self.__next_s 队列，初始 HTML 里没有标准标签。
    if (/<Script\b[^>]*application\/ld\+json/.test(source)) offenders.push(`${rel}: next/script`)

    // 直接输出时必须转义，避免正文里的 </script> 截断脚本。
    if (/__html:\s*JSON\.stringify\([^)]*\)\s*\}\}/.test(source)) offenders.push(`${rel}: unescaped`)
  }
  assert.deepEqual(offenders, [])
})

test('home page declares its canonical URL and a semantic H1', { skip: publicRoutesExcluded }, async () => {
  const source = await readFile(path.join(siteDir, 'page.jsx'), 'utf8')

  assert.match(source, /export const metadata = \{\s*alternates: \{ canonical: '\/' \}/)
  assert.match(source, /<h1\b/)
})
