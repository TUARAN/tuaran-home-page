import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as records from '../lib/admin/operationRecords.js'
import {
  OPERATION_TASK_HANDOVER_NOTES,
  OPERATION_TASK_RECORDINGS,
  OPERATION_TASK_T3_STRATEGY,
} from '../lib/admin/operationTasks.js'

test('自动运营任务台记录 Grokbot 的 ego lite 操作汇总与口径', () => {
  const [recording] = OPERATION_TASK_RECORDINGS
  assert.equal(OPERATION_TASK_RECORDINGS.length, 1)
  assert.equal(recording.executor, 'Grokbot')
  assert.equal(recording.period, '2026-12-06 至 2026-12-21 16:48（北京时间）')
  assert.equal(recording.reportedTotal, '约 104 次')
  assert.match(recording.countNote, /下限/)
  assert.match(recording.gapNote, /12 月 14 日下午到 17 日上午/)

  const actions = Object.fromEntries(recording.actions.map((item) => [item.id, item]))
  assert.equal(recording.actions.length, 10)
  assert.equal(actions['restart-ego-lite'].count, '17')
  assert.equal(actions['open-or-reopen-profile'].count, '22')
  assert.equal(actions['refresh-execution-page'].count, '32')
  assert.equal(actions['switch-existing-x-tab'].count, '16')
  assert.equal(actions['open-another-x-home'].count, '5')
  assert.equal(actions['blank-tab-to-x-home'].count, '6')
  assert.equal(actions['reopen-closed-tab-from-history'].count, '1')
  assert.equal(actions['click-plugin-toolbar-button'].count, '1')
  assert.equal(actions['dismiss-restore-prompt'].count, '至少 9')
  assert.equal(actions['close-extra-tabs'].count, '0')
  assert.match(actions['dismiss-restore-prompt'].result, /不算恢复/)
  assert.deepEqual(
    OPERATION_TASK_T3_STRATEGY.notes.map((note) => note.area),
    ['巡检节奏', '前置预警', '平台范围', '恢复与页签', '安全边界', '每日同步']
  )
  assert.match(OPERATION_TASK_T3_STRATEGY.summary, /08–20 点每小时巡检/)
  assert.match(OPERATION_TASK_T3_STRATEGY.notes[0].note, /08:00–20:00 每小时/)
  assert.match(OPERATION_TASK_T3_STRATEGY.notes[1].note, /不等站长提醒/)
  assert.match(OPERATION_TASK_T3_STRATEGY.notes[5].note, /21:00 发布当天汇总/)
  assert.doesNotMatch(JSON.stringify([
    ...OPERATION_TASK_RECORDINGS,
    ...OPERATION_TASK_HANDOVER_NOTES,
    OPERATION_TASK_T3_STRATEGY,
  ]), /今天/)
})

test('自动运营任务台只读展示记录并接入自动化中心', async () => {
  assert.deepEqual(
    OPERATION_TASK_HANDOVER_NOTES.map((note) => note.area),
    ['恢复方法', '动手主动性', '页签管理', '不该做的操作']
  )
  const routes = await readFile(new URL('../lib/admin/adminRoutes.js', import.meta.url), 'utf8')
  assert.match(routes, /href: '\/admin\/operation-tasks', label: '运营任务'/)
  const page = await readFile(new URL('../app/(admin)/admin/operation-tasks/page.jsx', import.meta.url), 'utf8')
  assert.match(page, /label="自动运营任务台"/)
  const desk = await readFile(new URL('../app/(admin)/admin/operation-tasks/OperationTasksDesk.jsx', import.meta.url), 'utf8')
  assert.match(desk, /title="自动运营任务台"/)
  const board = await readFile(new URL('../app/(admin)/admin/operation-tasks/OperationRecordsBoard.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(desk + board, /只读展示|人工填表|心跳|近 30 天|setInterval/)
  assert.doesNotMatch(board, /<form|<input|<textarea/)
})

const require = createRequire(import.meta.url)
const { transform } = require('next/dist/build/swc')
const jsx = async (file, deps = {}) => {
  const source = await readFile(new URL('../app/(admin)/' + file + '.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, {
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } },
    module: { type: 'commonjs' },
  })
  const mod = { exports: {} }
  new Function('module', 'exports', 'require', code)(mod, mod.exports, name => deps[name] || require(name))
  return mod.exports
}
const { TaskTable, TaskDialog } = await jsx('admin/operation-tasks/OperationRecordsBoard', {
  '../../../../lib/admin/operationRecords': records,
  '../../components/ui/DataTable': await jsx('components/ui/DataTable'),
  '../../components/ui/StatusPill': await jsx('components/ui/StatusPill'),
  '../../components/ui/AdminButton': await jsx('components/ui/AdminButton'),
})
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props))

test('同一张表中 T3 与 Grokbot 各一行，详情显示真实动作和结果，不计分派、巡检或重复行', () => {
  const action = { id: 'a', executor: 'T3', method: '管理页签', target: 'X', note: '关闭重复页', recorded: 1700000000000 }
  const rows = records.buildOperationRecords([
    action, action,
    { ...action, id: 'b', method: '刷新执行页', executor: 't3 code', recorded: action.recorded + 500, note: '仍未恢复' },
    ...['', ' ', '心跳恢复', '分派', 'heartbeat', '巡检'].map((method, i) => ({ ...action, id: i, method })),
  ])
  assert.deepEqual(rows.map(r => r.executor), ['T3', 'Grokbot'])
  assert.deepEqual(rows[0].actions.map(a => a.id), ['b', 'a'])
  const html = render(TaskTable, { records: rows })
  assert.equal(html.match(/<table /g).length, 1)
  assert.equal(html.match(/<tbody>.*?<\/tbody>/s)[0].match(/<tr /g).length, 2)
  assert.equal(html.match(/aria-haspopup="dialog"/g).length, 2)
  assert.match(html, /管理页签 1 次/)
  assert.match(html, /约 104 次/)
  assert.match(html, /08–20 点每小时巡检/)
  assert.doesNotMatch(html, /关闭重复页|交接复盘|心跳|未验收|<dialog/)
  const live = render(TaskDialog, { record: rows[0] })
  assert.match(live, /每天 21:00 汇总（北京时间）/)
  assert.match(live, /当前策略/)
  assert.match(live, /08:00–20:00 每小时/)
  assert.match(live, /<dialog.*关闭详情.*当前策略.*仍未恢复.*关闭重复页/s)
  assert.doesNotMatch(live, /交接复盘|心跳|后台重开整个/)
  const history = render(TaskDialog, { record: rows[1] })
  assert.match(history, /约 104 次.*下限.*交接复盘.*页签管理/s)
  assert.doesNotMatch(history, /心跳|关闭重复页|每天 21:00/)
})

test('没有操作也保留负责人，接口失败不伪造零次数，历史详情始终可查', () => {
  const rows = records.buildOperationRecords()
  const empty = render(TaskTable, { records: rows })
  assert.match(empty, /T3.*暂无操作记录.*Grokbot/s)
  const offline = render(TaskTable, { records: rows, unavailable: '操作记录暂不可用' })
  assert.match(offline, /操作记录暂不可用.*约 104 次/s)
  assert.doesNotMatch(offline, /暂无操作记录|>0 条</)
})
