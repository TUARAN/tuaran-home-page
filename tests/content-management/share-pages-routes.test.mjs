import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { shareRoutes } from '../../scripts/share-pages-routes.cjs'

test('shared route code preserves values and gives nested functions independent arrays', async t => {
  const root = mkdtempSync(join(tmpdir(), 'pages-routes-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, '__next-on-pages-dist__', 'functions')
  mkdirSync(join(dir, 'api'), { recursive: true })
  writeFileSync(join(root, 'package.json'), '{"type":"module"}')
  const fixture = 'export default {staticRoutes:[{page:"/测试",regex:"^/abc$",routeKeys:{}}],dynamicRoutes:[]}'
  const files = ['first.func.js', 'api/second.func.js'].map(name => join(dir, name))
  for (const file of files) writeFileSync(file, fixture)
  const local = 'const page="/";export default {staticRoutes:[{page:page}]}'
  for (const name of ['local', 'other']) writeFileSync(join(dir, name + '.func.js'), local)
  assert.equal(shareRoutes(root), 2)
  assert.equal(shareRoutes(root), 0)
  assert.equal(readFileSync(join(dir, 'local.func.js'), 'utf8'), local)
  const [a, b] = await Promise.all(files.map(async file => (await import(pathToFileURL(file))).default))
  assert.deepEqual(a, { staticRoutes: [{ page: '/测试', regex: '^/abc$', routeKeys: {} }], dynamicRoutes: [] })
  assert.deepEqual(a, b)
  a.staticRoutes[0].routeKeys.changed = true
  assert.deepEqual(b.staticRoutes[0].routeKeys, {})
})
