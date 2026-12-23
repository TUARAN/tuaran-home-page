import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { bundle } from '../package-assets.mjs'

test('CLI packages the full private dashboard through a symlinked project path', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'oas-bundle-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const alias = join(dir, 'alias')
  symlinkSync(new URL('../', import.meta.url), alias, 'dir')
  const output = join(dir, 'assets.mjs')
  execFileSync(process.execPath, [join(alias, 'package-assets.mjs'), output])
  const { privateAssets } = await import(pathToFileURL(output))
  assert.match(privateAssets.get('/details')[1], /退出登录/)
  assert.deepEqual([...privateAssets], bundle())
})
