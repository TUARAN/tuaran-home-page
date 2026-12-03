import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const adminBuildSource = await readFile(
  new URL('../../scripts/build-admin-pages.cjs', import.meta.url),
  'utf8'
)
const [middlewareSource, adminGateSource, adminVerifierSource, publicVerifierSource] = await Promise.all([
  readFile(new URL('../../middleware.js', import.meta.url), 'utf8'),
  readFile(new URL('../../app/(admin)/components/AdminPageGate.jsx', import.meta.url), 'utf8'),
  readFile(new URL('../../scripts/verify-admin-pages-build.cjs', import.meta.url), 'utf8'),
  readFile(new URL('../../scripts/verify-public-pages-build.cjs', import.meta.url), 'utf8'),
])

const [sessionProviderSource, siteLayoutSource, adminLayoutSource] = await Promise.all([
  readFile(new URL('../../app/(site)/components/SessionProvider.jsx', import.meta.url), 'utf8'),
  readFile(new URL('../../app/(site)/layout.jsx', import.meta.url), 'utf8'),
  readFile(new URL('../../app/(admin)/layout.jsx', import.meta.url), 'utf8'),
])

test('admin build keeps only APIs used at runtime by the admin client', () => {
  assert.match(adminBuildSource, /KEPT_API_DIRECTORY_ENTRIES/)
  assert.match(adminBuildSource, /\['cron', new Set\(\['rss-updates'\]\)\]/)
  assert.match(adminBuildSource, /\['notifications', new Set\(\['route\.js'\]\)\]/)
  assert.match(adminBuildSource, /for \(const \[directory, keptEntries\] of KEPT_API_DIRECTORY_ENTRIES\)/)
  assert.match(adminBuildSource, /'bookmark-navigation'/)
  assert.match(adminVerifierSource, /REQUIRED_EDGE_ROUTES[\s\S]*['"]\/api\/cron\/rss-updates['"]/)
})

test('points session refresh stays in the public site bundle', () => {
  assert.match(sessionProviderSource, /pointsEndpoint = null/)
  assert.match(sessionProviderSource, /if \(!pointsEndpoint\) return/)
  assert.match(siteLayoutSource, /<SessionProvider pointsEndpoint="\/api\/points\/me">/)
  assert.doesNotMatch(adminLayoutSource, /pointsEndpoint/)
})

test('admin page authorization runs in middleware for HTML and direct RSC requests', () => {
  assert.match(middlewareSource, /getUserFromRequest\(request\)/)
  assert.match(middlewareSource, /isOwnerUser\(user\)/)
  assert.match(middlewareSource, /pathname === '\/admin\.rsc'/)
  assert.match(middlewareSource, /NextResponse\.redirect\(adminLoginUrl\(request\), 307\)/)
  assert.match(middlewareSource, /host !== CANONICAL_HOST && host !== ADMIN_HOST && isAdminPageRequest\(pathname\)/)
  assert.doesNotMatch(adminGateSource, /import .*next\/headers|getOwnerPageState\(/)
})

test('build verification keeps both Workers below repository safety budgets', () => {
  assert.match(adminVerifierSource, /REPOSITORY_RAW_LIMIT_BYTES/)
  assert.match(adminVerifierSource, /evaluateWorkerSize/)
  assert.match(adminVerifierSource, /unexpectedly entered the Worker/)
  assert.match(publicVerifierSource, /REPOSITORY_RAW_LIMIT_BYTES/)
  assert.match(publicVerifierSource, /evaluateWorkerSize/)
  assert.match(publicVerifierSource, /unexpectedly contains Admin routes/)
})

test('prebuild runs edge runtime audit before next build', async () => {
  const packageJson = JSON.parse(
    await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
  )
  assert.match(packageJson.scripts.prebuild, /audit-edge-runtime-pages\.mjs/)
})

test('archived world cup page stays prerendered so it does not enter the public Worker', async () => {
  const source = await readFile(
    new URL('../../app/(site)/archives/agent-world-cup/page.jsx', import.meta.url),
    'utf8',
  )
  assert.match(source, /export const dynamic = 'force-static'/)
  assert.doesNotMatch(source, /runtime = 'edge'/)
  assert.doesNotMatch(source, /force-dynamic/)
})

test('admin build verification follows the merged long compass entry point', () => {
  assert.match(adminVerifierSource, /ALLOWED_DYNAMIC_ADMIN_PAGES[\s\S]*['"]\/admin\/soft-sticker['"]/)
  assert.match(adminVerifierSource, /ALLOWED_DYNAMIC_ADMIN_PAGES[\s\S]*['"]\/admin\/logs['"]/)
  assert.match(adminVerifierSource, /REQUIRED_EDGE_ROUTES[\s\S]*['"]\/admin\/logs['"]/)
  assert.doesNotMatch(adminVerifierSource, /REQUIRED_PRERENDERED_ROUTES[\s\S]*['"]\/admin\/long-compass['"]/)
  assert.match(adminVerifierSource, /REQUIRED_PRERENDERED_ROUTES[\s\S]*['"]\/admin\/books\/memory['"]/)
  assert.doesNotMatch(adminVerifierSource, /REQUIRED_PRERENDERED_ROUTES[\s\S]*['"]\/admin\/context-memory['"]/)
})

test('search-param admin pages run on the Edge worker and stay covered by build verification', async () => {
  const [settingsPage, siteHealthPage, usersPage, contentWeeklyPage] = await Promise.all([
    readFile(new URL('../../app/(admin)/admin/settings/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(admin)/admin/site-health/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(admin)/admin/users/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(admin)/admin/content-weekly/page.jsx', import.meta.url), 'utf8'),
  ])

  for (const [route, source] of [
    ['/admin/settings', settingsPage],
    ['/admin/site-health', siteHealthPage],
  ]) {
    assert.match(source, /export const runtime = 'edge'/)
    assert.match(adminVerifierSource, new RegExp(`REQUIRED_EDGE_ROUTES[\\s\\S]*['"]${route}['"]`))
    assert.match(adminVerifierSource, new RegExp(`ALLOWED_DYNAMIC_ADMIN_PAGES[\\s\\S]*['"]${route}['"]`))
  }

  for (const [route, source] of [
    ['/admin/users', usersPage],
    ['/admin/content-weekly', contentWeeklyPage],
  ]) {
    assert.match(source, /export const runtime = 'edge'/)
    assert.match(adminVerifierSource, new RegExp(`ALLOWED_DYNAMIC_ADMIN_PAGES[\\s\\S]*['"]${route}['"]`))
  }
})

test('admin build verification excludes loopback companion APIs from Worker routes', () => {
  assert.match(adminVerifierSource, /EXTERNAL_SERVICE_API_REFERENCES/)
  for (const route of ['/api/health', '/api/ip', '/api/visit', '/api/91http/extract', '/api/91http/extract-visit']) {
    assert.match(adminVerifierSource, new RegExp(`['"]${route}['"]`))
  }
  assert.match(adminVerifierSource, /!EXTERNAL_SERVICE_API_REFERENCES\.has\(apiPath\)/)
})

test('admin build verification permits documented public scheduler APIs', () => {
  assert.match(adminVerifierSource, /NON_RUNTIME_API_REFERENCES/)
  assert.match(adminVerifierSource, /['"]\/api\/site-status\/monitor['"]/)
  assert.match(adminVerifierSource, /!NON_RUNTIME_API_REFERENCES\.has\(apiPath\)/)
})
