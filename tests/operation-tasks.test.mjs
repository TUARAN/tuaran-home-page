import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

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
})

test('自动运营任务台保留交接复盘四项并接入内容运营导航', async () => {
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
  assert.match(desk, /OPERATION_TASK_HANDOVER_NOTES/)
})
