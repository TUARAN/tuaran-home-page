import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveAdminTrail, getAdminWorkspace } from '../../lib/admin/adminRoutes.js'
test('business routes and payments sit under content operations workspace', () => {
  for (const [path, label] of [['/admin/business/status', '业务现状'], ['/admin/business/strategy', '经营研判'], ['/admin/pay', '支付与交付']]) {
    const trail = resolveAdminTrail(path)
    assert.deepEqual(trail.map(x => x.label), ['内容运营', label])
  }
  assert.equal(getAdminWorkspace('/admin/business'), null)
  assert.ok(getAdminWorkspace('/admin/operations').activePaths.includes('/admin/business'))
  assert.ok(getAdminWorkspace('/admin/operations').activePaths.includes('/admin/pay'))
})
