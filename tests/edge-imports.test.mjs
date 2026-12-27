import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { auditEdgeImports } from '../scripts/audit-edge-imports.mjs'

const edge = "export const runtime = 'edge'; "
function scan(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), 'edge-imports-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const [name, source] of Object.entries(files)) {
    const file = path.join(root, name)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, source)
  }
  return auditEdgeImports(root)
}

test('别名、目录入口、再导出、循环和依赖链行号', t => {
  const result = scan(t, {
    'jsconfig.json': JSON.stringify({compilerOptions:{baseUrl:'.',paths:{'@/*':['*']}}}),
    'app/page.jsx': edge + "import '@/lib/x'; export default () => <div/>",
    'lib/x/index.js': "export * from '../y'",
    'lib/y.js': "export { x } from './x'\nimport fs from 'node:fs/promises'",
  })
  assert.equal(result.modules, 3)
  assert.deepEqual(result.findings, [{
    chain: ['app/page.jsx', 'lib/x/index.js', 'lib/y.js', 'node:fs/promises'], line: 2, reason: 'Node 内置依赖',
  }])
})

test('静态、动态、CommonJS、原生模块和无法推断的引用', t => {
  const { findings, warnings } = scan(t, {
    'app/api/route.js': edge + "import 'child_process'; import('node:fs'); require('better-sqlite3'); import(x); import './missing'",
    'middleware.js': "import 'node:net'",
  })
  assert.deepEqual(findings.map(f => f.chain.at(-1)).sort(), ['better-sqlite3', 'child_process', 'node:fs', 'node:net'])
  assert.deepEqual(warnings.map(f => f.chain.at(-1)), ['<动态路径>', './missing'])
})

test('注释、文本、类型、同名局部函数、非 Edge 页面与 Next 兼容模块不误报', t => {
  const result = scan(t, {
    'app/page.tsx': edge + `
      // import 'node:fs'
      import type { Stats } from 'node:fs'
      import { Buffer } from 'node:buffer'
      const s = "require('fs')"
      function run(require) { require('fs') }
    `,
    'app/local/page.js': "import 'fs'",
    'app/other/page.js': "export const runtime='nodejs'; import 'sharp'",
  })
  assert.equal(result.entries, 1)
  assert.deepEqual(result.findings, [])
  assert.deepEqual(result.warnings, [])
})

test('页面跟踪上层布局，API 不隐式引入布局，继承的运行时可覆盖', t => {
  const result = scan(t, {
    'app/layout.jsx': edge + "import 'path'",
    'app/page.jsx': "import './tool'",
    'app/tool.js': "require('os')",
    'app/local/page.jsx': "export const runtime='nodejs'; import 'node:fs'",
    'app/api/route.js': edge,
  })
  assert.equal(result.entries, 2)
  assert.ok(result.findings.some(f => f.chain.join('/') === 'app/page.jsx/app/layout.jsx/path'))
  assert.ok(result.findings.some(f => f.chain.at(-1) === 'os'))
  assert.equal(result.findings.length, 2)
})

test('按 Edge 构建配置替换内容注册表，并继续检查替换目标', t => {
  const result = scan(t, {
    'jsconfig.json': '{"compilerOptions":{"baseUrl":"."}}',
    'app/page.js': edge + "import 'lib/content/contentPipeline'",
    'lib/content/contentPipeline.js': "import 'fs'",
    'lib/content/contentPipelineRuntime.js': "import './runtime'",
    'lib/content/runtime.js': "import 'node:process'",
  })
  assert.deepEqual(result.findings.map(f => f.chain.at(-1)), ['node:process'])
})

test('语法错误不能静默通过', t => {
  const result = scan(t, { 'app/page.jsx': edge + 'const =' })
  assert.match(result.findings[0].reason, /解析失败/)
})
