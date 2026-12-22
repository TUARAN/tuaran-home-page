/** 自动运营任务台的只读记录与筛选。 */

export const OPERATION_TYPE_FILTERS = [
  { value: '', label: '全部类型' },
  { value: 'incident', label: 'X 账号巡检' },
  { value: 'history', label: '历史交接' },
]

export const OPERATION_STATUS_FILTERS = [
  { value: '', label: '全部状态' },
  { value: 'open', label: '待处理或待回执' },
  { value: 'verified', label: '已验收' },
  { value: 'unverified', label: '再次离线未验收' },
  { value: 'archived', label: '历史归档' },
]

export function incidentStatus(row) {
  if (row.receipt) return { key: 'verified', label: '已验收', tone: 'success', open: false }
  if (row.ended) return { key: 'unverified', label: '再次离线 · 未验收', tone: 'neutral', open: false }
  if (row.heartbeat) return { key: 'awaiting_receipt', label: '心跳恢复 · 待成功回执', tone: 'info', open: true }
  return { key: 'pending', label: '离线待处理', tone: 'warning', open: true }
}

function lastActionExecutor(row) {
  return [...(row.actions || [])].reverse().find(action => action.executor)?.executor || ''
}

export function buildOperationRecords({ data, recordings = [], handoverNotes = [] }) {
  const incidents = (data?.incidents || []).map(row => {
    const status = incidentStatus(row)
    return {
      id: `incident:${row.id}`,
      kind: 'incident',
      typeLabel: 'X 账号巡检',
      account: row.account,
      executor: row.assignee || lastActionExecutor(row) || '未记录',
      statusKey: status.key,
      statusLabel: status.label,
      statusTone: status.tone,
      open: status.open,
      title: `@${row.account}`,
      row,
    }
  })
  const history = recordings.map(recording => ({
    id: `recording:${recording.id}`,
    kind: 'history',
    typeLabel: '历史交接',
    account: '',
    executor: recording.executor,
    statusKey: 'archived',
    statusLabel: '历史归档',
    statusTone: 'neutral',
    open: false,
    title: recording.task,
    recording,
    handoverNotes,
  }))
  return [...incidents, ...history]
}

export function filterOperationRecords(records, filters = {}) {
  const { type = '', account = '', status = '', executor = '' } = filters
  return records.filter(record => {
    if (type && record.kind !== type) return false
    if (account && record.account !== account) return false
    if (status === 'open' ? !record.open : status && record.statusKey !== status) return false
    if (executor && record.executor !== executor) return false
    return true
  })
}

export function operationFilterOptions(records) {
  const accounts = [...new Set(records.map(record => record.account).filter(Boolean))].sort()
  const executors = [...new Set(records.map(record => record.executor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
  return { accounts, executors }
}
