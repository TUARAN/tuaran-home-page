// 一项现场工作只占一行。分派和设备状态都不是执行者做过的操作。
import {
  OPERATION_TASK_HANDOVER_NOTES,
  OPERATION_TASK_RECORDINGS,
  OPERATION_TASK_T3_STRATEGY,
} from './operationTasks.js'
import { isOperation } from './operationReports.mjs'

function executorName(value) {
  const name = value?.trim() || ''
  if (/^t3(?:\s+code)?$/i.test(name)) return 'T3'
  if (/^grok\s*bot$/i.test(name)) return 'Grokbot'
  return name
}

export function buildOperationRecords(actions = []) {
  const groups = new Map()
  const current = {
    executor: 'T3',
    task: '大互动插件现场运营',
    target: 'ego lite · X、掘金、小红书、CSDN',
    strategy: OPERATION_TASK_T3_STRATEGY,
    actions: [],
  }
  groups.set(current.executor, current)
  for (const recording of OPERATION_TASK_RECORDINGS) {
    groups.set(recording.executor, {
      executor: recording.executor,
      task: recording.task,
      target: recording.target,
      actions: [],
      recording,
      handoverNotes: OPERATION_TASK_HANDOVER_NOTES,
    })
  }

  const seen = new Set()
  for (const action of actions) {
    const executor = executorName(action.executor)
    if (!executor || !isOperation(action.method) || seen.has(action.id)) continue
    seen.add(action.id)
    if (!groups.has(executor)) {
      groups.set(executor, { executor, task: '大互动插件现场运营', target: 'ego lite', actions: [] })
    }
    groups.get(executor).actions.push(action)
  }
  for (const group of groups.values()) {
    group.actions.sort((a, b) => b.recorded - a.recorded)
  }
  return [...groups.values()]
}
