import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const APP_ROOT = path.resolve(process.cwd(), 'app')
const ROUTE_FILENAMES = new Set(['page.jsx', 'page.js', 'page.tsx', 'page.ts', 'route.js', 'route.ts'])

const EDGE_RUNTIME_RE = /export const runtime\s*=\s*['"]edge['"]/
const FORCE_STATIC_RE = /export const dynamic\s*=\s*['"]force-static['"]/

export const DYNAMIC_ROUTE_TRIGGERS = [
  {
    id: 'searchParams',
    summary: 'reads request searchParams (opts the route out of static generation)',
    test: (source) => /\bsearchParams\b/.test(source),
  },
  {
    id: 'force-dynamic',
    summary: 'exports force-dynamic',
    test: (source) => /export const dynamic\s*=\s*['"]force-dynamic['"]/.test(source),
  },
  {
    id: 'request-headers',
    summary: 'calls cookies() or headers() from next/headers',
    test: (source) => /\bcookies\s*\(/.test(source) || /\bheaders\s*\(/.test(source),
  },
  {
    id: 'no-store',
    summary: 'opts out of static caching with noStore()',
    test: (source) => /\bnoStore\s*\(/.test(source) || /\bunstable_noStore\b/.test(source),
  },
]

export function classifyEdgeRuntimeNeed(source) {
  if (EDGE_RUNTIME_RE.test(source)) {
    return { requiresEdge: false, triggers: [] }
  }
  if (FORCE_STATIC_RE.test(source)) {
    return { requiresEdge: false, triggers: [] }
  }
  const triggers = DYNAMIC_ROUTE_TRIGGERS.filter((trigger) => trigger.test(source)).map((t) => t.id)
  return { requiresEdge: triggers.length > 0, triggers }
}

async function listRouteFiles(directory, files = []) {
  const entries = await readdir(directory, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      await listRouteFiles(fullPath, files)
      continue
    }
    if (ROUTE_FILENAMES.has(entry.name)) files.push(fullPath)
  }
  return files
}

export async function auditEdgeRuntimePages({ root = APP_ROOT } = {}) {
  const files = await listRouteFiles(root)
  const violations = []

  for (const filePath of files) {
    const source = await readFile(filePath, 'utf8')
    const { requiresEdge, triggers } = classifyEdgeRuntimeNeed(source)
    if (!requiresEdge) continue
    violations.push({
      file: path.relative(process.cwd(), filePath),
      triggers,
    })
  }

  return violations
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (isMain) {
  const violations = await auditEdgeRuntimePages()
  if (!violations.length) {
    console.log('[edge-runtime-pages] dynamic App Router segments declare runtime = edge (or force-static).')
    process.exit(0)
  }

  console.error('[edge-runtime-pages] Cloudflare Pages requires Edge Runtime on non-static routes:')
  for (const violation of violations) {
    console.error(`  ${violation.file}: missing export const runtime = 'edge' (${violation.triggers.join(', ')})`)
  }
  console.error('Add runtime = edge, or move query handling into a client component to stay static.')
  process.exit(1)
}