import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { readOperationLedger } from '../lib/admin/operationLedger.js'
import { publish, reportSql, stage } from '../scripts/record-operation-actions.mjs'

const noon = Date.parse('2026-12-22T12:00:00+08:00')
const night = Date.parse('2026-12-22T21:00:00+08:00')
const item = { method: '管理页签', target: 'X', note: "保留 Aran's 工作页，关闭重复页" }

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'operation-reports-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('北京 21 点汇总七个时段，去重且不写观察、空报告和口令', t => {
  const dir = folder(t)
  const days = []
  const append = (day, rows) => days.push({ day, rows })
  assert.equal(stage(dir, '0800', [], noon), 0)
  assert.equal(publish(dir, night, append), 0)
  assert.throws(() => stage(dir, '0800', [{ ...item, method: '巡检' }], noon))
  assert.throws(() => stage(dir, '0800', [{ ...item, note: 'cookie=example' }], noon))
  for (const hour of ['08', '11', '12', '14', '17', '20', '21']) {
    const slot = hour + '00'
    const now = noon + (Number(hour) - 12) * 3600000
    assert.equal(stage(dir, slot, [item, item], now), 1)
    assert.equal(stage(dir, slot, [item], now + 1), 0)
  }
  assert.equal(publish(dir, night - 1, append), 0)
  assert.equal(publish(dir, night, append), 7)
  assert.equal(publish(dir, night + 1, append), 0)
  assert.equal(days.length, 1)
  assert.equal(days[0].day, '2026-12-22')
  assert.equal(days[0].rows[2].recorded, noon)
  assert.equal(stage(dir, '0800', [item], noon + 86400000), 1)
  assert.equal(publish(dir, night + 86400000, append), 1)
  assert.equal(days[1].day, '2026-12-23')
})

test('未到 21 点只补记前日，旧日报冲突不阻塞新一天的汇总', t => {
  const dir = folder(t)
  stage(dir, '2100', [item], night - 86400000)
  stage(dir, '1200', [item], noon)
  assert.throws(() => stage(dir, '1200', [{ ...item, note: '不同的操作' }], noon))
  const calls = []
  const append = day => {
    calls.push(day)
    if (day === '2026-12-21') throw new Error('冲突')
  }
  assert.throws(() => publish(dir, noon, append), /2026-12-21/)
  assert.deepEqual(calls, ['2026-12-21'])
  assert.throws(() => publish(dir, night, append), /2026-12-21/)
  assert.deepEqual(calls, ['2026-12-21', '2026-12-21', '2026-12-22'])
  assert.throws(() => stage(dir, '2100', [item], night), /已汇总/)
  assert.equal(publish(dir, night, day => assert.equal(day, '2026-12-21')), 1)
  assert.equal(publish(dir, night, append), 0)
})

test('写入失败保留暂存，同日冲突不覆盖，站长读取合并旧处置，忽略无动作事件和其他设置', async t => {
  const dir = folder(t)
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  for (const migration of ['0040_site_settings', '0168_operation_incidents']) {
    sql.exec(await readFile(new URL('../migrations/' + migration + '.sql', import.meta.url), 'utf8'))
  }
  sql.exec(`INSERT INTO operation_incidents (id,platform,account,last_seen,detected) VALUES
    ('a','x','alpha',10,20), ('b','x','beta',10,20);
    INSERT INTO operation_actions(incident,executor,method,note,recorded) VALUES
    ('a','T3','','分派',100), ('a','T3','重开窗口','已打开',140)`)
  const db = {
    prepare: q => ({ bind: (...args) => ({ q, args }), q, args: [] }),
    batch: tasks => tasks.map(({ q, args }) => ({ results: sql.prepare(q).all(...args) })),
  }
  stage(dir, '1200', [item], noon)
  let blocked = false
  assert.throws(() => publish(dir, night, () => {
    assert.throws(() => stage(dir, '2100', [item], night), /正在处理/)
    blocked = true
    throw new Error('offline')
  }))
  assert.equal(blocked, true)
  assert.equal(publish(dir, night + 86400000, (day, items) => {
    assert.equal(day, '2026-12-22')
    sql.exec(reportSql(day, items))
    sql.exec(reportSql(day, [{ ...items[0], note: '不能覆盖' }]))
  }), 1)
  sql.exec(`INSERT INTO site_settings(key, value, updated_at) VALUES
    ('private.operation-tasks.t3.v1.2026-12-20', '{', 1),
    ('private.operation-tasks.t3.v1.2026-12-21', 'null', 1)`)
  const rows = await readOperationLedger(db)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].note, item.note)
  assert.equal(rows[0].recorded, noon)
  assert.equal(rows[1].target, '@alpha')
  assert.equal(rows[1].method, '重开窗口')
  assert.throws(() => reportSql("can't", [item]))
})
