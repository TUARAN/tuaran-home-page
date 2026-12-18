export const kinds = { monthly: '月付', yearly: '年付', unknown: '周期待核', balance: '预付余额', history: '历史记录' }
export const currencies = ['USD', 'HKD', 'CNY', 'EUR', 'JPY', 'GBP', 'PHP']
export const blank = { name: '', kind: 'monthly', currency: 'USD', amount: '', start: '', end: '', checked: '', note: '' }

function validDate(value) {
  if (value === '') return true
  const date = new Date(value)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+date) && date.toISOString().startsWith(value)
}

export function validRows(rows) {
  return Array.isArray(rows) && rows.length <= 100 && rows.every(row =>
    row && Object.keys(row).every(key => Object.hasOwn(blank, key)) &&
    Object.keys(blank).every(key => typeof row[key] === 'string') &&
    row.name.trim() && row.name.length <= 100 && row.note.length <= 600 &&
    Object.hasOwn(kinds, row.kind) && currencies.includes(row.currency) &&
    (row.amount === '' || /^\d{1,8}(\.\d{1,2})?$/.test(row.amount)) &&
    [row.start, row.end, row.checked].every(validDate) &&
    (!row.start || !row.end || row.start <= row.end))
}

export function monthlyTotals(rows, today) {
  const cents = {}
  for (const row of rows) {
    if (!['monthly', 'yearly'].includes(row.kind) || !row.amount ||
        (row.end && row.end < today) || (row.start && row.start > today)) continue
    const amount = Math.round(Number(row.amount) * 100)
    cents[row.currency] = (cents[row.currency] || 0) + amount / (row.kind === 'yearly' ? 12 : 1)
  }
  return Object.entries(cents).map(([code, value]) => code + ' ' + (Math.round(value) / 100).toFixed(2))
}
