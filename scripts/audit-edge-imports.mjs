import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { createRequire, isBuiltin } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const { parse } = require('next/dist/compiled/babel/parser')
const traverse = require('next/dist/compiled/babel/traverse').default
const { SUPPORTED_NATIVE_MODULES } = require('next/dist/build/webpack/plugins/middleware-plugin')
const extensions = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx']
const isFile = file => statSync(file, { throwIfNoEntry: false })?.isFile()
function resolveFile(base) {
  return [base, ...extensions.map(ext => base + ext), ...extensions.map(ext => path.join(base, 'index' + ext))].find(isFile)
}

function inspect(file) {
  const ast = parse(readFileSync(file, 'utf8'), {
    sourceType: 'unambiguous', plugins: ['jsx', 'typescript'], createImportExpressions: true,
  })
  const imports = []
  let runtime
  const add = (node, source) => {
    if (node.importKind === 'type' || node.exportKind === 'type') return
    if (node.specifiers?.length && node.specifiers.every(s => s.importKind === 'type' || s.exportKind === 'type')) return
    const name = source?.type === 'StringLiteral' ? source.value
      : source?.type === 'TemplateLiteral' && !source.expressions.length ? source.quasis[0].value.cooked : null
    imports.push({ name, line: node.loc.start.line })
  }
  traverse(ast, {
    ImportDeclaration({ node }) { add(node, node.source) },
    ExportAllDeclaration({ node }) { add(node, node.source) },
    ExportNamedDeclaration({ node }) {
      if (node.source) add(node, node.source)
      for (const decl of node.declaration?.declarations || []) {
        if (decl.id.name === 'runtime') runtime = decl.init?.value
      }
    },
    ImportExpression({ node }) { add(node, node.source) },
    CallExpression(p) {
      const { node } = p
      if (node.callee.type === 'Import') add(node, node.arguments[0])
      if (node.callee.name === 'require' && !p.scope.getBinding('require')) add(node, node.arguments[0])
    },
  })
  return { runtime, imports }
}

// Report one example path per offending import site. Dependencies of external
// packages and arbitrary webpack loaders are not traversed. A clean audit
// cannot replace an Edge build or runtime test.
export function auditEdgeImports(root = process.cwd()) {
  root = path.resolve(root)
  const app = path.join(root, 'app')
  const configFile = path.join(root, 'jsconfig.json')
  const config = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')).compilerOptions || {} : {}
  const base = path.resolve(root, config.baseUrl || '.')
  const relative = file => path.relative(root, file).split(path.sep).join('/')
  const cache = new Map()
  const findings = []
  const warnings = []
  const entries = []
  function read(file) {
    if (!cache.has(file)) {
      try { cache.set(file, inspect(file)) }
      catch (e) {
        findings.push({ chain: [relative(file)], reason: '解析失败 · ' + e.message })
        cache.set(file, { imports: [] })
      }
    }
    return cache.get(file)
  }
  function discover(dir, inherited, layouts) {
    const layout = resolveFile(path.join(dir, 'layout'))
    const runtime = layout ? read(layout).runtime ?? inherited : inherited
    const parents = layout ? [...layouts, layout] : layouts
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      if (item.name.startsWith('_') || item.name.startsWith('.')) continue
      const file = path.join(dir, item.name)
      if (item.isDirectory()) discover(file, runtime, parents)
      if (item.isFile() && /^(page|route)\.[jt]sx?$/.test(item.name) && (read(file).runtime ?? runtime) === 'edge') {
        entries.push([file, ...(item.name.startsWith('page.') ? parents : [])])
      }
    }
  }
  discover(app, null, [])
  const middleware = resolveFile(path.join(root, 'middleware'))
  if (middleware && read(middleware).runtime !== 'nodejs') entries.push([middleware])

  function resolveImport(file, name) {
    // Match the Edge NormalModuleReplacementPlugin in next.config.
    if (/(?:^|\/)contentPipeline(?:\.js)?$/.test(name)) return resolveFile(path.join(root, 'lib/content/contentPipelineRuntime'))
    if (name.startsWith('.')) return resolveFile(path.resolve(path.dirname(file), name))
    for (const [pattern, targets] of Object.entries(config.paths || {})) {
      const [prefix, suffix] = pattern.split('*')
      if (suffix === undefined ? name !== prefix : !name.startsWith(prefix) || !name.endsWith(suffix)) continue
      const middle = name.slice(prefix.length, name.length - (suffix?.length || 0))
      for (const target of targets) {
        const resolved = resolveFile(path.resolve(base, target.replace('*', middle)))
        if (resolved) return resolved
      }
      return null
    }
    return (config.baseUrl && resolveFile(path.join(base, name))) || false
  }

  const seen = new Set()
  const queue = entries.flatMap(([entry, ...layouts]) => [[entry], ...layouts.map(layout => [entry, layout])])
  for (const chain of queue) {
    const file = chain.at(-1)
    if (seen.has(file)) continue
    seen.add(file)
    for (const { name, line } of read(file).imports) {
      const issue = reason => ({ chain: [...chain.map(relative), name || '<动态路径>'], line, reason })
      if (!name) { warnings.push(issue('动态路径需复核')); continue }
      if (isBuiltin(name) || name.startsWith('node:')) {
        if (!SUPPORTED_NATIVE_MODULES.includes(name.replace(/^node:/, ''))) findings.push(issue('Node 内置依赖'))
        continue
      }
      if (/^(better-sqlite3|sqlite3|sharp)(\/|$)/.test(name) || name.endsWith('.node')) {
        findings.push(issue('原生依赖'))
        continue
      }
      if (name.includes('?') || /\.(css|scss|svg|json|md|png|jpg|webp)$/.test(name)) continue
      if (/^\.\/tableScene(\.js)?$/.test(name) && relative(file).includes('big-interaction-whitepaper/roundtable/')) continue
      const next = resolveImport(file, name)
      if (next === false) continue
      if (!next) { warnings.push(issue('未解析的本地引用')); continue }
      if (extensions.includes(path.extname(next)) && !relative(next).startsWith('../')) queue.push([...chain, next])
    }
  }
  return { entries: entries.length, modules: seen.size, findings, warnings }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = auditEdgeImports()
  console.log(JSON.stringify(report, null, 2))
  if (report.findings.length) process.exitCode = 1
}
