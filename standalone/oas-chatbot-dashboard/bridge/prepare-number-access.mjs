// Produce a candidate beside the active bridge. Keep its existing runtime imports,
// including the currently active conversation logic and receipt processing.
import assert from 'node:assert/strict'

export function gatedBridge(source, modulePath) {
  assert.match(modulePath, /^\.\/[a-z0-9-]+\/number-access\.mjs$/)
  const hook = 'const event=normalize(parsed,req.headers.address)'
  const start = source.indexOf(hook)
  assert(start >= 0 && start === source.lastIndexOf(hook))
  const anchor = "const id=hash(event.sender+'|'+event.contributionID)"
  const pos = source.indexOf(anchor)
  assert(pos > start && pos === source.lastIndexOf(anchor))
  assert.match(
    source.slice(start + hook.length, pos),
    /^\s*if\(!event\)\{count\('invalid'\);return end\(204\)\}\s*$/,
  )
  assert(!source.includes('allowedNumbers'))
  const gate = "if(!allowedNumbers.matches(event.sender)){count('outsideList');return end(204)}"
  return `import { privateMatcher } from '${modulePath}'
const allowedNumbers = privateMatcher()
${source.slice(0, pos)}${gate}
      ${source.slice(pos)}`
}
