import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const root = path.dirname(new URL(import.meta.url).pathname)
const dataSource = fs.readFileSync(path.join(root, 'public/data.js'), 'utf8')
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8')
const headers = fs.readFileSync(path.join(root, 'public/_headers'), 'utf8')
const robots = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf8')

const context = { window: {} }
vm.createContext(context)
vm.runInContext(dataSource, context)
const data = context.window.OAS_DASHBOARD_DATA

assert.ok(data && data.meta, 'missing dashboard data')
assert.equal(data.meta.updatedAt, '2026-12-17')
assert.equal(data.checklist.length, 10)
assert.equal(data.chapters.length, 9)
assert.equal(data.risks.length, 2)
assert.equal(data.services.length, 8)
assert.ok(data.timeline.length >= 6)

const allowedStatuses = new Set(Object.keys(data.statusMeta))
const allowedPriorities = new Set(['P0', 'P1', 'P2'])
const ids = new Set()
for (const item of data.checklist) {
  assert.ok(!ids.has(item.id), `duplicate id ${item.id}`)
  ids.add(item.id)
  assert.ok(allowedStatuses.has(item.status), `bad status ${item.status}`)
  assert.ok(allowedPriorities.has(item.priority), `bad priority ${item.priority}`)
  assert.ok(item.title && item.summary && item.nextAction && item.evidence.length > 0)
}
for (const chapter of data.chapters) {
  assert.ok(!ids.has(chapter.id), `duplicate id ${chapter.id}`)
  ids.add(chapter.id)
  assert.ok(chapter.title && chapter.sections.length > 0)
}
for (const test of data.tests) {
  assert.ok(allowedStatuses.has(test.result), `bad test result ${test.result}`)
}

const serialized = JSON.stringify(data)
const sensitivePatterns = [
  /mb_[a-zA-Z0-9]{8,}/,
  /2132\d{10,}/,
  /oasrt-[a-z0-9]{8,}/,
  /oas-[a-z0-9]{8,}/,
  /vctest\.cmccsign/,
  /oasrt-789p2j67as/,
  /oas-jipnro3e/,
]
for (const pattern of sensitivePatterns) {
  assert.ok(!pattern.test(serialized), `sensitive pattern found: ${pattern}`)
}

assert.match(html, /name="robots" content="noindex, nofollow, noarchive"/)
assert.match(headers, /X-Robots-Tag: noindex, nofollow, noarchive/)
assert.match(robots, /Disallow: \//)

console.log('oas-chatbot-dashboard data check passed', {
  checklist: data.checklist.length,
  chapters: data.chapters.length,
  timeline: data.timeline.length,
})
