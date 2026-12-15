import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveAdminTrail, getAdminWorkspace } from '../../lib/admin/adminRoutes.js'
test('business routes and payments share one workspace with correct active child', () => {
  for (const [path, label] of [['/admin/business/status', '业务现状'], ['/admin/business/strategy', '经营研判'], ['/admin/pay', '支付与交付']]) {
    const trail = resolveAdminTrail(path)
    assert.deepEqual(trail.map(x => x.label), ['经营中心', label])
  }
  assert.equal(getAdminWorkspace('/admin/business').icon, 'business')
  assert.ok(!getAdminWorkspace('/admin/operations').activePaths.includes('/admin/pay'))
})
