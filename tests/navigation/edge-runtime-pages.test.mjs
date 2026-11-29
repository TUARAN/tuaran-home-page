import assert from 'node:assert/strict'
import test from 'node:test'

import {
  auditEdgeRuntimePages,
  classifyEdgeRuntimeNeed,
  DYNAMIC_ROUTE_TRIGGERS,
} from '../../scripts/audit-edge-runtime-pages.mjs'

test('classifyEdgeRuntimeNeed accepts force-static search-param pages without edge runtime', () => {
  const source = `
export const dynamic = 'force-static'
export default function Page({ searchParams }) {
  return searchParams?.q
}
`
  assert.deepEqual(classifyEdgeRuntimeNeed(source), { requiresEdge: false, triggers: [] })
})

test('classifyEdgeRuntimeNeed requires edge when searchParams opts the route into dynamism', () => {
  const source = `
export default async function Page({ searchParams }) {
  const params = await searchParams
  return params.days
}
`
  assert.deepEqual(classifyEdgeRuntimeNeed(source), {
    requiresEdge: true,
    triggers: ['searchParams'],
  })
})

test('classifyEdgeRuntimeNeed passes when edge runtime is already declared', () => {
  const source = `
export const runtime = 'edge'
export default async function Page({ searchParams }) {
  const params = await searchParams
  return params.days
}
`
  assert.deepEqual(classifyEdgeRuntimeNeed(source), { requiresEdge: false, triggers: [] })
})

test('repository app routes declare edge runtime before Cloudflare Pages build', async () => {
  const violations = await auditEdgeRuntimePages()
  assert.equal(
    violations.length,
    0,
    violations.map((entry) => `${entry.file}: ${entry.triggers.join(', ')}`).join('\n'),
  )
})

test('edge runtime audit documents the dynamic triggers it guards', () => {
  assert.deepEqual(
    DYNAMIC_ROUTE_TRIGGERS.map((trigger) => trigger.id),
  ['searchParams', 'force-dynamic', 'request-headers', 'no-store'],
  )
})