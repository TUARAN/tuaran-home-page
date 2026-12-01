import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

import { STATIC_PAGE_REGISTRY, listStaticPageSitemapEntries } from '../../lib/site/staticPageRegistry.mjs'
import { buildRouteSeoSnapshot, inspectRoute, routeFromPageFile } from '../../scripts/audit-route-seo.mjs'

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(target) : [target]
  })
}

test('route filenames normalize app groups without losing dynamic segments', () => {
  const root = '/repo'
  assert.equal(routeFromPageFile('/repo/app/(site)/about/page.jsx', root), '/about')
  assert.equal(routeFromPageFile('/repo/app/(site)/about/resume/page.jsx', root), '/about/resume')
  assert.equal(routeFromPageFile('/repo/app/(site)/articles/[slug]/page.jsx', root), '/articles/[slug]')
  assert.equal(routeFromPageFile('/repo/app/(site)/page.jsx', root), '/')
  assert.equal(routeFromPageFile('/repo/app/(site)/resources/books/page.mdx', root), '/resources/books')
  assert.equal(routeFromPageFile('/repo/.public-pages-build-excluded/app-admin-group/admin/seo/page.jsx', root), '/admin/seo')
})

// Admin Pages temporarily removes public routes before prebuild; this route
// inventory assertion belongs to the public build, like the other route tests.
test('SEO auditor includes Nextra MDX pages in its route inventory', { skip: process.env.ADMIN_PAGES_BUILD === '1' }, async () => {
  const snapshot = await buildRouteSeoSnapshot()
  assert.ok(snapshot.routes.some((route) => route.path === '/resources/books' && route.file.endsWith('/page.mdx')))
  assert.ok(!snapshot.issues.some((issue) => issue.id === 'registry.orphan:/resources/books'))
})

test('static registry has unique canonicals and keeps noindex routes out of sitemap', () => {
  assert.equal(new Set(STATIC_PAGE_REGISTRY.map((page) => page.path)).size, STATIC_PAGE_REGISTRY.length)
  assert.ok(STATIC_PAGE_REGISTRY.every((page) => page.indexable || !page.sitemap))
  const sitemapUrls = new Set(listStaticPageSitemapEntries().map((entry) => entry.url))
  assert.ok(sitemapUrls.has('https://2aran.com/about'))
  assert.ok(sitemapUrls.has('https://2aran.com/about/resume'))
  assert.ok(sitemapUrls.has('https://2aran.com/honors'))
  assert.ok(sitemapUrls.has('https://2aran.com/tools'))
  assert.ok(!sitemapUrls.has('https://2aran.com/downloads'))
  assert.ok(!sitemapUrls.has('https://2aran.com/account'))
  assert.ok(!sitemapUrls.has('https://2aran.com/register'))
  const register = STATIC_PAGE_REGISTRY.find((page) => page.path === '/register')
  assert.equal(register?.canonical, '/register')
  assert.equal(register?.indexable, false)
  assert.equal(register?.sitemap, false)
  assert.ok(!sitemapUrls.has('https://2aran.com/rank'))
  assert.ok(!sitemapUrls.has('https://2aran.com/x-workbench/ops'))
  const ops = STATIC_PAGE_REGISTRY.find((page) => page.path === '/x-workbench/ops')
  assert.equal(ops?.indexable, false)
  assert.equal(ops?.sitemap, false)
  assert.equal(ops?.canonical, '/x-workbench/ops')
  const honors = STATIC_PAGE_REGISTRY.find((page) => page.path === '/honors')
  assert.equal(honors?.indexable, true)
  assert.equal(honors?.sitemap, true)
  assert.equal(honors?.canonical, '/honors')
})

test('SEO registry stays on the server side and cannot enter a client route bundle', () => {
  const appRoot = path.resolve('app')
  const importers = walk(appRoot)
    .filter((file) => /\.(?:js|jsx|mjs)$/.test(file))
    .filter((file) => readFileSync(file, 'utf8').includes('staticPageRegistry'))
    .map((file) => path.relative(process.cwd(), file).replaceAll(path.sep, '/'))

  const sitemapImporter = 'app/(site)/sitemap-static/sitemap.js'
  assert.deepEqual(importers, existsSync(path.resolve(sitemapImporter)) ? [sitemapImporter] : [])
  const registrySource = readFileSync(path.resolve('lib/site/staticPageRegistry.mjs'), 'utf8')
  assert.equal(registrySource.includes("'use client'"), false)
})

test('auditor reports missing signals and policy conflicts with stable rule ids', () => {
  const file = path.resolve('app/(site)/sample/page.jsx')
  const missing = inspectRoute({
    route: '/sample',
    file,
    source: 'export const metadata = { title: "Sample" }; export default function Page() {}',
    registryEntry: { path: '/sample', canonical: '/sample', indexable: true, sitemap: true },
  })
  assert.deepEqual(missing.issues.map((entry) => entry.rule), [
    'canonical.missing',
    'og.missing',
    'jsonld.missing',
  ])

  const conflict = inspectRoute({
    route: '/private',
    file,
    source: `export const metadata = { alternates: { canonical: '/other' }, openGraph: { url: '/third' } }`,
    registryEntry: { path: '/private', canonical: '/private', indexable: false, sitemap: false },
  })
  assert.deepEqual(conflict.issues.map((entry) => entry.rule), [
    'canonical.conflict',
    'og.canonical-conflict',
    'noindex.missing',
  ])
})
