import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BOOK_APPENDIX_COUNT, BOOK_CHAPTER_COUNT, BOOK_GROUPS, BOOK_URL, legacyDocsTarget } from '../lib/interaction/interactionBook.mjs'
import { RESOURCE_BOOKS } from '../lib/content/resourceBooks.mjs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const theory = read('app/(site)/resources/big-interaction-whitepaper/page.jsx')
const manual = read('app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx')
const components = ['PlateExhibition.jsx', 'ProductionChapters.jsx'].map(file => read(`app/(site)/resources/big-interaction-whitepaper/${file}`)).join('\n')
  + ['TaskShelf.jsx', 'TaskWindowPlan.jsx', 'PostWaveTimeline.jsx', 'PromptVoteLedger.jsx'].map(file => read(`app/(site)/resources/x-reply-clipboard-extension/docs/${file}`)).join('\n')
const content = `${theory}\n${manual}\n${components}`
const ids = [...content.matchAll(/\bid="([^"]+)"/g)].map(match => match[1])

test('one book owns three parts, unnumbered practice groups and every navigation target', () => {
  assert.equal(new Set(ids).size, ids.length, 'book must not contain colliding section IDs')
  for (const group of BOOK_GROUPS) {
    const items = group.groups ? group.groups.flatMap((item) => [item, ...(item.items || [])]) : group.items
    for (const id of [group.id, ...items.map(item => item.id)].filter(Boolean)) {
      assert.ok(ids.includes(id), `missing section: ${id}`)
    }
  }
  assert.deepEqual(BOOK_GROUPS.filter(group => ['method', 'practice', 'review'].includes(group.id)).map(group => group.heading), ['第一篇 · 方法论', '第二篇 · 实践', '第三篇 · 复盘'])
  const practice = BOOK_GROUPS.find(group => group.id === 'practice')
  assert.deepEqual(practice.groups.map(group => group.heading), ['入门与运行', '任务与规则', '内容生产线'])
  assert.ok(practice.groups.every(group => group.id && group.heading))
  assert.equal(BOOK_CHAPTER_COUNT, 23)
  assert.equal(BOOK_APPENDIX_COUNT, 4)
  const schedule = BOOK_GROUPS.flatMap(group => group.items).find(item => item.id === 'schedule-order')
  const frequency = BOOK_GROUPS.flatMap(group => group.items).find(item => item.id === 'agent-frequency')
  assert.equal(BOOK_GROUPS.flatMap(group => group.items).find(item => item.id === 'grokbot')?.label, '第二十章 Grokbot 秘籍')
  assert.equal(schedule?.label, '第九章 排班排序')
  assert.equal(frequency?.label, '第十章 频率与设置')
  assert.equal(RESOURCE_BOOKS.filter(book => /大互动/.test(book.title)).length, 1)
})

test('legacy docs fragments preserve context including the colliding frequency name', () => {
  assert.equal(legacyDocsTarget(), `${BOOK_URL}#quick-start`)
  assert.equal(legacyDocsTarget('#comments'), `${BOOK_URL}#agent-comments`)
  assert.equal(legacyDocsTarget('#frequency'), `${BOOK_URL}#agent-frequency`)
  assert.equal(legacyDocsTarget('#outcome-loop'), `${BOOK_URL}#outcome-loop`)
  assert.equal(legacyDocsTarget('#part-4'), `${BOOK_URL}#appendices`)
  assert.ok(ids.includes('frequency'), 'old theory frequency anchor stays valid')
  const plugin = read('tools/x-reply-clipboard-extension/content.js')
  const map = plugin.match(/const DOCS_SECTION_HASH = \{([\s\S]*?)\n\s*\};/)
  assert.ok(map)
  for (const match of map[1].matchAll(/:\s*"([^"]+)"/g)) {
    const target = legacyDocsTarget(`#${match[1]}`).split('#')[1]
    assert.ok(ids.includes(target), `plugin help target missing: ${target}`)
  }
})

test('compatibility page is canonicalized and opens nested sections after redirect', () => {
  const oldPage = read('app/(site)/resources/x-reply-clipboard-extension/docs/page.jsx')
  assert.match(oldPage, /canonical: 'https:\/\/x\.2aran\.com\/theory'/)
  assert.match(oldPage, /index: false/)
  assert.match(read('app/(site)/resources/x-reply-clipboard-extension/docs/LegacyDocsRedirect.jsx'), /window\.location\.replace\(legacyDocsTarget\(window\.location\.hash\)\)/)
  assert.match(theory, /<DocsHashNavigation \/>/)
  assert.ok(ids.includes('multi-platform-strategy'), 'multi-platform strategy section')
})

test('插件规则链接在片段丢失或正文晚到时仍能展开并定位，用户滚动后停止校正', () => {
  const source = read('app/(site)/resources/x-reply-clipboard-extension/docs/DocsHashNavigation.jsx')
  const events = new EventTarget()
  let frame, mounted, resize, mutation, cleanup, highlight = 0
  const hits = []
  class Details {}
  const parent = new Details()
  const target = {
    parentElement: parent,
    scrollIntoView() { hits.push(this.id) },
    animate() { highlight++; return { cancel() {} } },
  }
  const document = { readyState: 'complete', getElementById(id) { return mounted && id === target.id ? target : null } }
  const window = Object.assign(events, {
    location: { hash: '', search: '?task=juejin-pin' },
    setTimeout() {}, clearTimeout() {},
    requestAnimationFrame(fn) { frame = fn; return 1 },
    cancelAnimationFrame() { frame = null },
  })
  class Mutation { constructor(fn) { mutation = fn } observe() {} disconnect() {} }
  class Resize { constructor(fn) { resize = fn } observe() {} disconnect() {} }
  const effect = new Function('useEffect', 'window', 'document', 'HTMLDetailsElement', 'MutationObserver', 'ResizeObserver',
    source.slice(source.indexOf('function DocsHashNavigation')) + '\nDocsHashNavigation()')
  effect(fn => { cleanup = fn() }, window, document, Details, Mutation, Resize)
  assert.equal(hits.length, 0)
  mounted = true
  target.id = 'juejin-pin'
  mutation()
  frame()
  assert.equal(parent.open, true)
  assert.equal(highlight, 1)
  resize()
  frame()
  window.dispatchEvent(new Event('wheel'))
  resize()
  assert.equal(frame, null)
  window.location.hash = '#xhs-private'
  target.id = 'xhs-private'
  window.dispatchEvent(new Event('hashchange'))
  frame()
  assert.deepEqual(hits, ['juejin-pin', 'juejin-pin', 'xhs-private'])
  cleanup()
})


test('文档任务货架只读展示，不提供勾选或派生清单下载', () => {
  const shelf = read('app/(site)/resources/x-reply-clipboard-extension/docs/TaskShelf.jsx')
  assert.match(shelf, /data-xrc-task-shelf/)
  assert.match(shelf, /X_EXTENSION_TASK_GROUPS/)
  assert.match(shelf, /X_EXTENSION_TASK_SHELF/)
  assert.doesNotMatch(shelf, /type="checkbox"|deriveTaskBundle|下载派生清单|已选|createObjectURL/)
  assert.match(manual, /任务货架按动作类别列出完整扩展里的二十项任务/)
  assert.doesNotMatch(manual, /下载派生清单|不能被选进新的派生清单|派生清单不是第二份源码/)
})
