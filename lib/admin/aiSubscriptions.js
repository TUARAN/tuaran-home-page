export const kinds = { monthly: '月付', yearly: '年付', unknown: '周期待核', balance: '预付余额', history: '历史记录' }
export const currencies = ['CNY', 'USD', 'HKD', 'EUR', 'JPY', 'GBP', 'PHP']
export const blank = { name: '', kind: 'monthly', currency: 'CNY', amount: '', cny: '', start: '', end: '', checked: '', note: '' }

const moneyPattern = /^\d{1,8}(\.\d{1,2})?$/

function validDate(value) {
  if (value === '') return true
  const date = new Date(value)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+date) && date.toISOString().startsWith(value)
}

export function validRows(rows) {
  return Array.isArray(rows) && rows.length <= 100 && rows.every(row =>
    row && Object.keys(row).every(key => Object.hasOwn(blank, key)) &&
    Object.keys(blank).every(key => key === 'cny'
      ? row.cny === undefined || typeof row.cny === 'string'
      : typeof row[key] === 'string') &&
    row.name.trim() && row.name.length <= 100 && row.note.length <= 600 &&
    Object.hasOwn(kinds, row.kind) && currencies.includes(row.currency) &&
    (row.amount === '' || moneyPattern.test(row.amount)) &&
    (row.cny === undefined || row.cny === '' || moneyPattern.test(row.cny)) &&
    [row.start, row.end, row.checked].every(validDate) &&
    (!row.start || !row.end || row.start <= row.end))
}

export function cnyOf(row) {
  if (!row) return ''
  if (typeof row.cny === 'string' && row.cny !== '') return row.cny
  if (row.currency === 'CNY' && row.amount) return row.amount
  return ''
}

export function monthlyTotals(rows, today) {
  let cents = 0
  let count = 0
  let missing = 0
  for (const row of rows) {
    if (!['monthly', 'yearly'].includes(row.kind) || !row.amount ||
        (row.end && row.end < today) || (row.start && row.start > today)) continue
    const cny = cnyOf(row)
    if (!cny) {
      missing += 1
      continue
    }
    cents += Math.round(Number(cny) * 100) / (row.kind === 'yearly' ? 12 : 1)
    count += 1
  }
  return { cny: Math.round(cents) / 100, count, missing }
}

export function renewalWindow(rows, today) {
  if (!today || !validDate(today)) return []
  return rows.flatMap((row, index) => {
    if (!['monthly', 'yearly'].includes(row.kind) || !row.end || !validDate(row.end)) return []
    if (row.start && row.start > today) return []
    const days = (Date.parse(row.end) - Date.parse(today)) / 86400000
    return days >= 0 && days <= 7 ? [{ row, days, index }] : []
  }).sort((a, b) => a.days - b.days || a.index - b.index)
}
