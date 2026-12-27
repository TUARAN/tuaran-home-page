import assert from 'node:assert/strict'
import { access, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { ADMIN_LEGACY_REDIRECTS } from '../../lib/admin/adminRoutes.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const adminRoot = path.join(root, 'app/(admin)/admin')
const booksRoot = path.join(adminRoot, 'books')

async function walkJsx(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...await walkJsx(full))
    else if (entry.name.endsWith('.jsx') || entry.name.endsWith('.js')) files.push(full)
  }
  return files
}

test('handbook pages live under admin/books and old directories are gone', async () => {
  for (const rel of [
    'books/page.jsx',
    'books/research-methods/page.jsx',
    'books/branch-rules/page.jsx',
    'books/design/page.jsx',
    'books/security-standards/page.jsx',
    'books/architecture/page.jsx',
    'books/memory/page.jsx',
  ]) {
    await access(path.join(adminRoot, rel))
  }

  for (const rel of [
    'research-methods/page.jsx',
    'research-style/page.jsx',
    'branch-rules/page.jsx',
    'design/page.jsx',
    'cloudflare-personal-site-map/page.jsx',
    'context-memory/page.jsx',
    'books/annual-review/page.jsx',
  ]) {
    await assert.rejects(access(path.join(adminRoot, rel)))
  }
})

test('old handbook URLs redirect to /admin/books and keep query params in the map', () => {
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/research-methods'], '/admin/books/research-methods')
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/research-style'], '/admin/books/research-methods?method=styles')
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/branch-rules'], '/admin/books/branch-rules')
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/design'], '/admin/books/design')
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/cloudflare-personal-site-map'], '/admin/books/architecture')
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/context-memory'], '/admin/books/memory')
})

test('AdminBook pages stay inside the books directory', async () => {
  const files = await walkJsx(adminRoot)
  const offenders = []
  for (const file of files) {
    const source = await readFile(file, 'utf8')
    if (!source.includes("from '../../../components/AdminBook'") && !source.includes("from '../../components/AdminBook'")) continue
    const rel = path.relative(adminRoot, file)
    if (!rel.startsWith(`books${path.sep}`)) offenders.push(rel)
  }
  assert.deepEqual(offenders, [])
})

test('AGENTS.md and the spec name the handbook directory as the only reading entry', async () => {
  const agents = await readFile(path.join(root, 'AGENTS.md'), 'utf8')
  const spec = await readFile(path.join(root, 'docs/specs/admin-books.md'), 'utf8')
  assert.match(agents, /## 后台手册（强制遵守）/)
  assert.match(agents, /app\/\(admin\)\/admin\/books\/<手册名>\//)
  assert.match(spec, /新手册不得在 `app\/\(admin\)\/admin\/` 其他目录新建书籍页/)
  assert.match(spec, /ADMIN_LEGACY_REDIRECTS/)
  assert.match(spec, /## 手册体例/)
  assert.match(agents, /各手册共用同一套体例/)
  const navigation = await readFile(path.join(root, 'app/(admin)/components/BookNavigation.jsx'), 'utf8')
  assert.match(navigation, /BOOK_CONVENTION/)
  const hub = await readFile(path.join(booksRoot, 'page.jsx'), 'utf8')
  assert.match(hub, /getWorkspaceHubProps\('\/admin\/books'\)/)
})

test('annual review opens inline on the public changelog', async () => {
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/books/annual-review'], '/changelog')
  const page = await readFile(path.join(root, 'app/(site)/changelog/page.jsx'), 'utf8')
  assert.match(page, /annual-review-2026\.md\?raw/)
  assert.match(page, /<details[^>]*>[\s\S]*智能体年终述职[\s\S]*renderMarkdown\(review[\s\S]*<\/details>/)
})
