import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import { COMMUNITY_ACTION_TASKS } from '../../lib/community/communityActions.js'
import { X_EXTENSION_TASK_GROUPS, X_EXTENSION_TASK_SHELF } from '../../lib/community/xExtensionTaskShelf.js'

const require = createRequire(import.meta.url)
const EXT = '../../tools/x-reply-clipboard-extension/'
const taxonomy = require(`${EXT}actionTaxonomy.js`)
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const RECEIPT_PLATFORM = { xhs: 'xiaohongshu' }

test('seven categories stay in order, with check-in kept outside them', () => {
  assert.deepEqual(taxonomy.CATEGORIES.map(({ label }) => label), ['感知', '表态', '对话', '传播', '连接', '创作', '收束'])
  assert.equal(taxonomy.MAINTAIN.label, '维护')
  assert.equal(taxonomy.CATEGORIES.some(({ id }) => id === taxonomy.MAINTAIN.id), false)
})

test('collecting is a statement others can see; unfollowing closes a relation', () => {
  const holder = (action) => taxonomy.CATEGORIES.filter(({ actions }) => actions.includes(action)).map(({ id }) => id)
  assert.deepEqual(holder('收藏'), ['express'])
  assert.deepEqual(holder('取关'), ['close'])
  assert.deepEqual(holder('私信'), ['talk'])
})

test('every registered task points at a known category', () => {
  for (const [platform, tasks] of Object.entries(taxonomy.TASKS)) {
    for (const task of Object.keys(tasks)) assert.ok(taxonomy.categoryOf(platform, task), `${platform}/${task}`)
  }
})

test('every receipt task and every panel task has a category', () => {
  for (const { platform, task } of COMMUNITY_ACTION_TASKS) {
    assert.ok(taxonomy.categoryOf(RECEIPT_PLATFORM[platform] || platform, task), `${platform}/${task}`)
  }
  const panels = {
    juejin: require(`${EXT}juejin/core.js`).TASKS,
    xiaohongshu: require(`${EXT}xhs/tasks.js`).TASKS,
    csdn: require(`${EXT}csdn/core.js`).TASKS,
    x: X_EXTENSION_TASK_SHELF,
  }
  for (const [platform, tasks] of Object.entries(panels)) {
    assert.ok(tasks.length > 0, platform)
    for (const { id } of tasks) assert.ok(taxonomy.categoryOf(platform, id), `${platform}/${id}`)
  }
})

test('unknown tasks stay uncategorised', () => {
  assert.equal(taxonomy.categoryOf('x', 'nope'), null)
  assert.equal(taxonomy.categoryOf('zhihu', 'likes'), null)
  assert.equal(taxonomy.categoryOf('x', 'constructor'), null)
  assert.equal(taxonomy.labelOf('x', 'nope'), '')
})

test('X task shelf groups are derived from the taxonomy', () => {
  assert.deepEqual(X_EXTENSION_TASK_GROUPS.map(({ id }) => id), ['express', 'talk', 'spread', 'connect', 'create', 'close'])
  for (const task of X_EXTENSION_TASK_SHELF) assert.equal(task.group, taxonomy.categoryOf('x', task.id).id)
})

test('the manual and the spec publish the same categories', () => {
  const manual = read('../../app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx')
  const spec = read('../../docs/specs/big-interaction-multi-platform.md')
  assert.match(manual, /id="action-taxonomy"/)
  assert.match(manual, /actionTaxonomy\.CATEGORIES\.map/)
  for (const { id, label, actions } of taxonomy.CATEGORIES) {
    assert.ok(spec.includes(`| ${label} \`${id}\` | ${actions.join('、')} |`), label)
    assert.ok(manual.includes(`['${label}',`), label)
  }
})
