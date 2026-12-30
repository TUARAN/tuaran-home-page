import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../oas/storage.mjs'
import { approvals, decide, claim, progress, permitsReport, reconcile } from '../oas/doc-approval.mjs'
const start = 1800000000000,
  token = 'b'.repeat(64),
  evidence = 'c'.repeat(64)
const low = { copyOnly: true, base: 'old', version: 'new', state: 'assess', changes: ['B1 关键词'] }
function setup(t, source = low) {
  const db = openStore(':memory:')
  t.after(() => db.close())
  function submit(delta, biz) {
    db.prepare('INSERT INTO mango_doc_checks VALUES (?,?)')
      .bind(start + delta, JSON.stringify({ biz, play: { state: 'same' } }))
      .all()
    reconcile(db, start + delta)
  }
  submit(0, source)
  const first = approvals(db, start).items[0]
  return { db, submit, first }
}
test('重复上报不延长时限，超时只领一次，旧审批不可覆盖', (t) => {
  const { db, submit, first } = setup(t)
  assert.equal(first.deadline, start + 1800000)
  submit(500, low)
  assert.equal(claim(db, token, first.deadline - 1), null)
  const task = claim(db, token, first.deadline)
  assert.equal(task.run, start + 500)
  assert.equal(task.mode, 'timeout')
  assert.equal(claim(db, token, first.deadline).id, first.id)
  assert.equal(claim(db, 'c'.repeat(64), first.deadline), null)
  assert.equal(decide(db, { ...first, action: 'reject' }, first.deadline), null)
  assert.doesNotMatch(JSON.stringify(approvals(db, first.deadline)), new RegExp(token))
})
test('中风险两小时，读取异常暂停，恢复后顺延；新快照不继承同意', (t) => {
  const mid = { ...low, copyOnly: true, changes: ['B1 答案'] }
  const { db, submit, first } = setup(t, mid)
  assert.equal(first.deadline, start + 7200000)
  submit(500, { state: 'failed', reason: 'access' })
  assert.equal(claim(db, token, start + 7500000), null)
  submit(8000500, mid)
  assert.equal(approvals(db, start + 8000500).items[0].deadline, start + 15200000)
  submit(8100000, { ...mid, version: 'other' })
  assert.equal(claim(db, token, start + 15200000), null)
})
test('修改保留原建议并停止默认同意，驳回后重复检查不领取', (t) => {
  const { db, submit, first } = setup(t)
  const edit = decide(db, { ...first, action: 'edit', suggestion: '保留旧问法并增加近义词' }, start + 1)
  assert.equal(edit.deadline, null)
  assert.equal(edit.events[0].suggestion, first.suggestion)
  assert.equal(decide(db, { ...first, action: 'approve' }, start + 3), null)
  assert.equal(claim(db, token, start + 9000000), null)
  assert.equal(decide(db, { ...edit, action: 'reject' }, start + 9000001).state, 'rejected')
  submit(9000002, low)
  assert.equal(claim(db, token, start + 9000003), null)
})
test('高风险须人工同意，回归与上线证据不可跳过，回滚不计发布', (t) => {
  const { db, first } = setup(t, { ...low, state: 'review' })
  const now = start + 86400000
  assert.equal(first.deadline, null)
  assert.equal(claim(db, token, now), null)
  assert.equal(decide(db, { ...first, action: 'approve' }, now).mode, 'manual')
  const job = claim(db, token, now)
  const mark = (state, data = {}) => progress(db, { id: job.id, token, state, ...data }, now)
  assert.equal(mark('published'), null)
  assert.equal(mark('testing', { token: 'invalid' }), null)
  assert.ok(mark('testing'))
  assert.equal(mark('deploying'), null)
  assert.ok(mark('deploying', { regression: true }))
  assert.equal(mark('published', { version: 'r1', online: true }), null)
  assert.ok(mark('rolled_back', { evidence }))
  assert.equal(mark('published', { version: 'r1', online: true, evidence }), null)
  assert.equal(permitsReport(db, start, { biz: { ...low, state: 'published' } }), false)
})

import { cutover } from '../bridge/doc-cutover.mjs'
import { compare } from './doc-diff.mjs'
test('核验失败恢复旧入口并重新验证，回滚异常单独记录，入口漂移不覆盖', () => {
  let live = 'old',
    restarts = 0
  const options = {
    before: 'old',
    after: 'new',
    read: () => live,
    write: (x) => {
      live = x
    },
    idle() {},
    restart() {
      restarts++
    },
    verify(target) {
      if (target === 'candidate') throw Error()
    },
    record() {},
  }
  assert.equal(cutover(options), 'rolled_back')
  assert.equal(live, 'old')
  assert.equal(restarts, 2)
  assert.equal(
    cutover({
      ...options,
      verify() {
        throw Error()
      },
    }),
    'rollback_failed',
  )
  assert.equal(
    cutover({
      ...options,
      verify() {
        live = 'other'
        throw Error()
      },
    }),
    'rollback_failed',
  )
  assert.equal(live, 'other')
  assert.throws(() => cutover(options), /drift/)
  live = 'old'
  assert.throws(
    () =>
      cutover({
        ...options,
        idle() {
          throw Error('busy')
        },
      }),
    /busy/,
  )
  assert.equal(live, 'old')
  assert.equal(cutover({ ...options, verify() {} }), 'verified')
  assert.equal(live, 'new')
})
test('Mac 区分文字润色与规则，原始内容留在本地', () => {
  const rows = [
    ['问题', '关键词', '答案', '卡片封面（URL 地址）', 'H5链接'],
    ['提问', '词', '答复', '/', '/'],
    ['编号', '风格', '封面标题与副标题', '封面URL', '适用场景'],
    ['UB01', '图', '文', 'https://example.org/a', '场景'],
  ]
  const change = (value) => {
    const copy = structuredClone(rows)
    copy[1][2] = value
    return compare('biz', rows, copy)
  }
  assert.ok(change('答复。').copyOnly)
  assert.equal(change('免费开通').state, 'review')
  assert.equal(change('答复 10 元').state, 'review')
  assert.equal(change('另一个答复').copyOnly, undefined)
})
test('审批、回归、上线凭证与签名报告使用同一版本', (t) => {
  const { db, first } = setup(t)
  const now = first.deadline
  const job = claim(db, token, now)
  const mark = (state, data = {}) => progress(db, { id: job.id, token, state, ...data }, now)
  assert.ok(mark('testing'))
  assert.ok(mark('deploying', { regression: true }))
  assert.ok(mark('published', { version: 'v2', online: true, evidence }))
  const report = {
    biz: { ...low, state: 'published', release: { version: 'v2', snapshot: 'new', evidence } },
  }
  assert.ok(permitsReport(db, start, report))
  report.biz.release.version = 'v3'
  assert.equal(permitsReport(db, start, report), false)
  assert.equal(approvals(db, now).archive[0].mode, 'timeout')
})

import fs from 'node:fs'
import os from 'node:os'
import { dispatch } from './doc-dispatch.mjs'

test('待命不领取，唤醒失败可重试，同单去重且不传票据', async (t) => {
  const dir = fs.mkdtempSync(os.tmpdir() + '/dispatch-')
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  let calls = 0,
    posts = 0
  const take = async () => {
    calls++
    return { id: 'task', token }
  }
  const post = async (url, init) => {
    assert.equal(init.body, '{}')
    assert.equal(init.redirect, 'error')
    return { ok: ++posts > 1 }
  }
  await dispatch(dir, take, post, start)
  assert.equal(calls, 0)
  fs.writeFileSync(dir + '/active', '')
  fs.writeFileSync(dir + '/trigger.url', 'https://relay.t3.codes/example')
  await assert.rejects(dispatch(dir, take, post, start), /unavailable/)
  await dispatch(dir, take, post, start + 1)
  await dispatch(dir, take, post, start + 2)
  assert.equal(posts, 2)
  assert.doesNotMatch(fs.readFileSync(dir + '/dispatch.json', 'utf8'), new RegExp(token))
})
test('旧采集器未检查敏感值和已失效快照再次出现时均要求人工确认', (t) => {
  const { db, submit, first } = setup(t, { ...low, copyOnly: undefined })
  assert.equal(first.deadline, null)
  decide(db, { ...first, action: 'approve' }, start + 1)
  submit(2, { ...low, version: 'other' })
  submit(3, low)
  const again = approvals(db, start + 4).items[0]
  assert.equal(again.state, 'waiting')
  assert.equal(again.deadline, null)
  assert.equal(claim(db, token, start + 9000000), null)
})
