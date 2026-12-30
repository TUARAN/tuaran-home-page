import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { developmentPlan, releaseRecords } from '../lib/doc-cycle.js'
import { publication } from './doc-plan.mjs'

const started = Date.now() - 60000
const biz = {
  state: 'review',
  reason: 'migration',
  version: '1234',
  base: 'abcd',
  changes: ['原 8 条反例迁至独立测评库'],
}
test('部分失败不误报删除，重复快照共享计划标识，验收不计作上线', () => {
  const run = {
    started,
    biz,
    play: { state: 'same' },
    requirements: { state: 'failed', reason: 'access' },
    tests: { state: 'verified' },
  }
  const items = developmentPlan(run)
  assert.deepEqual(
    items.map((i) => i.risk),
    ['review', 'clear', 'blocked', 'clear'],
  )
  assert.match(items[0].action, /反例/)
  assert.match(items[2].action, /保留原基线/)
  assert.equal(items[0].id, developmentPlan({ ...run, started: started + 1 })[0].id)
  assert.deepEqual(releaseRecords([run]), [])
  assert.equal(releaseRecords([{ started, biz: { state: 'published' } }])[0].version, null)
})
test('发布凭证绑定采集时间、来源和快照，不回传私有证据', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'doc-receipt-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'biz.verified.md'), 'private evidence')
  const proof = {
    started,
    kind: 'biz',
    snapshot: biz.version,
    base: biz.base,
    version: 'release-42',
    rollback: 'private location',
    online: true,
    regression: true,
    at: started + 2,
  }
  const check = (override = {}) => {
    writeFileSync(join(dir, 'biz.release.json'), JSON.stringify({ ...proof, ...override }))
    return publication(dir, started, 'biz', biz, started + 5)
  }
  for (const patch of [
    { at: started - 1 },
    { at: started + 6 },
    { kind: 'play' },
    { base: 'bad' },
    { snapshot: 'old' },
    { online: false },
    { regression: false },
    { rollback: '' },
    { version: 'https://private' },
  ])
    assert.throws(() => check(patch))
  const run = { started, biz: { ...biz, state: 'published', release: check() } }
  const releases = releaseRecords([run, run])
  assert.equal(releases.length, 1)
  assert.equal(releases[0].version, 'release-42')
  assert.doesNotMatch(JSON.stringify(releases), /private/)
})

test('Mac 从手动采集到回归、发布、重试，上传失败不能推进基线', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'doc-cycle-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'runs', String(started)), { recursive: true })
  const run = 'runs/' + started + '/'
  const put = (name, data) => writeFileSync(join(dir, name + '.json'), JSON.stringify(data))
  const get = (name) => JSON.parse(readFileSync(join(dir, name + '.json')))
  const rows = [
    ['问题', '关键词', '答案', '卡片封面（URL 地址）', 'H5链接'],
    ['问题一', '词', '原始答案', '/', '/'],
    ['编号', '风格', '封面标题与副标题', '封面URL', '适用场景'],
    ['UB01', '图', '文', 'https://example.org/a', '场景'],
  ]
  put('biz.base', rows)
  const next = structuredClone(rows)
  next[1][1] = '测试专用私有词'
  put(run + 'biz', next)
  put('dashboard', { origin: 'https://oas-example.oas.139.com', key: '1'.repeat(64) })
  put('worker-run', { started })
  writeFileSync(
    join(dir, 'mock.mjs'),
    `globalThis.fetch=async(url,opts)=>{
      if(url.endsWith('/doc-worker')){
        const {run}=JSON.parse(opts.body)
        return Response.json({task:{...JSON.parse((await import('node:fs')).readFileSync('approval-ticket.json')),state:run.state,mode:'manual',risk:'low'}})
      }
      return new Response(null,{status:process.env.FAIL?503:204})
    }`,
  )
  const record = (args = [], fail = false) => {
    const result = spawnSync(
      process.execPath,
      [
        '--import',
        './mock.mjs',
        new URL('./doc-record.mjs', import.meta.url).pathname,
        String(started),
        ...args,
      ],
      {
        cwd: dir,
        encoding: 'utf8',
        env: { DOC_TRIGGER: 'manual', FAIL: fail ? '1' : '' },
      },
    )
    return result.status === 0
  }
  assert.ok(record())
  const plan = get(run + 'plan')
  assert.equal(plan.trigger, 'manual')
  const second = started + 500
  mkdirSync(join(dir, 'runs', String(second)))
  put('runs/' + second + '/report', get(run + 'report'))
  put('worker-run', { started: second })
  const queue = spawnSync(process.execPath, [new URL('./doc-queue.mjs', import.meta.url).pathname], {
    cwd: dir,
    encoding: 'utf8',
  })
  assert.equal(queue.status, 0)
  const changes = JSON.parse(queue.stdout).items.filter((item) => item.key === 'biz')
  assert.equal(changes.length, 1)
  assert.equal(changes[0].run, String(second))
  assert.ok(!record(['biz', 'working', 'copy']))
  put('worker-run', { started })
  assert.equal(plan.items[0].state, 'assess')
  assert.doesNotMatch(JSON.stringify(plan), /原始答案|测试专用私有词/)
  assert.ok(!record(['biz', 'published', 'copy']))
  assert.ok(!record(['biz', 'working', 'copy']))
  put('approval-ticket', {
    id: plan.items[0].id,
    token: 'a'.repeat(64),
    run: started,
    key: 'biz',
    base: plan.items[0].base,
    snapshot: plan.items[0].version,
  })
  assert.ok(record(['biz', 'working', 'copy']))
  put('worker-run', { started: second })
  const newer = get('runs/' + second + '/report')
  put('runs/' + second + '/report', { ...newer, biz: { ...newer.biz, version: 'changed' } })
  assert.ok(!record(['biz', 'testing', 'copy']))
  put('runs/' + second + '/report', newer)
  assert.ok(record(['biz', 'testing', 'copy']))
  put('worker-run', { started })
  const row = get(run + 'report').biz
  writeFileSync(join(dir, run + 'biz.verified.md'), 'private evidence')
  put(run + 'biz.cutover', { started, snapshot: row.version, state: 'verified' })
  put(run + 'biz.release', {
    started,
    kind: 'biz',
    base: row.base,
    snapshot: row.version,
    version: 'r1',
    at: started + 1,
    regression: true,
    online: true,
    rollback: 'r0',
  })
  assert.ok(!record(['biz', 'published', 'copy'], true))
  assert.deepEqual(get('biz.base'), rows)
  assert.ok(record())
  assert.deepEqual(get('biz.base'), next)
  assert.equal(get(run + 'report').biz.release.version, 'r1')
  assert.equal(get(run + 'plan').items[0].state, 'published')
})
