import { isOperation, METHODS, T3_REPORT_PREFIX } from './operationReports.mjs'

// 独立的操作汇报不依附于离线事件。保留旧处置接口已登记的实际动作。
export async function readOperationLedger(db) {
  const [reports, legacy] = await db.batch([
    db.prepare('SELECT key, value FROM site_settings WHERE key GLOB ? ORDER BY key DESC')
      .bind(T3_REPORT_PREFIX + '*'),
    db.prepare(`SELECT a.id, a.executor, a.method, a.note, a.recorded, i.account
      FROM operation_actions a JOIN operation_incidents i ON i.id = a.incident
      WHERE trim(a.method) <> '' ORDER BY a.recorded DESC, a.id DESC`),
  ])
  const actions = []
  for (const report of reports.results) {
    let items
    try {
      items = JSON.parse(report.value)
    } catch {
      continue
    }
    if (!Array.isArray(items)) continue
    for (const [index, item] of items.entries()) {
      if (!METHODS.includes(item?.method) || !Number.isSafeInteger(item.recorded) || item.recorded <= 0 ||
        item.recorded > 8640000000000000 || typeof item.target !== 'string' || typeof item.note !== 'string') continue
      actions.push({
        id: report.key + ':' + index, executor: 'T3', recorded: item.recorded,
        target: item.target, method: item.method, note: item.note,
      })
    }
  }
  for (const { id, account, ...action } of legacy.results) {
    if (isOperation(action.method)) actions.push({ ...action, id: 'action:' + id, target: '@' + account })
  }
  return actions
}
