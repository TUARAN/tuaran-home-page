import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  buildOperationRecords,
  filterOperationRecords,
  incidentStatus,
  operationFilterOptions,
} from '../lib/admin/operationRecords.js'
import {
  OPERATION_TASK_HANDOVER_NOTES,
  OPERATION_TASK_RECORDINGS,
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
  assert.doesNotMatch(JSON.stringify([...OPERATION_TASK_RECORDINGS, ...OPERATION_TASK_HANDOVER_NOTES]), /今天/)
})

test('实时巡检按状态归一，历史交接作为一条记录进入统一列表', () => {
  assert.deepEqual(
    [incidentStatus({ receipt: 1 }), incidentStatus({ ended: 1 }), incidentStatus({ heartbeat: 1 }), incidentStatus({})].map(item => item.key),
    ['verified', 'unverified', 'awaiting_receipt', 'pending']
  )
  const records = buildOperationRecords({
    data: {
      now: 1000,
      incidents: [{
        id: 'x:tuaranx:1', account: 'tuaranx', detected: 100, ended: null,
        heartbeat: 800, receipt: null, last_seen: 10, assignee: '', actions: [],
      }],
    },
    recordings: OPERATION_TASK_RECORDINGS,
    handoverNotes: OPERATION_TASK_HANDOVER_NOTES,
  })
  assert.equal(records.length, 2)
  assert.equal(records[0].kind, 'incident')
  assert.equal(records[0].statusKey, 'awaiting_receipt')
  assert.equal(records[0].executor, '未记录')
  assert.equal(records[1].kind, 'history')
  assert.equal(records[1].title, 'X 大互动插件现场巡检')
  assert.equal(records[1].handoverNotes.length, 4)
  assert.deepEqual(operationFilterOptions(records), { accounts: ['tuaranx'], executors: ['未记录', 'Grokbot'] })
  assert.equal(filterOperationRecords(records, { status: 'open' }).length, 1)
  assert.equal(filterOperationRecords(records, { account: 'tuaranx' }).length, 1)
  assert.equal(filterOperationRecords(records, { type: 'history' }).length, 1)
  assert.equal(filterOperationRecords(records, { executor: 'Grokbot' }).length, 1)
})

test('自动运营任务台只读展示记录并接入内容运营导航', async () => {
  assert.deepEqual(
    OPERATION_TASK_HANDOVER_NOTES.map((note) => note.area),
    ['恢复方法', '动手主动性', '页签管理', '不该做的操作']
  )
  const routes = await readFile(new URL('../lib/admin/adminRoutes.js', import.meta.url), 'utf8')
  assert.match(routes, /href: '\/admin\/operation-tasks', label: '自动运营任务台'/)
  const page = await readFile(new URL('../app/(admin)/admin/operation-tasks/page.jsx', import.meta.url), 'utf8')
  assert.match(page, /label="自动运营任务台"/)
  const desk = await readFile(new URL('../app/(admin)/admin/operation-tasks/OperationTasksDesk.jsx', import.meta.url), 'utf8')
  assert.match(desk, /title="自动运营任务台"/)
  const board = await readFile(new URL('../app/(admin)/admin/operation-tasks/OperationRecordsBoard.jsx', import.meta.url), 'utf8')
  assert.match(board, /OPERATION_TASK_HANDOVER_NOTES/)
  assert.match(board, /filterOperationRecords/)
  assert.doesNotMatch(board, /<form|<input|<textarea/)
})
