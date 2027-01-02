import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

import { RESOURCE_BOOKS, RESOURCE_BOOK_HREFS } from '../lib/content/resourceBooks.mjs'
import { LIBRARY_BOOKS, LIBRARY_COUNTS, LIBRARY_COLLECTION_COVER, LIBRARY_GREEN_COVER, LIBRARY_YELLOW_COVER } from '../lib/content/libraryCatalog.mjs'
import { PUBLISHED_WORKS } from '../lib/site/publishedWorks.js'

test('书架目录的每本书都有唯一且可打开的站内页面', () => {
  assert.equal(RESOURCE_BOOKS.length, RESOURCE_BOOK_HREFS.size)
  for (const book of RESOURCE_BOOKS) {
    const routePath = book.sourcePath || book.href
    assert.match(routePath, /^\/(resources|tools)\//)
    if (book.href.startsWith('http')) assert.equal(book.href, 'https://x.2aran.com/docs')
    const route = join(process.cwd(), 'app/(site)', routePath.slice(1))
    assert.ok(
      ['page.jsx', 'page.js', 'page.mdx'].some((file) => existsSync(join(route, file))),
      `${book.href} 缺少页面`,
    )
    assert.ok(book.title && book.kind && book.description, `${book.href} 缺少书籍信息`)
  }
})

test('馆藏把站长作品和外部作者作品明确分开', () => {
  assert.equal(LIBRARY_COUNTS.self + LIBRARY_COUNTS.external, LIBRARY_BOOKS.length)
  assert.deepEqual(LIBRARY_COUNTS, { self: 5, external: 6 })
  assert.equal(LIBRARY_BOOKS.find(book => book.href === '/resources/the-crowd')?.ownership, 'external')
  const selfCategories = new Set(LIBRARY_BOOKS.filter((book) => book.ownership === 'self').map((book) => book.category))
  assert.deepEqual(selfCategories, new Set(['出版社图书', '电子小册', '其他原创资源']))

  for (const book of LIBRARY_BOOKS) {
    assert.ok(book.credit && book.creditLabel, `${book.href} 缺少作者或来源`)
    if (book.ownership === 'external') {
      assert.equal(book.category, '外部资源书', book.href)
      assert.notEqual(book.credit, '涂阿燃 TUARAN', book.href)
    }
  }
  assert.equal(LIBRARY_BOOKS.find((book) => book.href === '/resources/cz-memoirs')?.credit, '赵长鹏')
  assert.equal(LIBRARY_BOOKS.find((book) => book.href === '/resources/ethereum-whitepaper')?.ownership, 'external')
})

test('馆藏同时收录出版作品和在线书，封面路径可用', () => {
  const all = [...PUBLISHED_WORKS, ...RESOURCE_BOOKS]
  assert.equal(all.length, new Set(all.map((book) => book.href)).size)
  assert.ok(PUBLISHED_WORKS.length > 0)
  assert.ok(RESOURCE_BOOKS.length > 0)
  assert.ok(existsSync(join(process.cwd(), 'public', LIBRARY_COLLECTION_COVER.slice(1))), '东尼典藏统一封面不存在')
  assert.ok(existsSync(join(process.cwd(), 'public', LIBRARY_YELLOW_COVER.slice(1))), '黄皮书封面不存在')
  assert.ok(existsSync(join(process.cwd(), 'public', LIBRARY_GREEN_COVER.slice(1))), '绿皮书封面不存在')
  const toneCover = { yellow: LIBRARY_YELLOW_COVER, green: LIBRARY_GREEN_COVER }
  for (const book of LIBRARY_BOOKS) {
    const cover = book.cover || toneCover[book.coverTone] || LIBRARY_COLLECTION_COVER
    assert.ok(existsSync(join(process.cwd(), 'public', cover.slice(1))), `${book.href} 封面不存在`)
  }
  const yellowBooks = LIBRARY_BOOKS.filter((book) => book.coverTone === 'yellow').map((book) => book.title)
  assert.deepEqual(yellowBooks, [])
  assert.equal(LIBRARY_BOOKS.some((book) => book.href === '/tools/syncblog-publisher/docs'), false, '已存档的插件黄皮书不进馆藏')
  assert.equal(LIBRARY_BOOKS.find((book) => book.href === '/resources/big-interaction-whitepaper')?.title, '大互动理论')
  assert.equal(LIBRARY_BOOKS.find((book) => book.href === '/resources/big-interaction-whitepaper')?.cover, undefined, '宣传海报不能冒充封面')
})

test('黄皮书和绿皮书正文页使用对应纸色', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  assert.match(read('app/(site)/resources/x-reply-clipboard-extension/docs/page.jsx'), /LegacyDocsRedirect/)
  assert.match(read('app/(site)/tools/syncblog-publisher/docs/page.jsx'), /ManualPaper tone="yellow"/)
  assert.match(read('app/(x)/x-workbench/XPage.jsx'), /tone = 'green'[\s\S]*<ManualPaper tone=\{tone\}>/)
  const legacyCalendar = read('app/(site)/resources/big-interaction-whitepaper/calendar/page.jsx')
  assert.ok(legacyCalendar.includes('redirect(`/roundtable'))
  for (const path of ['app/(site)/resources/big-interaction-whitepaper/page.jsx', 'app/(site)/resources/big-interaction-whitepaper/roundtable/page.jsx']) {
    assert.match(read(path), /<XPage/)
    assert.doesNotMatch(read(path), /tone="yellow"/)
  }
  const paper = read('app/(site)/components/book-reader/manualPaper.module.css')
  assert.match(paper, /\.yellow \{[^}]*--manual-sheet: #faf6ee;[^}]*--manual-cloth: #a67c2d;/)
  assert.match(paper, /\.green \{[^}]*--manual-sheet: #ffffff;[^}]*--manual-cloth: #2563eb;/)
  assert.match(read('app/(site)/resources/books/bookShelf.module.css'), /coverSeries/)
  const shelf = read('app/(site)/resources/books/BookShelf.jsx')
  assert.match(shelf, /tone \? null : <span className=\{styles\.collectionBadge\}>东尼典藏<\/span>/)
  assert.match(shelf, /tone === 'yellow' \? '黄皮书' : tone === 'green' \? '绿皮书'/)
})
