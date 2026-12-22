#!/usr/bin/env node

const fs = require('fs')
const path = require('path')
const { formatMiB, printWorkerSizeReport, writeWorkerSizeReport } = require('./worker-size.cjs')
const {
  REPOSITORY_RAW_LIMIT_BYTES,
  evaluateWorkerSize,
  loadWorkerSizeBaseline,
} = require('./worker-size-policy.cjs')

const root = path.resolve(__dirname, '..')
const workerRoot = path.join(root, '.vercel', 'output', 'static', '_worker.js')
const buildLogPath = path.join(workerRoot, 'nop-build-log.json')

const REQUIRED_EDGE_ROUTES = [
  '/admin/logs',
  '/admin/personal/protal-resources',
  '/admin/planning',
  '/admin/settings',
  '/admin/site-health',
  '/api/admin/deepseek-tasks/local-sync',
  '/api/admin/planning',
  '/api/admin/planning/import',
  '/api/cron/rss-updates',
  '/api/me',
  '/api/nav-config',
  '/api/notifications',
  '/api/private-records',
  '/api/bookmark-navigation',
  '/api/site-settings',
]

const REQUIRED_PRERENDERED_ROUTES = [
  '/admin',
  '/admin/books/memory',
]

const ALLOWED_DYNAMIC_ADMIN_PAGES = new Set([
  '/admin/article-distribution',
  '/admin/articles/[id]/edit',
  '/admin/content-weekly',
  '/admin/logs',
  '/admin/personal/protal-resources',
  '/admin/planning',
  '/admin/settings',
  '/admin/site-health',
  '/admin/soft-sticker',
  '/admin/stock-analysis/[slug]',
  '/admin/users',
])

// These endpoints appear in Admin UI documentation, but the browser does not
// request them. Keep explicit exceptions narrow so new missing APIs fail.
const NON_RUNTIME_API_REFERENCES = new Set([
  // The distribution job panel copies a claim prompt containing this public
  // agent endpoint; the external agent calls it, never the Admin browser.
  '/api/distribution/agent/jobs',
  // Copied claim prompt also mentions the public-site skill download URL.
  '/api/resources/aran-distributor-skill',
  '/api/site-status/monitor',
  '/api/subscribe',
])

// BloggerEyeConsole talks directly to the loopback-only companion service
// configured in that page. These paths are runtime requests, but they are not
// routes that belong in the deployed Admin Worker.
const EXTERNAL_SERVICE_API_REFERENCES = new Set([
  '/api/health',
  '/api/ip',
  '/api/visit',
  '/api/91http/extract',
  '/api/91http/extract-visit',
])

function isAllowedRoute(route) {
  return route === '/middleware'
    || route.startsWith('/admin')
    || route.startsWith('/api/admin')
    || route.startsWith('/api/auth')
    || ['/api/cron/rss-updates', '/api/me', '/api/nav-config', '/api/notifications', '/api/private-records', '/api/bookmark-navigation', '/api/site-settings'].includes(route)
}

function collectClientApiReferences(directory, references = new Set()) {
  if (!fs.existsSync(directory)) return references
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filePath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      collectClientApiReferences(filePath, references)
      continue
    }
    if (!entry.name.endsWith('.js')) continue
    const source = fs.readFileSync(filePath, 'utf8')
    for (const match of source.matchAll(/\/api\/[A-Za-z0-9_./\[\]-]+/g)) {
      references.add(match[0].replace(/\/$/, ''))
    }
  }
  return references
}

if (!fs.existsSync(buildLogPath)) {
  throw new Error(`Admin Pages build log not found: ${buildLogPath}`)
}

const buildLog = JSON.parse(fs.readFileSync(buildLogPath, 'utf8'))
const routes = (buildLog.buildFiles?.functions?.edge || [])
  .map((entry) => entry.route?.path)
  .filter(Boolean)
const prerenderedRoutes = new Set(
  (buildLog.buildFiles?.functions?.prerendered || []).flatMap((entry) => {
    const routePath = entry.route?.path
    const overrides = entry.route?.overrides || []
    if (!routePath) return overrides
    return [routePath.replace(/\.(?:html|rsc)$/, ''), ...overrides]
  }),
)

const missingRoutes = REQUIRED_EDGE_ROUTES.filter((route) => !routes.includes(route))
if (missingRoutes.length) {
  throw new Error(`Admin Pages build is missing required runtime routes: ${missingRoutes.join(', ')}`)
}

const missingPrerenderedRoutes = REQUIRED_PRERENDERED_ROUTES.filter((route) => !prerenderedRoutes.has(route))
if (missingPrerenderedRoutes.length) {
  throw new Error(`Admin Pages build is missing required prerendered routes: ${missingPrerenderedRoutes.join(', ')}`)
}

const unexpectedDynamicAdminPages = routes.filter(
  (route) => route.startsWith('/admin') && !ALLOWED_DYNAMIC_ADMIN_PAGES.has(route),
)
if (unexpectedDynamicAdminPages.length) {
  throw new Error(`Admin pages unexpectedly entered the Worker: ${unexpectedDynamicAdminPages.join(', ')}`)
}

const unexpectedRoutes = routes.filter((route) => !isAllowedRoute(route))
if (unexpectedRoutes.length) {
  throw new Error(`Admin Pages build unexpectedly contains public routes: ${unexpectedRoutes.join(', ')}`)
}

const clientApiReferences = collectClientApiReferences(
  path.join(root, '.vercel', 'output', 'static', '_next', 'static'),
)
const missingClientApis = [...clientApiReferences].filter(
  (apiPath) => !NON_RUNTIME_API_REFERENCES.has(apiPath)
    && !EXTERNAL_SERVICE_API_REFERENCES.has(apiPath)
    && !routes.includes(apiPath),
)
if (missingClientApis.length) {
  throw new Error(`Admin client references API routes missing from the build: ${missingClientApis.join(', ')}`)
}

const measurement = printWorkerSizeReport({
  label: 'admin',
  workerRoot,
  hardLimitBytes: REPOSITORY_RAW_LIMIT_BYTES,
})
const evaluation = evaluateWorkerSize({
  measurement,
  baseline: loadWorkerSizeBaseline(root, 'admin'),
})
writeWorkerSizeReport({ label: 'admin', workerRoot, measurement, evaluation })

for (const warning of evaluation.warnings) console.warn(`[worker-size] warning: ${warning}`)
if (evaluation.errors.length) {
  throw new Error(`Admin Worker size policy failed:\n- ${evaluation.errors.join('\n- ')}`)
}

console.log(
  `[verify-admin-pages-build] ${routes.length} Edge routes; ${prerenderedRoutes.size} prerendered route aliases; ${clientApiReferences.size} client API references checked; raw budget headroom ${formatMiB(REPOSITORY_RAW_LIMIT_BYTES - measurement.rawBytes)}`,
)
