import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { bundle } from '../package-assets.mjs'

test('public and private evaluation sections have different disclosure levels', t => {
  const dir = mkdtempSync(join(tmpdir(), 'oas-eval-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const home = join(dir, 'index.html')
  execFileSync(process.execPath, [fileURLToPath(new URL('../render-overview.mjs',import.meta.url)),home])
  const html = readFileSync(home,'utf8')
  assert.match(html,/id="eval-samples"/)
  assert.equal((html.match(/class="eval-line"/g)||[]).length,12)
  assert.doesNotMatch(html,/验证方法|判定指标|TLS|1\.0\.10|\/api\/history|执行回执|12 轮实测依据/)
  const details = new Map(bundle()).get('/details')[1]
  assert.equal((details.match(/<b>验证方法/g)||[]).length,12)
  assert.equal((details.match(/<b>判定指标/g)||[]).length,12)
  assert.match(details,/12 轮实测依据/)
})
