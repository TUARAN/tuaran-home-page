import test from 'node:test'
import taxonomy from '../tools/x-reply-clipboard-extension/actionTaxonomy.js'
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

test('把人的独立判断写进方法论，排班实践和每周回看都能追到原话', () => {
  const archive = JSON.parse(read('lib/interaction/bigInteractionArchive.json'))
  const quote = '大互动理论的核心，就是不断逼近互动的边界，同时持续优化互动的质量。'
  const original = archive.posts.find(row => row.text.includes(quote))
  assert.ok(original && theory.includes(original.url) && theory.includes(quote))
  assert.ok(BOOK_GROUPS.find(group => group.id === 'method').items.some(item => item.id === 'human-judgment'))
  assert.match(manual, /href="#human-judgment"/)
  assert.match(manual, /谁隔了几天又来找你/)
  assert.doesNotMatch(theory + manual, /从真实交流到内容生产线|哪些问题适合公开写/)
})

test('获客示例与收益复盘相互链接，区分客户实付与各平台结算', () => {
  const method = BOOK_GROUPS.find(group => group.id === 'method')
  assert.ok(method.items.some(item => item.id === 'creator-outcomes'))
  assert.match(theory, /href="#creator-outcomes"/)
  assert.match(theory, /href="#outcome-loop"/)
  assert.match(manual, /href="#creator-outcomes"/)
  assert.match(manual, /客户实际付款[\s\S]+平台账单为准/)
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


test('第八章和看板共用七类动作及任务名称，目录与正文顺序一致', () => {
  const shelf = read('app/(site)/resources/x-reply-clipboard-extension/docs/TaskShelf.jsx')
  assert.match(shelf, /data-xrc-task-shelf/)
  assert.match(shelf, /taxonomy\.CATEGORIES\.map/)
  assert.match(shelf, /taxonomy\.TASK_FAMILIES\.filter/)
  assert.doesNotMatch(shelf, /X_EXTENSION_TASK|type="checkbox"|deriveTaskBundle|下载派生清单|已选|createObjectURL/)
  const rules = BOOK_GROUPS.find(group => group.id === 'practice').groups.find(group => group.id === 'practice-rules').items
  const contents = rules.slice(0, rules.findIndex(item => item.id === 'schedule-order'))
  assert.equal(contents[0].label, '第八章 统一任务看板')
  assert.deepEqual(contents.filter(item => item.depth === 1).map(item => item.label),
    ['8.1 感知', '8.2 表态', '8.3 对话', '8.4 传播', '8.5 连接', '8.6 创作', '8.7 收束'])
  assert.deepEqual(contents.filter(item => item.depth === 2).map(item => item.label),
    taxonomy.TASK_FAMILIES.filter(family => family.categoryId !== 'maintain').map(family => family.label))
  const chapter = manual.slice(manual.indexOf('<Section id="tasks"'), manual.indexOf('<Section id="schedule-order"'))
  assert.deepEqual([...chapter.matchAll(/<(?:Section|ActionSection|TaskBlock) id="([^"]+)"/g)].map(match => match[1]),
    [...contents.map(item => item.id), 'juejin-checkin'])
  assert.doesNotMatch(chapter, /各平台任务规则|按平台分节|任务货架|id="\w+-tasks"/)
  for (const id of ['task-shelf', 'platform-overview', 'action-taxonomy-platforms', 'x-tasks', 'juejin-tasks', 'xhs-tasks',
    'csdn-tasks', 'github-tasks', 'zhihu-tasks', 'toutiao-tasks', 'poster-xhs']) {
    assert.ok(ids.includes(id), '旧链接应继续有效 ' + id)
  }
})

test('跨平台具体规则落在对应的共性任务下面', () => {
  for (const [platform, tasks] of Object.entries(taxonomy.FEED_ACTION_SPECS)) {
    for (const { id, ruleId } of tasks) {
      const family = taxonomy.taskFamily(platform, id)
      const body = manual.split(`<TaskBlock id="${family.anchor}"`)[1].split('</TaskBlock>')[0]
      if (family.anchor !== ruleId) assert.ok(body.includes(`id="${ruleId}"`), ruleId)
    }
  }
  for (const [anchor, targets] of Object.entries({
    likes: ['likes-posts', 'likes-replies'], 'agent-comments': ['reply-timeline', 'reply-kol', 'xhs-comment'],
    'mutual-rules': ['mutual-target', 'mutual-search'], 'cleanup-relations': ['mutual-unfollow', 'mutual-unfollow-non-sc'],
    poster: ['poster-normal', 'poster-premium', 'poster-x', 'poster-en', 'poster-mutual', 'juejin-pin', 'xhs-poster'],
    'write-article': ['article', 'juejin-article'], clean: ['prune-posts', 'prune-replies'],
  })) {
    const body = manual.split(`<TaskBlock id="${anchor}"`)[1].split('</TaskBlock>')[0]
    for (const target of targets) assert.ok(body.includes(`id="${target}"`), target)
  }
  const github = read('tools/x-reply-clipboard-extension/github/content.js')
  for (const task of ['repo-star', 'issue-create']) {
    assert.ok(github.includes(`ruleId: "${taxonomy.taskFamily('github', task).anchor}"`))
  }
})

test('第六章目录、Harness 结构图和真实面板指向 v6 资源', async () => {
  const { default: sharp } = await import('sharp')
  const practice = BOOK_GROUPS.find(group => group.id === 'practice')
  assert.ok(practice.items.some(item => item.id === 'system-architecture-v6'))
  const figure = 'system-architecture-v6-harness'
  const dir = 'public/images/x-reply-clipboard-extension/'
  const svg = read(dir + figure + '.svg')
  for (const { label } of taxonomy.CATEGORIES) assert.ok(svg.includes(label), label)
  for (const marker of ['一个执行位', 'taskPool.snapshot', 'taskPool.next', '平台执行器', '回执']) {
    assert.ok(svg.includes(marker), marker)
  }
  for (const ext of ['png', 'svg']) assert.ok(manual.includes('href="/' + dir.slice(7) + figure + '.' + ext + '"'))
  const image = manual.match(/src="([^"]+system-architecture-v6-harness\.png)"[\s\S]*?width=\{(\d+)\} height=\{(\d+)\}/)
  assert.ok(image)

  const gallery = read('app/(site)/resources/x-reply-clipboard-extension/docs/TaskWindowPlan.jsx')
  const shots = [...gallery.matchAll(/src: '([^']+\.webp)',\s*width: (\d+),\s*height: (\d+),/g)]
  assert.deepEqual(shots.slice(0, 3).map(shot => shot[1].split('/').pop()), [
    'panel-v6.2.1-pool.webp', 'panel-v6.2.1-strategy.webp', 'panel-v6.2.1-task.webp',
  ])
  assert.match(gallery, /href=\{activeShot.src\}/)
  for (const [, path, width, height] of [image, ...shots]) {
    const meta = await sharp(readFileSync(new URL('../public' + path, import.meta.url))).metadata()
    assert.deepEqual([meta.width, meta.height], [+width, +height], path)
  }
})
