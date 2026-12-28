const fs = require('node:fs')
const path = require('node:path')
const { parse } = require('next/dist/compiled/acorn')

// next-on-pages emits the same static route array in each Edge entry point.
// Only move literal data. A factory preserves the original per-entry identity.
function literal(node) {
  if (node.type === 'Literal') return typeof node.value === 'string'
  return node.type === 'ObjectExpression' && node.properties.every(p =>
    p.type === 'Property' && p.kind === 'init' && !p.computed && !p.shorthand && literal(p.value))
}

function findRoutes(node) {
  if (!node || typeof node !== 'object') return
  if (node.type === 'Property' && !node.computed && node.key.name === 'staticRoutes' &&
      node.value.type === 'ArrayExpression' && node.value.elements.length &&
      node.value.elements.every(entry => entry?.type === 'ObjectExpression' && literal(entry))) {
    return node.value
  }
  for (const child of Object.values(node)) {
    const match = findRoutes(child)
    if (match) return match
  }
}

function shareRoutes(worker) {
  const dist = path.join(worker, '__next-on-pages-dist__')
  const dir = path.join(dist, 'functions')
  const groups = new Map()
  const alias = '__tuaranStaticRoutes'
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    if (!name.endsWith('.func.js')) continue
    const file = path.join(dir, name)
    const source = fs.readFileSync(file, 'utf8')
    if (source.includes(alias) || !source.includes('staticRoutes:[')) continue
    const array = findRoutes(parse(source, { ecmaVersion: 'latest', sourceType: 'module' }))
    if (!array) continue
    const code = source.slice(array.start, array.end)
    if (!groups.has(code)) groups.set(code, [])
    groups.get(code).push({ file, source, array })
  }
  let count = 0
  let index = 0
  for (const [code, entries] of groups) {
    if (entries.length < 2) continue
    const shared = path.join(dist, 'static-routes-' + index++ + '.js')
    fs.writeFileSync(shared, 'export default () => ' + code + ';\n', { flag: 'wx' })
    for (const { file, source, array } of entries) {
      const specifier = path.relative(path.dirname(file), shared).split(path.sep).join('/')
      const header = 'import ' + alias + ' from ' + JSON.stringify(specifier) + ';\n'
      fs.writeFileSync(file, header + source.slice(0, array.start) + alias + '()' + source.slice(array.end))
      count++
    }
  }
  console.log('[public-pages] shared static routes across ' + count + ' entries')
  return count
}

if (require.main === module) shareRoutes(path.resolve(__dirname, '../.vercel/output/static/_worker.js'))
module.exports = { shareRoutes }
